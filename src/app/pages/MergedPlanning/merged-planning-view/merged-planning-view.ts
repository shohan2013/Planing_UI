import {
  Component,
  EventEmitter,
  Input,
  OnDestroy,
  OnInit,
  Output,
  signal,
} from '@angular/core';
import { Subject, takeUntil } from 'rxjs';
import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import { DateTimePipe } from 'src/app/shared/pipes/date-time-pipe';
import { MergedPlanningServices } from 'src/app/core/services/MergedPlanning/merged-planning-services';
import { ProductionSteps } from '../production-steps/production-steps';
import { ItemPlanningFields } from '../item-planning-fields/item-planning-fields';
import { DeskStepCard, DeskStepPatch } from '../desk-step-card/desk-step-card';
import {
  MachineAvailabilityState,
  isAvailabilityUnknown,
} from '../process-step-from/machine-availability';
import { CommonService } from 'src/app/core/services/Common/CommonService';
import { IPriority } from 'src/app/core/model/Common/Priority/Priority';
import {
  IMergedPlanning,
  IMergedPlanningDetails,
  IMergedPlanningLine,
} from 'src/app/core/model/MergedPlanning/merged-planning-model';
import {
  EMPTY_LINE_STEPS,
  ILineSteps,
} from 'src/app/core/model/Common/BusinessFlow/production-steps-model';
import { IMachine } from 'src/app/core/model/Common/Machine/machine';
import { IRecipe } from 'src/app/core/model/Common/Recipe/Recipe';
import { ItemPlanningStateService } from 'src/app/core/services/MergedPlanning/item-planning-state-service';
import { ProcessStepStateService } from 'src/app/core/services/MergedPlanning/process-step-state-service';
import { DeskMachineJobsService } from 'src/app/core/services/MergedPlanning/desk-machine-jobs-service';
import {
  IItemPlanningInput,
  IProcessStepInput,
  IProductionPlanHeader,
  IProductionPlanLine,
} from 'src/app/core/model/MergedPlanning/planning-processes-model';
import { ToastrService } from 'ngx-toastr';
import { IApiResponse } from 'src/app/core/model/Response/ApiResponse';

