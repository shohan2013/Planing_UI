export interface IDynamicResponseColumn {
  Key: string;
  SqlType: string;
  Precision: number | null;
  Scale: number | null;
}

export type DynamicCellValue = string | number | boolean | null;

export interface IDynamicResponseSet {
  Columns: IDynamicResponseColumn[];
  Rows: Record<string, DynamicCellValue>[];
}