/**
 * Pure time maths for the machine schedule dialog: intervals, free gaps, the earliest
 * slot that fits, and the per-day timeline segments. Times are epoch milliseconds;
 * dates coming from / going to the API and inputs are local `yyyy-MM-ddTHH:mm`.
 */
import { IMachineJob } from 'src/app/core/model/MergedPlanning/machine-schedule-model';

const MINUTE = 60_000;

/** Gaps shorter than this are not offered as free slots. */
const MIN_FREE_SLOT_MS = 15 * MINUTE;
/**
 * Offered slots keep one minute clear of booked jobs on both sides: they start the
 * minute after a job ends and end a minute before the next starts, so a slot that
 * merely touches a job (end == next start) isn't rejected as an overlap.
 */
const SLOT_GAP_MS = MINUTE;
/** Upper bound on timeline rows, so a far-future plan can't render hundreds of days. */
const MAX_TIMELINE_DAYS = 45;

export interface IInterval {
  start: number;
  end: number;
}

export function parseLocal(value: string | null | undefined): number | null {
  if (!value) return null;
  const t = new Date(value).getTime();
  return Number.isNaN(t) ? null : t;
}

/** Epoch ms -> local `yyyy-MM-ddTHH:mm` (the datetime-local / API format). */
export function toLocalInput(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Rounds up to the next whole minute (inputs have minute precision). */
export function ceilMinute(ms: number): number {
  return Math.ceil(ms / MINUTE) * MINUTE;
}

export function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Local midnight `days` later (handles DST by using the calendar, not +24h). */
function addDays(dayStart: number, days: number): number {
  const d = new Date(dayStart);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

function overlapMs(a: IInterval, b: IInterval): number {
  return Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
}

/** "41h 6m" style; whole hours keep counting past a day, like the stat tiles. */
export function formatDuration(ms: number): string {
  const totalMinutes = Math.max(0, Math.round(ms / MINUTE));
  return `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`;
}

/** Sorted, non-overlapping union of the intervals. */
function mergeIntervals(intervals: IInterval[]): IInterval[] {
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  const merged: IInterval[] = [];
  for (const i of sorted) {
    const last = merged[merged.length - 1];
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else merged.push({ ...i });
  }
  return merged;
}

/** Free gaps inside [from, to] around the (merged) busy intervals. */
function freeGaps(busy: IInterval[], from: number, to: number): IInterval[] {
  const gaps: IInterval[] = [];
  let cursor = ceilMinute(from);
  for (const b of busy) {
    if (b.end <= cursor) continue;
    if (b.start >= to) break;
    if (b.start > cursor)
      gaps.push({ start: cursor, end: Math.min(b.start - SLOT_GAP_MS, to) });
    cursor = Math.max(cursor, ceilMinute(b.end) + SLOT_GAP_MS);
  }
  if (cursor < to) gaps.push({ start: cursor, end: to });
  return gaps.filter((g) => g.end - g.start >= MIN_FREE_SLOT_MS);
}

/**
 * Earliest slot of `durationMs` starting at/after `from` that touches no busy interval;
 * falls back to right after the last busy interval (the machine is open from then on).
 */
function earliestFit(
  busy: IInterval[],
  from: number,
  durationMs: number,
): IInterval {
  let cursor = ceilMinute(from);
  for (const b of busy) {
    if (b.end <= cursor) continue;
    if (b.start - cursor >= durationMs + SLOT_GAP_MS) break;
    cursor = Math.max(cursor, ceilMinute(b.end) + SLOT_GAP_MS);
  }
  return { start: cursor, end: cursor + durationMs };
}

/* ------------------------------- the schedule ------------------------------ */

export interface IScheduledJobView {
  job: IMachineJob;
  start: number;
  end: number;
  durationMs: number;
  /** Overlap with the user's slot (0 = none). */
  conflictMs: number;
  inProgress: boolean;
  /** Start and end fall on different days. */
  multiDay: boolean;
}

/**
 * The card's start / end inputs -> the schedule window's first day and the slot to check.
 *  1. no start, no end  -> from today; no slot
 *  2. start only        -> from the start's day; no slot
 *  3. start and end     -> from the start's day; slot = start -> end (when end > start)
 *  4. end only          -> from today; no slot (an end alone can't be checked)
 * An end at/before the start counts as no end (case 2).
 */
export function scheduleWindowStart(
  startInput: string | null | undefined,
  endInput: string | null | undefined,
  now: number,
): { from: number; slot: IInterval | null } {
  const start = parseLocal(startInput);
  const end = parseLocal(endInput);
  return {
    from: startOfDay(start ?? now),
    slot: start !== null && end !== null && end > start ? { start, end } : null,
  };
}

/**
 * Raw jobs -> sorted views of the valid ones still running at/after `from`.
 * `ownJobId`: this step's saved job (editing a saved plan): a normal booked job, but
 * never a conflict with the user's slot (that slot replaces it on save).
 */
export function toJobViews(
  rawJobs: IMachineJob[],
  from: number,
  now: number,
  slot: IInterval | null,
  ownJobId: number | null = null,
): IScheduledJobView[] {
  return rawJobs
    .map((job) => ({
      job,
      start: parseLocal(job.StartDate),
      end: parseLocal(job.EndDate),
    }))
    .filter(
      (j): j is { job: IMachineJob; start: number; end: number } =>
        j.start !== null && j.end !== null && j.end > j.start && j.end > from,
    )
    .sort((a, b) => a.start - b.start)
    .map(({ job, start, end }) => ({
      job,
      start,
      end,
      durationMs: end - start,
      conflictMs:
        slot && job.JobId !== ownJobId ? overlapMs(slot, { start, end }) : 0,
      inProgress: start <= now && end > now,
      multiDay: startOfDay(start) !== startOfDay(end - 1),
    }));
}

export interface IScheduleSummary {
  now: number;
  /** Window start: midnight of the requested start's day, or of today. */
  from: number;
  /** Midnight starting the window's last day. */
  lastDay: number;
  /** End of the last planned job; null when nothing is planned. */
  lastEnd: number | null;
  /** From here on nothing is planned. */
  openFrom: number;
  jobs: IScheduledJobView[];
  /** KPIs of the visible timeline (the window's first MAX_TIMELINE_DAYS days). */
  visibleJobCount: number;
  bookedMs: number;
  freeMs: number;
  loadPct: number;
  /** Free gaps from the window start to the last planned job. */
  freeSlots: IInterval[];
  slot: IInterval | null;
  /** Jobs the user's slot overlaps. */
  conflicts: IScheduledJobView[];
  /** Earliest slot as long as the user's, from its start on (only when it clashes). */
  suggestion: IInterval | null;
}

/**
 * The window runs over full days, from `from` to the day of the last planned job, or of
 * the user's slot / the suggested slot when they end later.
 */
export function buildSummary(
  jobs: IScheduledJobView[],
  now: number,
  from: number,
  slot: IInterval | null,
): IScheduleSummary {
  const busy = mergeIntervals(jobs.map(({ start, end }) => ({ start, end })));
  const lastEnd = busy.length ? busy[busy.length - 1].end : null;
  const conflicts = jobs.filter((j) => j.conflictMs > 0);
  const suggestion =
    slot && conflicts.length
      ? earliestFit(busy, slot.start, slot.end - slot.start)
      : null;

  const lastPoint = Math.max(lastEnd ?? from, slot?.end ?? from, suggestion?.end ?? from);
  const lastDay = startOfDay(Math.max(from, lastPoint - 1));
  // KPIs cover exactly the days the timeline shows.
  const visible = {
    start: from,
    end: Math.min(addDays(lastDay, 1), addDays(from, MAX_TIMELINE_DAYS)),
  };
  const windowMs = visible.end - visible.start;
  const bookedMs = busy.reduce((sum, b) => sum + overlapMs(b, visible), 0);

  return {
    now,
    from,
    lastDay,
    lastEnd,
    openFrom: lastEnd === null ? from : ceilMinute(lastEnd) + SLOT_GAP_MS,
    jobs,
    visibleJobCount: jobs.filter((j) => overlapMs(j, visible) > 0).length,
    bookedMs,
    freeMs: windowMs - bookedMs,
    loadPct: Math.round((bookedMs / windowMs) * 100),
    freeSlots: lastEnd === null ? [] : freeGaps(busy, from, lastEnd),
    slot,
    conflicts,
    suggestion,
  };
}

/* -------------------------------- timeline -------------------------------- */

export type SegmentKind =
  | 'past'
  | 'open'
  | 'job'
  | 'conflict'
  | 'suggested'
  | 'slot';

export interface ITimelineSegment {
  kind: SegmentKind;
  /** Position within the day, in % of 24h. */
  left: number;
  width: number;
  label?: string;
  title?: string;
}

export interface ITimelineRow {
  dayStart: number;
  isToday: boolean;
  /** "Today", "2 jobs", "Last plan", "Free". */
  caption: string;
  segments: ITimelineSegment[];
  /** "Now" marker position in % (today only). */
  nowPct: number | null;
}

/** The part of an interval that falls inside one day, as % of that day. */
function clipToDay(
  i: IInterval,
  dayStart: number,
  dayEnd: number,
): { left: number; width: number } | null {
  const s = Math.max(i.start, dayStart);
  const e = Math.min(i.end, dayEnd);
  if (e <= s) return null;
  const span = dayEnd - dayStart;
  return { left: ((s - dayStart) / span) * 100, width: ((e - s) / span) * 100 };
}

/** One row per day of the summary's window. `showMachine`: prefix jobs with their machine. */
export function buildTimeline(
  summary: IScheduleSummary,
  showMachine = false,
): { rows: ITimelineRow[]; truncated: boolean } {
  const { now, from, lastDay, lastEnd, jobs, slot, suggestion } = summary;
  const today = startOfDay(now);
  const lastPlanDay = lastEnd !== null ? startOfDay(lastEnd - 1) : null;

  const rows: ITimelineRow[] = [];
  for (let day = from; day <= lastDay; day = addDays(day, 1)) {
    if (rows.length >= MAX_TIMELINE_DAYS) return { rows, truncated: true };
    const dayEnd = addDays(day, 1);
    const segments: ITimelineSegment[] = [];
    const push = (
      kind: SegmentKind,
      i: IInterval,
      label?: string,
      title?: string,
    ) => {
      const pos = clipToDay(i, day, dayEnd);
      if (pos) segments.push({ kind, ...pos, label, title });
    };

    // Shade time already gone (whole earlier days, and today up to now).
    if (day <= today) push('past', { start: day, end: now });
    if (day === lastPlanDay)
      push('open', { start: lastEnd!, end: dayEnd }, undefined, 'Open after last plan');

    let jobsToday = 0;
    for (const j of jobs) {
      if (j.end <= day || j.start >= dayEnd) continue;
      jobsToday++;
      const qty = `${(j.job.PlannedQty ?? 0).toLocaleString()}${j.job.UOM ? ' ' + j.job.UOM : ''}`;
      const machine =
        showMachine && j.job.MachineName ? `${j.job.MachineName} · ` : '';
      push(
        'job',
        j,
        `${machine}${j.job.JobNo} · ${j.job.ProductName} (${qty})`,
        `${machine}${j.job.JobNo} · ${j.job.ProductName} · Qty ${qty}`,
      );
    }
    // Conflicts after every job, so a later job (e.g. this step's own saved job) can't cover them.
    for (const j of jobs) {
      if (!slot || j.conflictMs <= 0) continue;
      push(
        'conflict',
        { start: Math.max(slot.start, j.start), end: Math.min(slot.end, j.end) },
        undefined,
        'Conflict with your slot',
      );
    }
    if (suggestion)
      push('suggested', suggestion, 'Suggested', 'Earliest free slot that fits');
    if (slot) push('slot', slot, undefined, 'Your slot');

    rows.push({
      dayStart: day,
      isToday: day === today,
      caption:
        day === today
          ? 'Today'
          : day === lastPlanDay
            ? 'Last plan'
            : jobsToday
              ? `${jobsToday} ${jobsToday === 1 ? 'job' : 'jobs'}`
              : 'Free',
      segments,
      nowPct: day === today ? ((now - day) / (dayEnd - day)) * 100 : null,
    });
  }
  return { rows, truncated: false };
}
