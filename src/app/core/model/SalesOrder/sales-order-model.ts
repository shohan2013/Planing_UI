export interface IDeliveryOrder {
  SOID: number;
  Code: String;
  CreatedDate: Date;
  ReqDeliveryDate: Date | null;
  Unit: String;
  Business: String | null;
  CustomerName: String | null;
  TotalQuantity: number;
}

export interface IDeliveryOrderLine {
  ID: number;
  ProductType: string;
  ProductId: number;
  ProductName: string;
  Size: string;
  Uom: string;
  Quantity: number;
  PriorityName: string;
}

export interface IMergeDeliveryOrderRequest {
  DeliveryOrderIds: number[] | null;
  MergePolicyId: number;
  WorkTypeCode: string;
  Remarks: string | null;
  DocumentCreatedBy: number;
  IsCombineDO: boolean;
  BusinessID: number;
  UnitID: number;
  Business: String;
  Unit: String;
}

export interface IMergePolicy {
  Id: number;
  Code: string | null;
  Name: string;
  Description: string | null;
  IsDefault: boolean;
}

/** Query of SalesOrderLanding/GetOrderLineWisePreview (COF tempered order sheet). */
export interface IOrderLineWisePreviewRequest {
  workTypeId: number;
  unitId: number;
  businessId: number;
  /** yyyy-MM-dd, or '' for no limit (then the parameter is not sent). */
  startDate: string;
  endDate: string;
  thicknessId: number;
  colorId: number;
  categoryId: number;
  customerIds: number[];
}

/** One line of SalesOrderLanding/GetOrderLineWisePreview. SFT and weight are per piece. */
export interface IOrderLineWisePreview {
  Id: number;
  ERPSOID: number;
  CustomerId: number;
  CustomerName: string;
  Code: string;
  ProductId: number;
  ColorId: number;
  ColorName: string;
  TemperedItemId: number;
  TemperedItemName: string;
  ThicknessId: number;
  ThicknessName: string;
  ActualSizeInch: string;
  ActualSizeMM: string;
  PCS: number;
  /** SFT of one piece, sent as text by the backend (e.g. "18.41"). */
  ActualSFT: string;
  /** Weight of one piece in MT. */
  ActualWeightMT: number;
}

/** Response of MergeDeliveryOrder/PreviewMerge (same body as MergeDOs).
 *  The columns are dynamic: they depend on the merge policy. */
export interface IMergePreview {
  MergePolicyId: number;
  MergePolicyName: string;
  /** Keys the policy groups by, e.g. ["Size"] or ["ThicknessId", "TemperedItemId"]. */
  GroupingKeys: string[];
  /** Columns of each merged (grouped) line. */
  GroupedLineColumns: IMergePreviewColumn[];
  /** Columns of each original line. */
  OriginalLineColumns: IMergePreviewColumn[];
  /** One entry per product the policy produces after merging. */
  MergedProducts: IMergedProduct[];
}

/** e.g. { Key: "TotalQuantity", DisplayName: "Total Quantity", DataType: "number" } */
export interface IMergePreviewColumn {
  Key: string;
  DisplayName: string;
  /** "integer" | "number" | "string" ... */
  DataType: string;
}

/** A preview row, keyed by column Key. */
export type IMergePreviewRow = Record<string, any>;

/** A product after merging, with the original lines it was built from. */
export interface IMergedProduct {
  GroupedLine: IMergePreviewRow;
  OriginalLines: IMergePreviewRow[];
}
