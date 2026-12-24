import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import {
  ServerQueryRequest,
  ServerQueryResponse,
} from '../../model/Common/Pagination/ServerQueryRequest';
import { map, Observable } from 'rxjs';
import {
  IDeliveryOrder,
  IDeliveryOrderLine,
  IMergeDeliveryOrderRequest,
  IMergePolicy,
  IMergePreview,
  IOrderLineWisePreview,
  IOrderLineWisePreviewRequest,
} from '../../model/SalesOrder/sales-order-model';
import { environment } from 'src/environments/environment';
import { GlobalConstant } from '../../constants/global.constants';
import { IApiResponse } from '../../model/Response/ApiResponse';
import {
  IDynamicPaginatedResponseSet,
  IDynamicResponseSet,
} from '../../model/Common/DynamicResponseSet/DynamicResponseSet';

@Injectable({
  providedIn: 'root',
})
export class DeliveryOrderService {
  constructor(private http: HttpClient) {}

  GetDeliverOrders(
    request: ServerQueryRequest,
    unitId: Number,
    BusinessesId: Number,
    workTypeId: number,
  ): Observable<ServerQueryResponse<IDeliveryOrder>> {
    return this.http.get<ServerQueryResponse<IDeliveryOrder>>(
      `${environment.API_URL}${GlobalConstant.API_END_POINTS.DeliveryOrders}?GlobalSearch=${encodeURIComponent(request.globalSearch ?? '')}&PageIndex=${request.page}&PageSize=${request.pageSize}&UnitId=${unitId}&BusinessId=${BusinessesId}&WorkTypeId=${workTypeId}`,
    );
  }

  /** GET SalesOrderLanding/GetDOHeaderData/{SOID}?WorkTypeCode= */
  GetDeliveryOrderHeader(
    SOID: Number,
    workTypeCode: string,
  ): Observable<IDeliveryOrder | null> {
    return this.http
      .get<any>(
        `${environment.API_URL}${GlobalConstant.API_END_POINTS.DeliveryOrderHeader}/${SOID}?WorkTypeCode=${workTypeCode}`,
      )
      .pipe(
        // Backend may return the header as an object, a single-item list, or wrapped in Data.
        map((res) => {
          const body = res?.Data ?? res?.data ?? res;
          const header = Array.isArray(body) ? body[0] : body;
          return (header ?? null) as IDeliveryOrder | null;
        }),
      );
  }

  GetDeliveryOrdersDetails(
    SOID: Number,
    workTypeCode: string,
  ): Observable<IDeliveryOrderLine[]> {
    return this.http.get<IDeliveryOrderLine[]>(
      `${environment.API_URL}${GlobalConstant.API_END_POINTS.DeliveryOrderLine}/${SOID}?WorkTypeCode=${workTypeCode}`,
    );
  }

  GetDynamicDODataTest(
    request: ServerQueryRequest,
    unitId: number,
    businessId: number,
    workTypeId: number,
    thicknessId: number = 0,
    colorId: number = 0,
    tempItemId: number = 0,
    startDate: string = '',
    endDate: string = '',
    customerIds: number[] = [],
  ): Observable<IDynamicPaginatedResponseSet> {
    const params = new HttpParams()
      .set('GlobalSearch', request.globalSearch ?? '')
      .set('PageIndex', request.page)
      .set('PageSize', request.pageSize)
      .set('UnitId', unitId)
      .set('BusinessId', businessId)
      .set('WorkTypeId', workTypeId)
      .set('ThicknessId', thicknessId)
      .set('ColorId', colorId)
      .set('TempItemId', tempItemId)
      .set('StartDate', startDate)
      .set('EndDate', endDate)
      .set('CustomerIdsJson', JSON.stringify(customerIds));

    return this.http.get<IDynamicPaginatedResponseSet>(
      `${environment.API_URL}${GlobalConstant.API_END_POINTS.GetDynamicDODataTest}`,
      { params },
    );
  }

  GetDynamicDOLineDataTest(
    soIds: number[],
    workTypeCode: string,
  ): Observable<IDynamicResponseSet> {
    const params = new HttpParams().set('workTypeCode', workTypeCode);

    return this.http.post<IDynamicResponseSet>(
      `${environment.API_URL}${GlobalConstant.API_END_POINTS.GetDynamicDOLineDataTest}`,
      soIds,
      { params },
    );
  }

  /** GET SalesOrderLanding/GetOrderLineWisePreview: COF lines for the tempered order sheet. */
  GetOrderLineWisePreview(
    request: IOrderLineWisePreviewRequest,
  ): Observable<IOrderLineWisePreview[]> {
    let params = new HttpParams()
      .set('workTypeId', request.workTypeId)
      .set('unitId', request.unitId)
      .set('businessId', request.businessId)
      // OrderIdsJson is not sent (API default "[]"): the preview goes by the filters only.
      .set('thicknessId', request.thicknessId)
      .set('colorId', request.colorId)
      .set('categoryId', request.categoryId)
      .set('customerIdsJson', JSON.stringify(request.customerIds));

    // The dates are DateOnly on the backend: an empty string fails binding, so leave them out.
    if (request.startDate) {
      params = params.set('startDate', request.startDate);
    }
    if (request.endDate) {
      params = params.set('endDate', request.endDate);
    }

    return this.http.get<IOrderLineWisePreview[]>(
      `${environment.API_URL}${GlobalConstant.API_END_POINTS.GetOrderLineWisePreview}`,
      { params },
    );
  }

  /** ===========================   Merge Orders    ====================================== */

  /** GET MergeDeliveryOrder/GetMergePolicies?UnitId=&BusinessId=&WorkTypeCode= */
  GetMergePolicies(
    unitId: number,
    businessId: number,
    workTypeCode: string,
  ): Observable<IMergePolicy[]> {
    const params = new HttpParams()
      .set('UnitId', unitId)
      .set('BusinessId', businessId)
      .set('WorkTypeCode', workTypeCode);

    return this.http.get<IMergePolicy[]>(
      `${environment.API_URL}${GlobalConstant.API_END_POINTS.MergePolicies}`,
      { params },
    );
  }

  /** POST MergeDeliveryOrder/PreviewMerge, same body as MergeDOs, nothing is saved. */
  PreviewMerge(request: IMergeDeliveryOrderRequest): Observable<IMergePreview> {
    return this.http.post<IMergePreview>(
      `${environment.API_URL}${GlobalConstant.API_END_POINTS.MergePreview}`,
      request,
    );
  }

  MergeDO(selectedDOIds: IMergeDeliveryOrderRequest): Observable<IApiResponse> {
    return this.http.post<IApiResponse>(
      `${environment.API_URL}${GlobalConstant.API_END_POINTS.MergeDOs}`,
      selectedDOIds,
    );
  }
}
