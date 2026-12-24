import { Component, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { of } from 'rxjs';

import { DeskMachineJobsService } from 'src/app/core/services/MergedPlanning/desk-machine-jobs-service';
import { ItemPlanningStateService } from 'src/app/core/services/MergedPlanning/item-planning-state-service';
import { MachineScheduleService } from 'src/app/core/services/MergedPlanning/machine-schedule-service';
import { ProcessStepStateService } from 'src/app/core/services/MergedPlanning/process-step-state-service';
import { PlanningProcessSteps } from 'src/app/pages/PlanningHistory/planning-process-steps/planning-process-steps';
import { MachineAvailabilityState } from './machine-availability';
import { ProcessStepFrom } from './process-step-from';
import { By } from '@angular/platform-browser';

const saved = (Id: number, from: string, to: string) => ({
  Id, StepId: 7, StepName: 'Mixing', MachineIds: [5], OrderNo: 1,
  StartDate: `2030-01-01T${from}:00`, EndDate: `2030-01-01T${to}:00`,
});

@Component({
  standalone: true,
  imports: [PlanningProcessSteps],
  providers: [ItemPlanningStateService, ProcessStepStateService, DeskMachineJobsService],
  template: `@for (l of lines; track l.Id) {
    <app-planning-process-steps [lineId]="l.Id" [steps]="steps" [machinesByStep]="{}" [savedSteps]="l.Steps" />
  }`,
})
class Host {
  static second = saved(102, '12:00', '14:00');
  steps: any[] = [{ Id: 7, Name: 'Mixing' }, { Id: 8, Name: 'Packing' }, { Id: 9, Name: 'Cutting' }];
  lines: any[] = [
    { Id: 1, ProductName: 'A', Steps: [saved(101, '08:00', '10:00')] },
    { Id: 2, ProductName: 'B', Steps: [Host.second] },
  ];
  constructor(desk: DeskMachineJobsService) {
    desk.setLines(this.lines, 'PP-1');
  }
}

describe('Machine availability in the plan edit view', () => {
  let fixture: ComponentFixture<Host>;
  const cards = (): ProcessStepFrom[] =>
    fixture.debugElement.queryAll(By.directive(ProcessStepFrom)).map((d) => d.componentInstance);
  const states = (): MachineAvailabilityState[] => cards().map((c) => c.availability());
  const move = async (card: number, from: string, to: string) => {
    const c = cards()[card];
    c.form.patchValue({ startDate: `2030-01-01T${from}`, endDate: `2030-01-01T${to}` });
    c.checkAvailability();
    await new Promise((r) => setTimeout(r, 350)); // the check's debounce
    await fixture.whenStable();
  };
  const open = async () => {
    fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
  };

  beforeEach(() => {
    Host.second = saved(102, '12:00', '14:00');
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: MachineScheduleService, useValue: { GetMachineJobs: () => of([]) } },
        {
          provide: NgbModal,
          useValue: {
            open: () => ({
              componentInstance: { info: { set: () => {} } },
              result: new Promise(() => {}),
              hidden: of(undefined),
            }),
          },
        },
      ],
    });
  });

  it('checks saved slots against each other when the plan opens', async () => {
    Host.second = saved(102, '09:00', '11:00');
    await open();
    expect(states()).toEqual(['busy', 'busy']);
    expect(cards()[1].busyJobs()[0].JobNo).toBe('PP-1');
  });

  it('checks the input against the existing job, and clears both when it moves away', async () => {
    await open();
    expect(states()).toEqual(['idle', 'idle']);
    await move(1, '09:00', '11:00');
    expect(states()).toEqual(['busy', 'busy']);
    expect(cards()[0].busyJobs()[0].JobNo).toBe('PP-1 (edited)');

    await move(0, '15:00', '16:00');
    expect(states()).toEqual(['free', 'free']);
    const stored = fixture.debugElement.injector.get(ProcessStepStateService).processSteps();
    expect(stored.map((s) => s.lineId).sort()).toEqual([1, 2]); // both are saved again
  });

  it('does not clash with its own saved job', async () => {
    await open();
    await move(0, '08:30', '10:30');
    expect(states()).toEqual(['free', 'idle']);
  });

  it('adds a process as soon as it is picked in the dropdown', async () => {
    await open();
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('.pps-add-select');
    select.value = '8';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(cards().map((c) => c.step.Id)).toEqual([7, 8, 7]);
    expect(select.value).toBe('');
    expect([...select.options].map((o) => o.value)).toEqual(['', '9']);
  });
});

describe('Desk job label', () => {
  it('shows the item size like the API jobs do', () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), DeskMachineJobsService, ProcessStepStateService, ItemPlanningStateService],
    });
    const desk = TestBed.inject(DeskMachineJobsService);
    desk.setLines([{ Id: 1, ProductName: 'Body Ball', Size: '80X80', UOM: 'SQM', Quantity: 5 }]);
    desk.setCard({ lineId: 1, stepId: 7, stepName: 'Mixing', machineIds: [5], startDate: '2030-01-01T08:00', endDate: '2030-01-01T10:00' });
    expect(desk.jobsOnMachine(5, { lineId: 0, stepId: 0 })[0].ProductName).toBe('80X80 · Body Ball · Mixing');
  });
});

describe('Saved job of the edited plan', () => {
  it('gets its missing product, size and plan number from the plan', () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), DeskMachineJobsService, ProcessStepStateService, ItemPlanningStateService],
    });
    const desk = TestBed.inject(DeskMachineJobsService);
    desk.setLines(
      [{ Id: 1, ProductName: 'Body Ball', Size: '80X80', UOM: 'SQM ', Quantity: 5, Steps: [saved(101, '08:00', '10:00')] }],
      'PP-1',
    );
    const api = { JobId: 101, JobNo: '', MachineId: 5, ProductName: '', UOM: 'SQM ', PlannedQty: 1500, StartDate: '', EndDate: '' };
    expect(desk.describeSavedJob(api)).toEqual(
      jasmine.objectContaining({ JobNo: 'PP-1', ProductName: '80X80 · Body Ball · Mixing', UOM: 'SQM', PlannedQty: 1500 }),
    );
    const other = { ...api, JobId: 999 };
    expect(desk.describeSavedJob(other)).toBe(other);
  });
});
