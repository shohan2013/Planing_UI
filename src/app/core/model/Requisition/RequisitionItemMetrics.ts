export interface IRequisitionItemMetrics {
  ItemId: number;
  ProductTypeId: number | null;
  Count: number | null;
  TotalRequestedQuantity: number | null;
  TotalRemainingQuantity: number | null;
  RemainingQuantity: number | null;
  ProducedQuantity: number | null;
  CountedRequisitions: Record<string, string>;
}