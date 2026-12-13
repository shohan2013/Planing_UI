import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import {
  ServerQueryRequest,
  ServerQueryResponse,
} from '../../model/Common/Pagination/ServerQueryRequest';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { GlobalConstant } from '../../constants/global.constants';
import { IMergedPlanningDetails } from '../../model/MergedPlanning/merged-planning-model';
import { IMergedPlanningLanding } from '../../model/MergedPlanning/merged-planning-landing-model';
import {
  IProductionPlanHeader,
  IProductionPlanLine,
  IProductionPlanSaveRequest,
} from '../../model/MergedPlanning/planning-processes-model';
import { IApiResponse } from '../../model/Response/ApiResponse';

@Injectable({
  providedIn: 'root',
})
export class MergedPlanningServices {
  constructor(private http: HttpClient) {}

  GetMergedPlanning(
    request: ServerQueryRequest,
    unitId: Number,
    BusinessesId: Number,
  ): Observable<ServerQueryResponse<IMergedPlanningLanding>> {
    return this.http.get<ServerQueryResponse<IMergedPlanningLanding>>(
      `${environment.API_URL}${GlobalConstant.API_END_POINTS.MergedPlanning}?GlobalSearch=${encodeURIComponent(request.globalSearch ?? '')}&PageIndex=${request.page}&PageSize=${request.pageSize}&UnitId=${unitId}&BusinessId=${BusinessesId}`,
    );
  }

  // NEW: fetches Header + Lines for a single merged DO, used by merged-planning-view
  GetMergedPlanningDetails(
    headerId: number,
  ): Observable<IMergedPlanningDetails> {
    return this.http.get<IMergedPlanningDetails>(
      `${environment.API_URL}${GlobalConstant.API_END_POINTS.MergedPlanningDetails}/${headerId}`,
    );
  }

  SavePlan(
    header: IProductionPlanHeader,
    lines: IProductionPlanLine[],
  ): Observable<IApiResponse> {
    const payload: IProductionPlanSaveRequest = {
      Header: header,
      Lines: lines,
    };
    return this.http.post<IApiResponse>(
      `${environment.API_URL}${GlobalConstant.API_END_POINTS.SavePlans}`,
      payload,
    );
  }
}
