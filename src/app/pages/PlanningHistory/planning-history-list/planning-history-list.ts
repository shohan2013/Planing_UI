import { Component, OnDestroy, OnInit, signal, TemplateRef, ViewChild, ChangeDetectorRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { Observable, Subject, takeUntil, tap, NEVER, of } from 'rxjs';
import { IBusiness } from 'src/app/core/model/Common/BusinessType/BusinessType';
import {
  ServerQueryRequest,
  ServerQueryResponse,
} from 'src/app/core/model/Common/Pagination/ServerQueryRequest';
import { IUnit } from 'src/app/core/model/Common/Unit/Unit';
import { IPlanningHistory } from 'src/app/core/model/PlanningHistory/planning-history-model';
import { ServerSideFilteredPaginatedComponent } from 'src/app/core/server-side-filtered-paginated/server-side-filtered-paginated.component';
import { CommonService } from 'src/app/core/services/Common/CommonService';
import { PlanningHistoryServices } from 'src/app/core/services/PlanningHistory/planning-history-services';
import { PaginationComponent } from 'src/app/shared/pagination/pagination.component';
import { DateTimePipe } from 'src/app/shared/pipes/date-time-pipe';
import { PlanningEditView } from '../planning-edit-view/planning-edit-view';

@Component({
  selector: 'app-planning-history-list',
  standalone: true,
  imports: [FormsModule, DateTimePipe, PaginationComponent, PlanningEditView],
  templateUrl: './planning-history-list.html',
  styleUrl: './planning-history-list.scss',
})
export class PlanningHistoryList
  extends ServerSideFilteredPaginatedComponent<IPlanningHistory>
  implements OnInit, OnDestroy
{
  private destroy$ = new Subject<void>();
  units: IUnit[];
  businesses: IBusiness[];
  selectedUnitId: Number = 0;
  selectedBusinessId: Number = 0;
  /** True once the Unit list has loaded (or failed); the table waits for it. */
  private unitsLoaded = false;
  /** Zoneless: plain fields set from HTTP need an explicit re-render. */
  private readonly cdr = inject(ChangeDetectorRef);

  @ViewChild('planningEditModal')
  planningEditModal!: TemplateRef<any>;
  selectedHeaderId = signal<number | null>(null);

  constructor(
    private planningHistoryService: PlanningHistoryServices,
    private commonService: CommonService,
    private modalService: NgbModal,
  ) {
    super();
  }

  ngOnInit(): void {
    this.GetUnitList();
  }

  protected override fetchData(
    request: ServerQueryRequest,
  ): Observable<ServerQueryResponse<IPlanningHistory>> {
    // Wait for the Unit list: GetUnitList() calls retry(), which replaces this.
    if (!this.unitsLoaded) {
      return NEVER;
    }
    // No unit available: nothing to show, so skip the API call.
    if (!this.selectedUnitId) {
      return of({ Data: [], Total: 0, Page: request.page, PageSize: request.pageSize, TotalPages: 0 });
    }
    return this.planningHistoryService
      .GetPlanningHistory(request, this.selectedUnitId, this.selectedBusinessId)
      .pipe(
        tap((response) => console.log('Planning History Response', response)),
      );
  }

  onUnitFilterChange(): void {
    this.selectedBusinessId = 0;
    this.GetBusinessList();
    this.currentPage.set(1);
    this.retry();
  }

  onBusinessFilterChange(): void {
    this.currentPage.set(1);
    this.retry();
  }

  GetBusinessList(): void {
    // Businesses belong to a unit: no unit, no call.
    if (!this.selectedUnitId) {
      this.businesses = [];
      return;
    }
    this.commonService
      .GetBusinessList(this.selectedUnitId)
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        this.businesses = data;
        this.cdr.markForCheck();
      });
  }

  GetUnitList(): void {
    this.commonService
      .GetUnitList()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (data) => {
          this.units = data ?? [];
          // Select the first unit by default; with no units, leave it empty.
          if (this.units.length > 0) {
            this.selectedUnitId = this.units[0].Id;
            this.GetBusinessList();
          }
          this.unitsLoaded = true;
          this.cdr.markForCheck();
          this.retry();
        },
        error: () => {
          this.units = [];
          this.unitsLoaded = true;
          this.cdr.markForCheck();
          this.retry();
        },
      });
  }

  openPlan(item: IPlanningHistory): void {
    this.selectedHeaderId.set(item.Id);
    this.modalService.open(this.planningEditModal, {
      scrollable: true,
      fullscreen: true,
      windowClass: 'fullscreen-modal',
    });
  }

  onPlanUpdated(): void {
    this.retry();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
