import { Injectable, computed, inject, signal } from '@angular/core';

import { IMachineJob } from '../../model/MergedPlanning/machine-schedule-model';
import { IProcessStepInput } from '../../model/MergedPlanning/planning-processes-model';
import { ItemPlanningStateService } from './item-planning-state-service';
import { ProcessStepStateService } from './process-step-state-service';

/** A step as last saved; its Id is the saved job id. */
export interface IDeskSavedStep {
  Id: number;
  StepId: number;
  StepName?: string | null;
  StartDate: string | null;
  EndDate: string | null;
  MachineIds: number[];
}

/** What a planning line contributes to a desk job's description. */
export interface IDeskJobLine {
  Id: number;
  ProductName: string | null;
  Size?: string | null;
  UOM: string | null;
  Quantity: number;
  /** Saved steps of the line (edit view only). */
  Steps?: IDeskSavedStep[] | null;
}

/** The part of a desk step that books machines. */
export type IDeskSlot = Pick<
  IProcessStepInput,
  'lineId' | 'stepId' | 'stepName' | 'machineIds' | 'startDate' | 'endDate'
>;

/** A desk step, identified by its line and planning step. */
export interface IDeskStepRef {
  lineId: number;
  stepId: number;
}

/**
 * Machine jobs as they stand on the Planning Desk (new steps and, when editing a plan,
 * its saved steps with any changes), so availability checks and
 * the schedule see them alongside the API's jobs. Provided next to ProcessStepStateService
 * by the planning views (merged planning, planning-history edit), which pass their lines.
 */
@Injectable()
export class DeskMachineJobsService {
  private readonly processStepState = inject(ProcessStepStateService);
  private readonly itemPlanningState = inject(ItemPlanningStateService);

  private readonly lines = signal<IDeskJobLine[]>([]);

  /** Number (PPNO) of the plan being edited; null while planning a new one. */
  private readonly planNo = signal<string | null>(null);

  setLines(lines: IDeskJobLine[], planNo: string | null = null): void {
    this.lines.set(lines ?? []);
    this.planNo.set(planNo);
  }

  /** Current slot of each edit-view card, keyed by line and step. */
  private readonly cards = signal<ReadonlyMap<string, IDeskSlot>>(new Map());

  /**
   * Every slot on the desk. An edit-view card's own slot wins over the stored step:
   * a busy or unchecked card leaves the stored steps but must still count for the others.
   */
  private readonly slots = computed<IDeskSlot[]>(() => {
    const cards = this.cards();
    return [
      ...this.processStepState.processSteps().filter((s) => !cards.has(this.cardKey(s))),
      ...cards.values(),
    ];
  });

  setCard(slot: IDeskSlot): void {
    this.cards.update((cards) => new Map(cards).set(this.cardKey(slot), slot));
  }

  removeCard(ref: IDeskStepRef): void {
    this.cards.update((cards) => {
      const next = new Map(cards);
      next.delete(this.cardKey(ref));
      return next;
    });
  }

  private cardKey(ref: IDeskStepRef): string {
    return `${ref.lineId}|${ref.stepId}`;
  }

  /**
   * Saved jobs of the plan being edited. The desk holds their current (possibly changed
   * or removed) version, so the API's copy of them is ignored.
   */
  savedJobIds(): Set<number> {
    return new Set(
      this.lines().flatMap((line) => (line.Steps ?? []).map((s) => s.Id)).filter((id) => !!id),
    );
  }

  /** Desk steps planned on `machineId` (with both dates), except the asking step itself. */
  jobsOnMachine(machineId: number, self: IDeskStepRef): IMachineJob[] {
    if (!machineId) return [];
    return this.slots()
      .filter(
        (step) =>
          (step.machineIds ?? []).includes(machineId) &&
          !!step.startDate &&
          !!step.endDate &&
          !(step.lineId === self.lineId && step.stepId === self.stepId),
      )
      .map((step) => this.toJob(step, machineId));
  }

  /** Desk steps on any of `machineIds` that overlap [startDate, endDate]. */
  overlappingJobs(machineIds: number[], startDate: string, endDate: string, self: IDeskStepRef): IMachineJob[] {
    const start = new Date(startDate).getTime();
    const end = new Date(endDate).getTime();
    return machineIds.flatMap((machineId) =>
      this.jobsOnMachine(machineId, self).filter(
        (job) => new Date(job.StartDate).getTime() < end && new Date(job.EndDate).getTime() > start,
      ),
    );
  }

  private toJob(step: IDeskSlot, machineId: number): IMachineJob {
    const line = this.lines().find((l) => l.Id === step.lineId);
    const item = this.itemPlanningState.items().find((x) => x.LineId === step.lineId);
    return {
      // Negative, so it never collides with a saved job id.
      // Machine is part of the id: one desk step can run on several machines.
      JobId: -(step.lineId * 100000000 + step.stepId * 10000 + machineId),
      JobNo: this.jobNo(step, line),
      MachineId: machineId,
      ProductName: this.describe(line, step.stepName),
      UOM: line?.UOM?.trim() ?? '',
      PlannedQty: item?.TakenQty ?? line?.Quantity ?? 0,
      StartDate: step.startDate!,
      EndDate: step.endDate!,
    };
  }

  /** Like the API's jobs: "Size · Product", then the step. */
  private describe(line: IDeskJobLine | undefined, stepName: string | null | undefined): string {
    return [line?.Size, line?.ProductName || 'This plan', stepName]
      .map((x) => x?.trim())
      .filter((x) => !!x)
      .join(' · ');
  }

  /**
   * An API job that is one of the edited plan's saved jobs, described from the plan's
   * lines like the desk jobs (the API may leave its product, size or plan number empty).
   * Other jobs are returned as they are.
   */
  describeSavedJob(job: IMachineJob): IMachineJob {
    for (const line of this.lines()) {
      const saved = (line.Steps ?? []).find((s) => s.Id === job.JobId);
      if (!saved) continue;
      const item = this.itemPlanningState.items().find((x) => x.LineId === line.Id);
      return {
        ...job,
        JobNo: job.JobNo?.trim() || this.planNo() || 'This plan',
        ProductName: this.describe(line, saved.StepName),
        UOM: job.UOM?.trim() || line.UOM?.trim() || '',
        PlannedQty: job.PlannedQty || item?.TakenQty || line.Quantity || 0,
      };
    }
    return job;
  }

  /** The plan number for a saved step, marked when it was changed; 'Unsaved' for a new one. */
  private jobNo(step: IDeskSlot, line: IDeskJobLine | undefined): string {
    const saved = line?.Steps?.find((s) => s.StepId === step.stepId);
    if (!saved) return 'Unsaved';
    const planNo = this.planNo() || 'This plan';
    return this.isChanged(step, saved) ? `${planNo} (edited)` : planNo;
  }

  /** Machines or slot differ from the saved step (to the minute, like the date inputs). */
  private isChanged(step: IDeskSlot, saved: IDeskSavedStep): boolean {
    const minute = (date: string | null) => (date ? Math.floor(new Date(date).getTime() / 60000) : null);
    const machines = (ids: number[] | null) => [...(ids ?? [])].sort((a, b) => a - b).join(',');
    return (
      minute(step.startDate) !== minute(saved.StartDate) ||
      minute(step.endDate) !== minute(saved.EndDate) ||
      machines(step.machineIds) !== machines(saved.MachineIds)
    );
  }
}
