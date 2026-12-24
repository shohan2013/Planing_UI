export interface IViewRequisitionHeader {
  ReqID: number;
  RequisitionNumber: string;
  UnitId: number;
  UnitName: string;
  BusinessId: number;
  BusinessName: string;
  ReqDate: Date | null;
  StartDate: Date | null;
  EndDate: Date | null;
  Remarks: string | null;
  CREATEDBY: number | null;
  CreatedByName: string | null;
  UPDATEDBY: number | null;
  CREATEDDATE: Date | null;
  UPDATEDDATE: Date | null;
  DocStatusId: number;
  IsActive: boolean;
  IsEditable: boolean;
  RequestCount: number;
}


export interface IViewRequisitionLine {
  ID: number;
  ReqID: number;
  ProductTypeId: number;
  ProductTypeName: string;
  ItemId: number;
  ItemName: string;
  SizeID: number | null;
  Size: string | null;
  Priority: number | null;
  UOMId: number;
  UOMName: string;
  Quantity: number;
  StockQuantity: number | null;
  SalesQuantity: number | null;
  UnresolvedRequestCount: number;
  RequestCount: number;
  Remarks: string | null;
  DocStatusId: number;
  IsActive: boolean;
  Count: number | null;
  TotalRequestedQuantity: number | null;
  TotalRemainingQuantity: number | null;
  RemainingQuantity: number | null;
  ProducedQuantity: number | null;
  CountedRequisitions: Record<string, string>;
}


export interface IViewRequisition {
  Header: IViewRequisitionHeader;
  Lines: IViewRequisitionLine[];
}