// This component is the CONTENT of an NgbModal (opened via `modalService.open`
// from merged-planning.ts, same pattern as viewRequisitionModal/requisitionModal).
// It renders its own .modal-header/.modal-body/.modal-footer — NgbModal supplies
// the dialog chrome, backdrop, and stacking.
@Component({
  selector: 'app-merged-planning-view',
  standalone: true,
  imports: [
    DateTimePipe,
    DragDropModule,
    ProductionSteps,
    ItemPlanningFields,
    DeskStepCard,
  ],
  templateUrl: './merged-planning-view.html',
  styleUrl: './merged-planning-view.scss',
  providers: [ItemPlanningStateService, ProcessStepStateService, DeskMachineJobsService],
})
export class MergedPlanningView implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  @Input() headerId: number | null = null;
  @Output() closeView = new EventEmitter<void>();
  @Output() planSaved = new EventEmitter<void>();

  header = signal<IMergedPlanning | null>(null);
  lines = signal<IMergedPlanningLine[]>([]);
  priorities = signal<IPriority[]>([]);
  recipeVersions = signal<IRecipe[]>([]);
  itemPlanningValues = signal<Record<number, IItemPlanningInput>>({});
  /** Machines per production step, keyed by step (BusinessFlowConfigure) Id. */
  machinesByStep = signal<Record<number, IMachine[]>>({});

  isLoading = signal(false);
  loadError = signal(false);
  isSaving = signal(false);
  /** Planning Process steps per line (they depend on its category), keyed by line Id. */
  stepsByLine = signal<Record<number, ILineSteps>>({});
  isDragging = signal(false);

  constructor(
    private mergedPlanningService: MergedPlanningServices,
    private commonService: CommonService,
    private itemPlanningState: ItemPlanningStateService,
    private processStepState: ProcessStepStateService,
    private deskMachineJobs: DeskMachineJobsService,
    private toastr: ToastrService,
  ) {}

  ngOnInit(): void {
    this.loadPriorities();
    if (this.headerId) {
      this.GetMergedPlanningDetails();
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

  GetMergedPlanningDetails(): void {
    if (!this.headerId) return;

    this.isLoading.set(true);
    this.mergedPlanningService
      .GetMergedPlanningDetails(this.headerId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (data: IMergedPlanningDetails) => {
          //console.log(data);
          this.header.set(data.Header);
          this.lines.set(data.Lines);
          this.deskMachineJobs.setLines(data.Lines);
          data.Lines.forEach((line) => this.loadProductionSteps(line));
          this.loadRecipe();
          this.isLoading.set(false);
        },
        error: () => {
          this.isLoading.set(false);
          this.loadError.set(true);
        },
      });
  }

  /** Loads the Planning Process steps of one line, by its category. */
  loadProductionSteps(line: IMergedPlanningLine): void {
    const header = this.header();
    if (!header?.Id) return;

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

  /**
   * Loads a production step's machines when the user selects that step.
   * Each step is fetched only once; later selections reuse the result.
   */
  loadMachine(stepId: number) {
    const header = this.header();
    if (!header || this.requestedMachineStepIds.has(stepId)) return;

    this.requestedMachineStepIds.add(stepId);

    this.commonService
      .GetMachine(header.UnitId, header.BusinessId, stepId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (data) =>
          this.machinesByStep.update((map) => ({ ...map, [stepId]: data })),
        // Allow a retry the next time this step is selected.
        error: () => this.requestedMachineStepIds.delete(stepId),
      });
  }

  machinesForStep(stepId: number): IMachine[] {
    return this.machinesByStep()[stepId] ?? [];
  }

  loadRecipe() {
    this.commonService
      .GetRecipe(this.header().UnitId, this.header().BusinessId)
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        this.recipeVersions.set(data);
      });
  }

  close(): void {
    this.closeView.emit();
  }

  get UserEnroll(): number {
    return Number(localStorage.getItem('Enroll'));
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private buildProductionPlanLinesToSave(): IProductionPlanLine[] {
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

        const steps = processSteps
          .filter((x) => x.lineId === line.Id && this.isDeskStepValid(x))
          .sort((a, b) => a.orderNo - b.orderNo);

        return {
          DoStatusLineId: line.Id,
          ProductId: line.ProductId,
          Quantity: line.Quantity,
          UOMId: line.UOMId,
          UOM: line.UOM ?? null,
          Size: line.Size ?? null,
          ThicknessId: line.ThicknessId ?? 0,
          CategoryId: line.CategoryId ?? 0,
          TakenQuantity: item.TakenQty,
          AdvanceProductionQuantity: item.AdvanceProductionQty ?? 0,
          RecipeVersionId: item.RecipeVersionId ?? 0,
          PriorityId: item.PriorityId ?? 0,
          //Remarks: null,

          ProductionPlanConfigures:
            steps.length > 0
              ? steps.map((step) => ({
                  BusinessConfigureId: step.stepId,
                  StartDate: step.startDate,
                  EndDate: step.endDate,
                  MachineIds: [...step.machineIds],
                  OrderNo: step.orderNo,
                }))
              : null,
        };
      })
      .filter((line): line is IProductionPlanLine => line !== null);
  }

  private buildProductionPlanHeaderToSave(): IProductionPlanHeader {
    const header = this.header();

    return {
      DOStatusId: header?.Id ?? 0,
      DocCreatedBy: this.UserEnroll, // whatever your user ID source is
      BusinessId: header?.BusinessId ?? 0,
      UnitId: header?.UnitId ?? 0,
      MergePolicyId: header?.MergePolicyId ?? 0,
      WorkTypeId: header?.WorkTypeId ?? 0,
      //Remarks: null,
    };
  }

  /** Item label for warnings, e.g. "Product A (Size 10) - Taken Qty: 50 KG". */
  private describeLine(planLine: IProductionPlanLine): string {
    const line = this.lines().find((l) => l.Id === planLine.DoStatusLineId);
    const name = line?.ProductName || `Item #${planLine.DoStatusLineId}`;
    const size = planLine.Size ? ` (${planLine.Size})` : '';
    const uom = planLine.UOM ? ` ${planLine.UOM}` : '';
    return `${name}${size} - Taken Qty: ${planLine.TakenQuantity}${uom}`;
  }

  /** Count of desk steps still missing Start/End Date, a valid range, or a Machine. */
  private countIncompleteSteps(): number {
    return this.processStepState
      .processSteps()
      .filter((step) => !this.isDeskStepValid(step)).length;
  }

  onSaveAll(): void {
    const steps = this.processStepState.processSteps();
    if (steps.some((step) => this.isDeskStepBusy(step))) {
      this.toastr.error(
        'A machine is busy in a planned slot. Change its time or machine before saving.',
      );
      return;
    }
    const states = steps.map((step) => this.deskStepAvailability()[this.deskStepKey(step)]);
    if (states.some((state) => state && isAvailabilityUnknown(state))) {
      this.toastr.info('Still checking machine availability. Please try again in a moment.');
      return;
    }

    const header = this.buildProductionPlanHeaderToSave();
    const takenLines = this.buildProductionPlanLinesToSave();

    if (takenLines.length === 0) {
      this.toastr.error(
        'Enter a valid Taken Qty for at least one item before saving.',
      );
      return;
    }

    // Items with a Taken Qty but no valid step on the Planning Desk are not
    // sent to the API; the user is warned about them below.
    const lines = takenLines.filter(
      (line) => (line.ProductionPlanConfigures?.length ?? 0) > 0,
    );
    const unplannedLines = takenLines.filter(
      (line) => (line.ProductionPlanConfigures?.length ?? 0) === 0,
    );

    if (lines.length === 0) {
      this.toastr.error(
        'You have taken quantity but not planned any valid process step on the Planning Desk. Plan at least one item before saving.',
      );
      return;
    }

    if (unplannedLines.length > 0) {
      const itemList = unplannedLines
        .map((line) => `• ${this.describeLine(line)}`)
        .join('\n');
      const proceed = confirm(
        `${unplannedLines.length} item(s) have Taken Qty but no process step planned on the Planning Desk:\n\n${itemList}\n\nThese items will NOT be saved. Do you want to continue and save only the planned items?`,
      );

      if (!proceed) return;
    }

    const incompleteCount = this.countIncompleteSteps();
    if (incompleteCount > 0) {
      const proceed = confirm(
        `${incompleteCount} planning step(s) are missing Start Date, End Date, or Machine and will NOT be saved.\n\nDo you want to continue and save only the valid steps?`,
      );

      if (!proceed) return;
    }

    this.isSaving.set(true);

    this.mergedPlanningService.SavePlan(header, lines).subscribe({
      next: (response: IApiResponse) => {
        console.log('API Response:', response);

        if (response.Status) {
          this.itemPlanningState.clear();
          this.processStepState.clear();

          this.toastr.success(response.Message || 'Plan saved successfully');
          this.isSaving.set(false);
          this.close();
          this.planSaved.emit();
        } else {
          this.toastr.error(response.Message || 'Failed to save plan');
          this.isSaving.set(false);
        }
      },

      error: (error) => {
        console.error('API Error:', error);

        this.toastr.error(
          error?.error?.message || 'Something went wrong while saving the plan',
        );
        this.isSaving.set(false);
      },
    });
  }

  // ---------- Planning Desk (merged from planning-desk component) ----------

  deskListIdFor(lineId: number): string {
    return 'desk-list-' + lineId;
  }

  stepsForLine(lineId: number): IProcessStepInput[] {
    return this.processStepState.getStepsForLine(lineId);
  }

  totalPlannedSteps(): number {
    return this.processStepState.processSteps().length;
  }

  isNewlyAddedStep(stepId: number): boolean {
    return this.processStepState.recentlyAddedStepIds().has(stepId);
  }

  onDeskDrop(event: CdkDragDrop<IProcessStepInput[]>, lineId: number): void {
    if (event.previousIndex === event.currentIndex) return;

    this.processStepState.reorderWithinLine(
      lineId,
      event.previousIndex,
      event.currentIndex,
    );
  }

  removeStep(lineId: number, stepId: number): void {
    this.processStepState.removeProcessStep(lineId, stepId);
  }

  updateDeskStep(step: IProcessStepInput, patch: DeskStepPatch): void {
    this.processStepState.updateProcessStep({ ...step, ...patch });
  }

  /** Machine availability reported by each desk card, keyed by deskStepKey. */
  deskStepAvailability = signal<Record<string, MachineAvailabilityState>>({});

  private deskStepKey(step: IProcessStepInput): string {
    return `${step.lineId}|${step.stepId}`;
  }

  onDeskStepAvailability(
    step: IProcessStepInput,
    state: MachineAvailabilityState,
  ): void {
    this.deskStepAvailability.update((map) => ({
      ...map,
      [this.deskStepKey(step)]: state,
    }));
  }

  isDeskStepBusy(step: IProcessStepInput): boolean {
    return this.deskStepAvailability()[this.deskStepKey(step)] === 'busy';
  }

  isDeskStepDateRangeInvalid(step: IProcessStepInput): boolean {
    if (!step.startDate || !step.endDate) return false;
    return step.endDate <= step.startDate; // an empty (zero-length) slot is invalid too
  }

  /**
   * A step is Ready/Valid only once all 4 of its inputs are filled in on the
   * desk card: Start Date, End Date, a valid range (end after start), and a
   * chosen Machine. Pre-planned-route steps land here empty (see
   * production-steps.ts onRouteSelected) and stay "incomplete" until the user
   * fills them in.
   */
  isDeskStepValid(step: IProcessStepInput): boolean {
    return (
      !!step.startDate &&
      !!step.endDate &&
      !this.isDeskStepDateRangeInvalid(step) &&
      step.machineIds?.length > 0
    );
  }

  /** Names of a step's machines, comma separated. */
  getMachineNames(stepId: number, machineIds: number[]): string {
    return (machineIds ?? [])
      .map((id) => this.machinesForStep(stepId).find((m) => m.Id === id)?.Name ?? `#${id}`)
      .join(', ');
  }
}
