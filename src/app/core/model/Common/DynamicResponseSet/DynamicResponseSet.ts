export interface IDynamicResponseColumn {
  Key: string;
  DisplayName: string | null;
  SqlType: string;
}

export type DynamicCellValue = any; //string | number | boolean | null |

export interface IDynamicResponseSet {
  Columns: IDynamicResponseColumn[];
  Rows: Record<string, DynamicCellValue>[];
}

// when table is paginated It has some additional info
import { ServerQueryResponse } from '../Pagination/ServerQueryRequest';

export interface IDynamicPaginatedResponseSet extends ServerQueryResponse<
  Record<string, DynamicCellValue>
> {
  Columns: IDynamicResponseColumn[];
  // Rows: is  Data: T[]; of ServerQueryResponse
}

/** the API response shape is 
 
'''
{
  "Columns": [
    {                        |     {                             |     {                             |     {                             |     {                               |     {                          |     {                           |     {                             |     {                             |     {
      "Key": "SOID",         |       "Key": "DOCode",            |       "Key": "REQCode",           |       "Key": "CreatedDate",       |       "Key": "ReqDeliveryDate",     |       "Key": "UnitID",         |       "Key": "Unit",            |       "Key": "BusinessID",        |       "Key": "Business",          |       "Key": "TotalQuantity",
      "SqlType": "bigint"    |       "SqlType": "varchar(50)"    |       "SqlType": "varchar(50)"    |       "SqlType": "datetime"       |       "SqlType": "datetime"         |       "SqlType": "int"         |       "SqlType": "varchar(50)"  |       "SqlType": "int"            |       "SqlType": "varchar(500)"   |       "SqlType": "decimal(18,4)"
    }                        |     },                            |     },                            |     },                            |     },                              |     },                         |     },                          |     },                            |     },                            |     }
  ],
  
  "Data": [
    {
      "SOID": 95,            |                                   |"REQCode": "REQ-ACRL-3-1226",  | "CreatedDate": "2026-12-10T15:55:46.887", | "ReqDeliveryDate": "2026-12-10T15:55:46.887", | "UnitID": 6,     |        "Unit": "ACRL",          |        "BusinessID": 1,           |       "Business": "AKIJ",         |           "TotalQuantity": 120.0000
    }
  ],

 * the column  "Key": "DOCode",  is fictional / a different possibility that is mapped in the page's table model but it will not come via the response nor will it's Data :[]

// Additional Pagination Data

  "Total": 1,
  "Page": 1,
  "PageSize": 10,
  "TotalPages": 1
} '''


*/
