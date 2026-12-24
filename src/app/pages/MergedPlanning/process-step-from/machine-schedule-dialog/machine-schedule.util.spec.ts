import { buildSummary, buildTimeline, toJobViews } from './machine-schedule.util';

describe('Schedule timeline', () => {
  it('draws a conflict on top of a later job that covers it', () => {
    const job = (JobId: number, StartDate: string, EndDate: string) =>
      ({ JobId, JobNo: 'PP', MachineId: 1, ProductName: 'x', UOM: '', PlannedQty: 1, StartDate, EndDate });
    const now = new Date('2030-01-01T00:00').getTime();
    const slot = { start: new Date('2030-01-01T16:00').getTime(), end: new Date('2030-01-01T20:00').getTime() };
    // Other item's long job, then this step's own saved job exactly under the slot.
    const jobs = toJobViews(
      [job(1, '2030-01-01T00:00', '2030-01-02T00:00'), job(2, '2030-01-01T16:00', '2030-01-01T20:00')],
      now, now, slot, 2,
    );
    const kinds = buildTimeline(buildSummary(jobs, now, now, slot)).rows[0].segments.map((s) => s.kind);
    expect(kinds.lastIndexOf('conflict')).toBeGreaterThan(kinds.lastIndexOf('job'));
  });
});
