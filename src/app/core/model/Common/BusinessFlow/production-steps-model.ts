export interface IBusinessFlowForPlanning {
  Id: number;
  Name: string | null;
  Slno: number;
}

/** One line's Planning Process dropdown: its steps and their load state. */
export interface ILineSteps {
  steps: IBusinessFlowForPlanning[];
  loading: boolean;
  error: boolean;
}

export const EMPTY_LINE_STEPS: ILineSteps = { steps: [], loading: false, error: false };
