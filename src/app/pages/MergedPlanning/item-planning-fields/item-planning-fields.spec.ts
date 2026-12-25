import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { ItemPlanningStateService } from 'src/app/core/services/MergedPlanning/item-planning-state-service';
import { ProcessStepStateService } from 'src/app/core/services/MergedPlanning/process-step-state-service';
import { PlanningProcessSteps } from '../../PlanningHistory/planning-process-steps/planning-process-steps';
import { ProductionSteps } from '../production-steps/production-steps';
import { ItemPlanningFields } from './item-planning-fields';

describe('Emptying Taken Qty', () => {
  let steps: ProcessStepStateService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        ItemPlanningStateService,
        ProcessStepStateService,
      ],
    });
    steps = TestBed.inject(ProcessStepStateService);
  });

  function createFields() {
    const fixture = TestBed.createComponent(ItemPlanningFields);
    fixture.componentRef.setInput('line', {
      Id: 1, UOM: 'KG', Quantity: 100, PlannedQuantity: 0, TakenQty: 10,
      AdvanceProductionQty: null, RecipeVersionId: 5, PriorityId: 2,
    });
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('disables recipe and priority but keeps their values', () => {
    const { form } = createFields();
    form.controls.takenQty.setValue(null);
    expect(form.controls.recipeVersionId.disabled).toBe(true);
    expect(form.controls.priorityId.disabled).toBe(true);
    expect(form.getRawValue().recipeVersionId).toBe(5);
    expect(form.getRawValue().priorityId).toBe(2);
    expect(TestBed.inject(ItemPlanningStateService).items().length).toBe(0);

    form.controls.takenQty.setValue(20);
    expect(form.controls.recipeVersionId.enabled).toBe(true);
    const item = TestBed.inject(ItemPlanningStateService).items()[0];
    expect(item.RecipeVersionId).toBe(5);
    expect(item.PriorityId).toBe(2);
  });

  it('resets the process dropdown of that line only (insertion page)', () => {
    const { form } = createFields();
    const create = (id: number) => {
      const c = TestBed.createComponent(ProductionSteps).componentInstance;
      c.line = { Id: id } as ProductionSteps['line'];
      c.selectedStepId.set(7);
      return c;
    };
    const own = create(1);
    const other = create(2);
    form.controls.takenQty.setValue(null);
    expect(own.selectedStepId()).toBeNull();
    expect(other.selectedStepId()).toBe(7);
  });

  it('removes the step cards of that line only (edit page)', () => {
    const { form } = createFields();
    const create = (id: number) => {
      const c = TestBed.createComponent(PlanningProcessSteps).componentInstance;
      c.lineId = id;
      c.activeStepIds.set([7, 8]);
      steps.updateProcessStep({
        lineId: id, stepId: 7, stepName: 'Mix', machineIds: [1],
        startDate: '2026-01-01T08:00', endDate: '2026-01-01T09:00', orderNo: 1,
      });
      return c;
    };
    const own = create(1);
    const other = create(2);
    form.controls.takenQty.setValue(null);
    expect(own.activeStepIds()).toEqual([]);
    expect(steps.getStepsForLine(1)).toEqual([]);
    expect(other.activeStepIds()).toEqual([7, 8]);
    expect(steps.getStepsForLine(2).length).toBe(1);
  });
});
