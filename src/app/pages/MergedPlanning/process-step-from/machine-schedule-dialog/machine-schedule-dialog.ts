import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { finalize } from 'rxjs';

import {
  IMachineJob,
  IMachineRef,
  IMachineScheduleContext,
  IMachineSlotPick,
} from 'src/app/core/model/MergedPlanning/machine-schedule-model';
import { MachineScheduleService } from 'src/app/core/services/MergedPlanning/machine-schedule-service';

import {
  IInterval,
  buildSummary,
  buildTimeline,
  ceilMinute,
  formatDuration,
  scheduleWindowStart,
  toJobViews,
  toLocalInput,
} from './machine-schedule.util';

type ScheduleTab = 'jobs' | 'free';
/** A single machine, or 'all' = the selected machines together. */
type MachineView = number | 'all';

/** A machine pill: its name and how many of its jobs clash with the card's slot. */
interface IMachinePill {
  machine: IMachineRef;
  jobCount: number;
  conflictCount: number;
}

/**
 * Content of the NgbModal opened by "View schedule": the selected machines' jobs (one
 * request for all of them) over full days, from the card's start day (or today) to the
 * last planned job's day (see scheduleWindowStart / buildSummary), as stats, a
 * day-by-day timeline and tables. With several machines, "All selected" combines them: a slot is
 * free there only when every machine is free, since they all share the step's slot. Each
 * machine can also be viewed alone. If the step card already has a slot, it is checked
 * against the schedule and the earliest free slot that fits is suggested. Closes with an
 * IMachineSlotPick when the user picks a slot.
 */
@Component({
  selector: 'app-machine-schedule-dialog',
  standalone: true,
  imports: [DatePipe, DecimalPipe],
  templateUrl: './machine-schedule-dialog.html',
  styleUrl: './machine-schedule-dialog.scss',
})
export class MachineScheduleDialog {
  readonly modal = inject(NgbActiveModal);
  private readonly service = inject(MachineScheduleService);
  private readonly destroyRef = inject(DestroyRef);

  readonly context = signal<IMachineScheduleContext | null>(null);
  readonly loading = signal(false);
  readonly error = signal(false);
  /** Jobs of every selected machine. */
  readonly allJobs = signal<IMachineJob[]>([]);
  readonly view = signal<MachineView>('all');

  readonly machines = computed(() => this.context()?.machines ?? []);
  readonly isMulti = computed(() => this.machines().length > 1);
  readonly isAllView = computed(() => this.view() === 'all');

  /** "Now" is fixed when the schedule loads, so every figure uses the same instant. */
  readonly now = signal(Date.now());
  /** First day of the window (start's day, else today) and the card's slot, if complete. */
  readonly window = computed(() => {
    const ctx = this.context();
    return scheduleWindowStart(ctx?.slotStart, ctx?.slotEnd, this.now());
  });

  /** Every selected machine's jobs in the window, checked against the slot. */
  readonly allJobViews = computed(() => {
    const { from, slot } = this.window();
    return toJobViews(
      this.allJobs(),
      from,
      this.now(),
      slot,
      this.context()?.excludeJobId ?? null,
    );
  });

  /** Jobs of the current view: every machine, or just the chosen one. */
  private readonly jobs = computed(() => {
    const view = this.view();
    const jobs = this.allJobViews();
    return view === 'all' ? jobs : jobs.filter((j) => j.job.MachineId === view);
  });

  /** Machine shown in the title: the chosen one, or the only one. */
  readonly currentMachine = computed<IMachineRef | null>(() => {
    const view = this.view();
    const machines = this.machines();
    if (view !== 'all') return machines.find((m) => m.Id === view) ?? null;
    return machines.length === 1 ? machines[0] : null;
  });

  /** One pill per machine, with its jobs in the window and clashes with the card's slot. */
  readonly pills = computed<IMachinePill[]>(() => {
    const jobs = this.allJobViews();
    return this.machines().map((machine) => {
      const own = jobs.filter((j) => j.job.MachineId === machine.Id);
      return {
        machine,
        jobCount: own.length,
        conflictCount: own.filter((j) => j.conflictMs > 0).length,
      };
    });
  });
  readonly tab = signal<ScheduleTab>('jobs');

