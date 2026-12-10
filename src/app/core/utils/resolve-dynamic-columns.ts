import { IDynamicResponseColumn } from '../model/Common/DynamicResponseSet/DynamicResponseSet';
import { DynamicColumnDisplay } from '../model/Common/DynamicResponseSet/dynamic-column-display.model';

export interface ResolvedDynamicColumn extends DynamicColumnDisplay {
  sqlType: string;
}

export function resolveDynamicColumns(  apiColumns: readonly IDynamicResponseColumn[],  displayColumns: readonly DynamicColumnDisplay[],): ResolvedDynamicColumn[]
 {
  const apiByKey = new Map( apiColumns.map(column => [column.Key, column] as const), );
  const configuredKeys = new Set(displayColumns.map(column => column.key));

  for (const column of apiColumns) {
    if (!configuredKeys.has(column.Key)) {
      console.warn(`API column "${column.Key}" has no display-list entry.`);
    }
  }

  return displayColumns.flatMap(column => {
    const apiColumn = apiByKey.get(column.key);
    return apiColumn && column.label.trim()
      ? [{ key: column.key, label: column.label, sqlType: apiColumn.SqlType }]
      : [];
  });
}