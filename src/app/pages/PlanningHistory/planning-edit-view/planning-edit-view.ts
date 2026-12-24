import {
  Component,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  Output,
  signal,
  SimpleChanges,
} from '@angular/core';
import { Subject, takeUntil } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { DateTimePipe } from 'src/app/shared/pipes/date-time-pipe';
import { CommonService } from 'src/app/core/services/Common/CommonService';
import { PlanningHistoryServices } from 'src/app/core/services/PlanningHistory/planning-history-services';
import { IPriority } from 'src/app/core/model/Common/Priority/Priority';
import { IRecipe } from 'src/app/core/model/Common/Recipe/Recipe';
import { IMachine } from 'src/app/core/model/Common/Machine/machine';
import {
  EMPTY_LINE_STEPS,
  ILineSteps,
} from 'src/app/core/model/Common/BusinessFlow/production-steps-model';
import {
  IPlanningHistory,
  IPlanningHistoryDetails,
  IPlanningHistoryLine,
  IPlanningHistoryUpdateConfigure,
  IPlanningHistoryUpdateLine,
  IPlanningHistoryUpdateRequest,
} from 'src/app/core/model/PlanningHistory/planning-history-model';
import { ItemPlanningFields } from '../../MergedPlanning/item-planning-fields/item-planning-fields';
import { PlanningProcessSteps } from '../planning-process-steps/planning-process-steps';
import {
  MachineAvailabilityState,
  isAvailabilityUnknown,
} from '../../MergedPlanning/process-step-from/machine-availability';
import { ItemPlanningStateService } from 'src/app/core/services/MergedPlanning/item-planning-state-service';
import { ProcessStepStateService } from 'src/app/core/services/MergedPlanning/process-step-state-service';
import { DeskMachineJobsService } from 'src/app/core/services/MergedPlanning/desk-machine-jobs-service';
import { IApiResponse } from 'src/app/core/model/Response/ApiResponse';

// This component is the CONTENT of an NgbModal (opened via `modalService.open`
// from planning-edit.ts). It renders its own .modal-header/.modal-body/
// .modal-footer — NgbModal supplies the dialog chrome, backdrop and stacking.
// Styled after the plain (non drag-and-drop) merged-planning-view table
// layout: item planning fields and process-step forms sit inline in the same
// row, prefilled with whatever was already saved for this plan.
@Component({
  selector: 'app-planning-edit-view',
  standalone: true,
  imports: [DateTimePipe, ItemPlanningFields, PlanningProcessSteps],
  templateUrl: './planning-edit-view.html',
  styleUrl: './planning-edit-view.scss',
  providers: [
    ItemPlanningStateService,
    ProcessStepStateService,
    DeskMachineJobsService,
  ],
})
export class PlanningEditView implements OnInit, OnChanges, OnDestroy {
  private destroy$ = new Subject<void>();

  @Input() headerId: number | null = null;
  @Output() closeView = new EventEmitter<void>();
  @Output() planUpdated = new EventEmitter<void>();

  header = signal<IPlanningHistory | null>(null);
  lines = signal<IPlanningHistoryLine[]>([]);
  priorities = signal<IPriority[]>([]);
  recipeVersions = signal<IRecipe[]>([]);
  /** Machines per production step, keyed by step (BusinessFlowConfigure) Id. */
  machinesByStep = signal<Record<number, IMachine[]>>({});
  /** Planning Process steps per line (they depend on its category), keyed by line Id. */
  stepsByLine = signal<Record<number, ILineSteps>>({});

  isLoading = signal(false);
  loadError = signal(false);
  isSaving = signal(false);

  constructor(
    private planningHistoryService: PlanningHistoryServices,
    private commonService: CommonService,
    private itemPlanningState: ItemPlanningStateService,
    private processStepState: ProcessStepStateService,
    private deskMachineJobs: DeskMachineJobsService,
    private toastr: ToastrService,
  ) {}