  readonly hourTicks = [
    '12:00 AM',
    '06:00 AM',
    '12:00 PM',
    '06:00 PM',
    '11:59 PM',
  ];
  readonly formatDuration = formatDuration;

  readonly summary = computed(() => {
    const { from, slot } = this.window();
    return buildSummary(this.jobs(), this.now(), from, slot);
  });
  readonly timeline = computed(() =>
    buildTimeline(this.summary(), this.isMulti() && this.isAllView()),
  );

  /** Opener passes the card's machines / step / slot, then the schedule is fetched. */
  init(context: IMachineScheduleContext): void {
    this.context.set(context);
    const focus = context.focusMachineId;
    const machines = context.machines ?? [];
    this.view.set(
      focus && machines.some((m) => m.Id === focus)
        ? focus
        : machines.length === 1
          ? machines[0].Id
          : 'all',
    );
    this.load();
  }

  showMachine(view: MachineView): void {
    this.view.set(view);
  }

  machineName(machineId: number): string {
    return (
      this.machines().find((m) => m.Id === machineId)?.Name ??
      `Machine #${machineId}`
    );
  }

  load(): void {
    const ctx = this.context();
    if (!ctx) return;
    this.now.set(Date.now());
    this.loading.set(true);
    this.error.set(false);
    // Fetch from 00:00 of the window's first day, so that whole day is shown.
    this.service
      .GetMachineSchedule({
        BusinessFlowConfigureId: ctx.businessFlowConfigureId,
        MachineIds: ctx.machines.map((m) => m.Id),
        FromDate: toLocalInput(this.window().from),
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        // Editing a saved plan: this step's own saved job is kept as a normal booked job
        // (never a clash with the slot); the plan's other saved jobs are replaced by
        // their desk version.
        next: (jobs) => {
          const hidden = new Set(ctx.hiddenJobIds ?? []);
          if (ctx.excludeJobId) hidden.delete(ctx.excludeJobId);
          this.allJobs.set(
            this.withMachine([
              ...jobs
                .filter((j) => !hidden.has(j.JobId))
                .map((j) => ctx.describeJob?.(j) ?? j),
              ...(ctx.deskJobs ?? []),
            ]),
          );
        },
        error: () => {
          // Unsaved desk jobs are still known.
          this.allJobs.set(this.withMachine(ctx.deskJobs ?? []));
          this.error.set(true);
        },
      });
  }

  /**
   * Fills each job's machine name; a job without MachineId (an API that doesn't send it
   * yet) belongs to the only machine when just one was asked for.
   */
  private withMachine(jobs: IMachineJob[]): IMachineJob[] {
    const machines = this.machines();
    return jobs.map((job) => {
      const machineId =
        job.MachineId || (machines.length === 1 ? machines[0].Id : 0);
      return {
        ...job,
        MachineId: machineId,
        MachineName:
          job.MachineName || (machineId ? this.machineName(machineId) : null),
      };
    });
  }

  /** Length of the card's slot, used to offer free gaps that fit it. */
  readonly slotDurationMs = computed(() => {
    const slot = this.summary().slot;
    return slot ? slot.end - slot.start : null;
  });

  /** Free gap -> a slot of the card's length at its start, if it fits. */
  fitInGap(gap: IInterval): IInterval | null {
    const d = this.slotDurationMs();
    if (!d) return null;
    return gap.end - gap.start >= d
      ? { start: gap.start, end: gap.start + d }
      : null;
  }

  /** Picks a slot; the start is rounded up to a whole minute (inputs have minute precision). */
  use(slot: IInterval): void {
    const start = ceilMinute(slot.start);
    const end = start + (slot.end - slot.start);
    const pick: IMachineSlotPick = {
      startDate: toLocalInput(start),
      endDate: toLocalInput(end),
    };
    this.modal.close(pick);
  }
}
