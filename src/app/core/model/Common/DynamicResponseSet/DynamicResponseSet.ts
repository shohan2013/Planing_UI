import { ServerQueryResponse } from '../Pagination/ServerQueryRequest';

export interface IDynamicResponseColumn {
  Key: string;
  SqlType: string;
}

export type DynamicCellValue = string | number | boolean | null;

export interface IDynamicResponseSet {
  Columns: IDynamicResponseColumn[];
  Rows: Record<string, DynamicCellValue>[];
}

export interface IDynamicPaginatedResponseSet
  extends ServerQueryResponse<Record<string, DynamicCellValue>> {
  Columns: IDynamicResponseColumn[];
}