  ngOnInit(): void {
    this.loadPriorities();
    if (this.headerId) {
      this.GetPlanningHistoryDetails();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (
      changes['headerId'] &&
      !changes['headerId'].firstChange &&
      this.headerId
    ) {
      this.GetPlanningHistoryDetails();
    }
  }

  private loadPriorities(): void {
    this.commonService
      .GetPriorityList()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (data) =>
          this.priorities.set(
            data.filter((priority) => priority.IsActive !== false),
          ),
        error: () => this.priorities.set([]),
      });
  }

  GetPlanningHistoryDetails(): void {
    if (!this.headerId) return;

    this.isLoading.set(true);
    this.loadError.set(false);

    this.planningHistoryService
      .GetPlanningHistoryDetails(this.headerId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (data: IPlanningHistoryDetails) => {
          console.log(data);
          this.header.set(data.Header);
          this.lines.set(data.Lines);
          this.deskMachineJobs.setLines(data.Lines, data.Header?.PPNO ?? null);
          this.stepsByLine.set({});
          data.Lines.forEach((line) => this.loadProductionSteps(line));
          this.loadMachinesForSavedSteps();
          this.loadRecipes();
          this.isLoading.set(false);
        },
        error: () => {
          this.isLoading.set(false);
          this.loadError.set(true);
        },
      });
  }

  /** Loads the Planning Process steps of one line, by its category. */
  loadProductionSteps(line: IPlanningHistoryLine): void {
    const header = this.header();
    if (!header?.UnitId || !header?.BusinessId) return;

    this.setLineSteps(line.Id, { steps: [], loading: true, error: false });

    this.commonService
      .GetBusinessConfigure(header.UnitId, header.BusinessId, line.CategoryId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (steps) =>
          this.setLineSteps(line.Id, { steps, loading: false, error: false }),
        error: () =>
          this.setLineSteps(line.Id, { steps: [], loading: false, error: true }),
      });
  }

  private setLineSteps(lineId: number, state: ILineSteps): void {
    this.stepsByLine.update((map) => ({ ...map, [lineId]: state }));
  }

  productionStepsFor(lineId: number): ILineSteps {
    return this.stepsByLine()[lineId] ?? EMPTY_LINE_STEPS;
  }

  /** Step Ids whose machines are loaded or currently loading. */
  private requestedMachineStepIds = new Set<number>();

  /** Loads machines only for the process steps already saved on this plan. */
  private loadMachinesForSavedSteps(): void {
    this.requestedMachineStepIds.clear();
    this.machinesByStep.set({});

    const savedStepIds = new Set(
      this.lines().flatMap((line) => (line.Steps ?? []).map((s) => s.StepId)),
    );
    savedStepIds.forEach((stepId) => this.loadMachine(stepId));
  }

  /**
   * Loads one production step's machines (saved steps on open, or a step the
   * user adds later). Each step is fetched only once.
   */
  loadMachine(stepId: number): void {
    const header = this.header();
    if (!header?.UnitId || !header?.BusinessId) return;
    if (this.requestedMachineStepIds.has(stepId)) return;

    this.requestedMachineStepIds.add(stepId);

    this.commonService
      .GetMachine(header.UnitId, header.BusinessId, stepId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (data) =>
          this.machinesByStep.update((map) => ({ ...map, [stepId]: data })),
        // Allow a retry the next time this step is added.
        error: () => this.requestedMachineStepIds.delete(stepId),
      });
  }

  loadRecipes(): void {
    const header = this.header();
    if (!header?.UnitId || !header?.BusinessId) return;

    this.commonService
      .GetRecipe(header.UnitId, header.BusinessId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (data) => this.recipeVersions.set(data),
        error: () => this.recipeVersions.set([]),
      });
  }

  get UserEnroll(): number {
    return Number(localStorage.getItem('Enroll'));
  }

  // Each active step is matched back to its originally-saved config (by
  // StepId) so an edit to an already-saved step keeps its row id (in-place
  // update); a step the user newly added has no match and goes out with
  // Id: 0 (insert). Anything originally saved that's no longer active is
  // still sent, but as IsActive: false with its original id, so the
  // backend deactivates that row instead of just losing track of it.
  private buildUpdateLines(): IPlanningHistoryUpdateLine[] {
    const itemPlanning = this.itemPlanningState.items();
    const processSteps = this.processStepState.processSteps();

    return this.lines()
      .map((line) => {
        const item = itemPlanning.find(
          (x) => x.LineId === line.Id && x.IsValid,
        );

        if (!item || item.TakenQty === null || item.TakenQty <= 0) {
          return null;
        }

        const activeSteps = processSteps
          .filter((x) => x.lineId === line.Id)
          .sort((a, b) => a.orderNo - b.orderNo);

        const originalSteps = line.Steps ?? [];
        const activeStepIds = new Set(activeSteps.map((s) => s.stepId));

        const deactivatedConfigures: IPlanningHistoryUpdateConfigure[] =
          originalSteps
            .filter((s) => !activeStepIds.has(s.StepId))
            .map((s) => ({
              Id: s.Id,
              BusinessConfigureId: s.StepId,
              ProductId: line.ProductId,
              StartDate: s.StartDate,
              EndDate: s.EndDate,
              MachineIds: [...(s.MachineIds ?? [])],
              OrderNo: s.OrderNo ?? 0,
              IsActive: false,
            }));

        const activeConfigures: IPlanningHistoryUpdateConfigure[] =
          activeSteps.map((step) => {
            const original = originalSteps.find(
              (s) => s.StepId === step.stepId,
            );

            return {
              Id: original?.Id ?? 0,
              BusinessConfigureId: step.stepId,
              ProductId: line.ProductId,
              StartDate: step.startDate,
              EndDate: step.endDate,
              MachineIds: [...step.machineIds],
              OrderNo: step.orderNo,
              IsActive: true,
            };
          });

        const configures = [...activeConfigures, ...deactivatedConfigures];

        return {
          Id: line.Id,
          Quantity: line.Quantity,
          TakenQuantity: item.TakenQty,
          AdvanceProductionQuantity: item.AdvanceProductionQty ?? 0,
          RecipeVersionId: item.RecipeVersionId ?? 0,
          PriorityId: item.PriorityId ?? 0,
          ProductionPlanConfigures: configures.length > 0 ? configures : null,
        };
      })
      .filter((line): line is IPlanningHistoryUpdateLine => line !== null);
  }

  /** Machine availability of each step card, keyed `${lineId}|${stepId}`. */
  private stepAvailability = signal<Record<string, MachineAvailabilityState>>(
    {},
  );

  onStepAvailability(
    lineId: number,
    stepId: number,
    state: MachineAvailabilityState,
  ): void {
    this.stepAvailability.update((map) => ({
      ...map,
      [`${lineId}|${stepId}`]: state,
    }));
  }

  onSaveAll(): void {
    if (!this.headerId) return;

    // A busy step isn't in the stored plan, so saving now would send an
    // already-saved step as IsActive: false and drop it from the plan.
    const states = Object.values(this.stepAvailability());
    if (states.includes('busy')) {
      this.toastr.error(
        'A machine is busy in a planned slot. Change its time or machine before saving.',
      );
      return;
    }
    if (states.some(isAvailabilityUnknown)) {
      this.toastr.info(
        'Still checking machine availability. Please try again in a moment.',
      );
      return;
    }

    const header = this.header();
    const lines = this.buildUpdateLines();

    if (lines.length === 0) {
      this.toastr.error(
        'Enter a valid Taken Qty for at least one item before saving.',
      );
      return;
    }

    const request: IPlanningHistoryUpdateRequest = {
      Header: {
        DocUpdatedBy: this.UserEnroll,
        BusinessId: header?.BusinessId ?? 0,
        UnitId: header?.UnitId ?? 0,
      },
      Lines: lines,
    };

    this.isSaving.set(true);

    console.log(request);
    this.planningHistoryService
      .UpdatePlan(this.headerId, request)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: IApiResponse) => {
          if (response.Status) {
            this.toastr.success(
              response.Message || 'Plan updated successfully',
            );
            this.isSaving.set(false);
            this.planUpdated.emit();
            this.close();
          } else {
            this.toastr.error(response.Message || 'Failed to update plan');
            this.isSaving.set(false);
          }
        },
        error: (error) => {
          this.toastr.error(
            error?.error?.message ||
              'Something went wrong while updating the plan',
          );
          this.isSaving.set(false);
        },
      });
  }

  close(): void {
    this.closeView.emit();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
