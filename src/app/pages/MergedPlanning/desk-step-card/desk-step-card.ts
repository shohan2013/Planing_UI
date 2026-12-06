import {
  Component,
  EventEmitter,
  Input,
  OnChanges,
  OnInit,
  Output,
  SimpleChanges,
  ViewChild,
  effect,
  inject,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgSelectComponent, NgSelectModule } from '@ng-select/ng-select';

import { DateTimeInput } from 'src/app/shared/date-time-input/date-time-input';

import { IProcessStepInput } from 'src/app/core/model/MergedPlanning/planning-processes-model';
import { IMachine } from 'src/app/core/model/Common/Machine/machine';
import {
  IMachineSlotPick,
  MachineBusyAction,
} from 'src/app/core/model/MergedPlanning/machine-schedule-model';

import {
  IMachineAvailabilityHost,
  IMachineSlot,
  MachineAvailability,
  MachineAvailabilityState,
} from '../process-step-from/machine-availability';

/** The desk card's editable fields. */
export type DeskStepPatch = Partial<Pick<IProcessStepInput, 'startDate' | 'endDate' | 'machineIds'>>;

/**
 * Body of a Planning Desk card: start / end / machine of a step already moved into the
 * desk. Changing them re-checks machine availability, like the step form does
 * (busy dialog, "View schedule"). The card's header (drag handle, remove) stays in
 * merged-planning-view.
 */
@Component({
  selector: 'app-desk-step-card',
  standalone: true,
  imports: [FormsModule, NgSelectModule, DateTimeInput],
  templateUrl: './desk-step-card.html',
  styleUrl: './desk-step-card.scss',
  providers: [MachineAvailability],
})
export class DeskStepCard implements OnInit, OnChanges, IMachineAvailabilityHost {
  private readonly machineAvailability = inject(MachineAvailability);

  @ViewChild('startDateInput') private startDateInput?: DateTimeInput;
  @ViewChild('machineSelect') private machineSelect?: NgSelectComponent;

  @Input({ required: true }) step!: IProcessStepInput;
  @Input() machineOptions: IMachine[] = [];

  @Output() stepChange = new EventEmitter<DeskStepPatch>();
  @Output() availabilityChange = new EventEmitter<MachineAvailabilityState>();

  readonly availability = this.machineAvailability.availability;
  readonly busyJobs = this.machineAvailability.busyJobs;
  /** Machine-busy check switched on (environment.MACHINE_BUSY_CHECK). */
  readonly busyCheck = this.machineAvailability.enabled;

  constructor() {
    effect(() => this.availabilityChange.emit(this.availability()));
  }

  ngOnInit(): void {
    this.machineAvailability.attach(this);
  }

  ngOnChanges(changes: SimpleChanges): void {
    // A step arrives here already checked by the step form (or blank from a
    // pre-planned route), so only later edits are checked (checkAvailability).
    if (changes['step']?.firstChange) {
      this.machineAvailability.seed(this.slotOf(this.step));
    }
  }

  setStartDate(value: string): void {
    this.setDate({ startDate: value });
  }

  setEndDate(value: string): void {
    this.setDate({ endDate: value });
  }

  /** Dates are checked when their field is left (checkAvailability); until then not ready. */
  private setDate(patch: DeskStepPatch): void {
    this.stepChange.emit(patch);
    this.machineAvailability.markEdited(this.slotOf({ ...this.step, ...patch }));
  }

  setMachines(value: number[] | null): void {
    const patch = { machineIds: [...(value ?? [])] };
    this.stepChange.emit(patch);
    this.checkAvailability(patch);
  }

  /**
   * Checks the slot after an edit: a machine change, a date field being left, or a picked
   * slot. `patch` holds the new values, since `step` may not have been updated yet.
   */
  checkAvailability(patch: DeskStepPatch): void {
    this.machineAvailability.check(this.slotOf({ ...this.step, ...patch }));
  }

  get machineIds(): number[] {
    return this.step.machineIds ?? [];
  }

  get hasMachines(): boolean {
    return this.machineIds.length > 0;
  }

  get isDateRangeInvalid(): boolean {
    if (!this.step.startDate || !this.step.endDate) return false;
    return this.step.endDate <= this.step.startDate; // an empty (zero-length) slot is invalid too
  }

  /** Machine chosen but a date missing: both dates are required for the check. */
  get needsDatesForMachine(): boolean {
    return this.hasMachines && (!this.step.startDate || !this.step.endDate);
  }

  get isMachineBusy(): boolean {
    return this.availability() === 'busy';
  }

  /** Machines + a complete, valid slot, or null. */
  private slotOf({ machineIds, startDate, endDate }: IProcessStepInput): IMachineSlot | null {
    if (!machineIds?.length || !startDate || !endDate || endDate <= startDate) return null;
    return { machineIds, startDate, endDate };
  }

  openBusyDialog(): void {
    this.machineAvailability.openBusyDialog();
  }

  /** "Schedule": the selected machines' schedule (one request for all of them). */
  openScheduleDialog(): void {
    this.machineAvailability.openScheduleDialog(
      this.machineIds,
      this.slotOf(this.step),
      null,
      this.step.startDate || null,
    );
  }

  get allocatedTimeBreakdown(): {
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
  } | null {
    if (!this.step.startDate || !this.step.endDate) return null;

    const start = new Date(this.step.startDate);
    const end = new Date(this.step.endDate);

    let totalSeconds = Math.floor((end.getTime() - start.getTime()) / 1000);
    if (totalSeconds <= 0) return null;

    const days = Math.floor(totalSeconds / 86400);
    totalSeconds -= days * 86400;

    const hours = Math.floor(totalSeconds / 3600);
    totalSeconds -= hours * 3600;

    const minutes = Math.floor(totalSeconds / 60);
    totalSeconds -= minutes * 60;

    const seconds = totalSeconds;

    return { days, hours, minutes, seconds };
  }

  // ---------- IMachineAvailabilityHost ----------

  readonly excludeJobId = null;

  get lineId(): number {
    return this.step.lineId;
  }

  get stepId(): number {
    return this.step.stepId;
  }

  get stepName(): string | null {
    return this.step.stepName;
  }

  get machineNames(): string {
    return this.machineIds.map((id) => this.machineNameOf(id)).join(', ');
  }

  machineNameOf(machineId: number): string {
    return this.machineOptions.find((m) => m.Id === machineId)?.Name ?? `Machine #${machineId}`;
  }

  onBusyAction(action: MachineBusyAction): void {
    if (action === 'change-machine') {
      this.setMachines(this.machinesWithoutBusy());
      this.machineSelect?.focus();
    } else {
      this.startDateInput?.focus();
    }
  }

  /** Selected machines minus the busy ones (all of them if the busy ones aren't known). */
  private machinesWithoutBusy(): number[] {
    const busy = new Set(this.busyJobs().map((j) => j.MachineId));
    const free = this.machineIds.filter((id) => !busy.has(id));
    return free.length < this.machineIds.length ? free : [];
  }

  onSlotPicked(pick: IMachineSlotPick): void {
    // One patch for both dates: two separate emits would apply the second to a stale step.
    const patch = { startDate: pick.startDate, endDate: pick.endDate };
    this.stepChange.emit(patch);
    this.checkAvailability(patch);
  }
}
