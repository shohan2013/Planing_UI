export interface IBulkRequisitionItemsRequest { // filters
  UnitID: number;
  BusinessID: number;
  FromDate: string;
  ToDate: string;
  SizeID: number;
  SubCategoryID: number;
  GradeID?: number;
  ProductTypeId: number;
  ExcludeReqId: number;
}


export interface IBulkRequisitionItem {
  ItemID: number;
  ItemName: string;

  SizeId: number | null;
  Size: string | null;

}