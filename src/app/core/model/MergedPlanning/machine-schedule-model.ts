/** A machine as the planning dialogs show it. */
export interface IMachineRef {
  Id: number;
  Name: string;
}

/**
 * Query for GET MergedPlanning/GetMachineJobs: jobs on any of `MachineIds` that overlap
 * [StartDate, EndDate]. Dates are local date-times as the datetime-local input gives
 * them (yyyy-MM-ddTHH:mm).
 */
export interface IMachineJobsRequest {
  BusinessFlowConfigureId: number;
  MachineIds: number[];
  StartDate: string;
  EndDate: string;
  ExcludeJobId?: number | null;
}

/**
 * A job already allocated to a machine. One row of both responses:
 * - GetMachineJobs: jobs overlapping a slot (empty list = the machine is free there);
 * - GetMachineSchedule: every job running at/after FromDate.
 */
export interface IMachineJob {
  JobId: number;
  JobNo: string;
  MachineId: number;
  MachineName?: string | null;
  ProductName: string;
  UOM: string;
  PlannedQty: number;
  StartDate: string;
  EndDate: string;
}

/** What the busy-machine dialog shows. */
export interface IMachineBusyInfo {
  machines: IMachineRef[];
  startDate: string;
  endDate: string;
  jobs: IMachineJob[];
}

/** How the user left the busy-machine dialog. */
export type MachineBusyAction =
  | 'change-time'
  | 'change-machine'
  | 'view-schedule';

/* ------------------------------ schedule view ------------------------------ */

/**
 * No ExcludeJobId: when editing a saved plan the schedule must include the step's own
 * saved job, which the dialog shows as "this step (saved)" rather than as a clash.
 */
export interface IMachineScheduleRequest {
  BusinessFlowConfigureId: number;
  MachineIds: number[];
  FromDate: string;
}

/** What the schedule dialog needs from the step card that opens it. */
export interface IMachineScheduleContext {
  businessFlowConfigureId: number;
  machines: IMachineRef[];
  focusMachineId?: number | null;
  stepName: string | null;
  /** The card's start (sets the first day shown) and end; a valid pair is checked as a slot. */
  slotStart: string | null;
  slotEnd: string | null;
  /** The plan's own job when editing a saved plan; left out of the schedule. */
  excludeJobId: number | null;
  /** Saved jobs whose current version is on the Planning Desk; left out of the API's jobs. */
  hiddenJobIds?: number[];
  /** Unsaved Planning Desk jobs on these machines, shown alongside the API's jobs. */
  deskJobs?: IMachineJob[];
  /** Fills in the edited plan's own saved jobs from its lines (missing product, size...). */
  describeJob?: (job: IMachineJob) => IMachineJob;
}

/** A slot picked in the schedule dialog ("Use this slot"); local yyyy-MM-ddTHH:mm. */
export interface IMachineSlotPick {
  startDate: string;
  endDate: string;
}
