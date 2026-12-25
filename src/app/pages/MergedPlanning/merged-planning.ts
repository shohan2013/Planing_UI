import { Component, OnDestroy, OnInit, output, signal, TemplateRef, ViewChild, ChangeDetectorRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { Observable, Subject, takeUntil, tap, NEVER, of } from 'rxjs';
import { IBusiness } from 'src/app/core/model/Common/BusinessType/BusinessType';
import {
  ServerQueryRequest,
  ServerQueryResponse,
} from 'src/app/core/model/Common/Pagination/ServerQueryRequest';
import { IUnit } from 'src/app/core/model/Common/Unit/Unit';
import {
  IMergedPlanningLanding,
  IOriginalDOInformation,
} from 'src/app/core/model/MergedPlanning/merged-planning-landing-model';
import { DeliveryOrderView } from '../SalesOrder/sales-order-view/sales-order-view';
import { ServerSideFilteredPaginatedComponent } from 'src/app/core/server-side-filtered-paginated/server-side-filtered-paginated.component';
import { CommonService } from 'src/app/core/services/Common/CommonService';
import { MergedPlanningServices } from 'src/app/core/services/MergedPlanning/merged-planning-services';
import { PaginationComponent } from 'src/app/shared/pagination/pagination.component';
import { DateTimePipe } from 'src/app/shared/pipes/date-time-pipe';
import { MergedPlanningView } from './merged-planning-view/merged-planning-view';
import { NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';

@Component({
  selector: 'app-merged-planning',
  standalone: true,
  imports: [
    FormsModule,
    DateTimePipe,
    PaginationComponent,
    MergedPlanningView,
  ],
  templateUrl: './merged-planning.html',
  styleUrl: './merged-planning.scss',
})
export class MergedPlanning
  extends ServerSideFilteredPaginatedComponent<IMergedPlanningLanding>
  implements OnInit, OnDestroy
{
  /** Fired after a plan is saved; the Planning landing moves to the HISTORY tab. */
  readonly planSaved = output<void>();

  private destroy$ = new Subject<void>();
  units: IUnit[];
  businesses: IBusiness[];
  selectedUnitId: Number = 0;
  selectedBusinessId: Number = 0;
  /** True once the Unit list has loaded (or failed); the table waits for it. */
  private unitsLoaded = false;
  /** Zoneless: plain fields set from HTTP need an explicit re-render. */
  private readonly cdr = inject(ChangeDetectorRef);

  // NEW: template ref for the merged-planning-view modal, opened via NgbModal
  @ViewChild('mergedPlanningViewModal')
  mergedPlanningViewModal!: TemplateRef<any>;
  selectedHeaderId = signal<number | null>(null);

  constructor(
    private mergedPlanningService: MergedPlanningServices,
    private commonService: CommonService,
    private toaster: ToastrService,
    private modalService: NgbModal, // NEW
  ) {
    super();
  }

  ngOnInit(): void {
    this.GetUnitList();
    //this.retry();
  }

  protected override fetchData(
    request: ServerQueryRequest,
  ): Observable<ServerQueryResponse<IMergedPlanningLanding>> {
    // Wait for the Unit list: GetUnitList() calls retry(), which replaces this.
    if (!this.unitsLoaded) {
      return NEVER;
    }
    // No unit available: nothing to show, so skip the API call.
    if (!this.selectedUnitId) {
      return of({ Data: [], Total: 0, Page: request.page, PageSize: request.pageSize, TotalPages: 0 });
    }
    return this.mergedPlanningService
      .GetMergedPlanning(request, this.selectedUnitId, this.selectedBusinessId)
      .pipe(
        tap((response) => console.log('Merged Planning Response', response)),
      );
  }

  onUnitFilterChange(): void {
    //console.log(this.selectedUnitId);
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
        //console.log(data);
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

  /* ---------- Original DO / Requisition codes ---------- */

  /** How many original codes are shown before the "+N" toggle. */
  readonly originalCodeLimit = 2;
  /** Row ids whose original-code list is expanded. */
  expandedOriginalRows = signal<Set<number>>(new Set());

  isOriginalExpanded(id: number): boolean {
    return this.expandedOriginalRows().has(id);
  }

  toggleOriginalCodes(id: number): void {
    this.expandedOriginalRows.update((set) => {
      const next = new Set(set);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  /* ---------- Original DO / Requisition view (reuses DeliveryOrderView) ---------- */

  private viewModalRef: NgbModalRef | null = null;

  openOriginalOrder(original: IOriginalDOInformation, item: IMergedPlanningLanding): void {
    if (this.viewModalRef) return;

    const modalRef = this.modalService.open(DeliveryOrderView, {
      fullscreen: true,
      windowClass: 'fullscreen-modal',
    });

    this.viewModalRef = modalRef;
    modalRef.componentInstance.fullscreen = true;
    modalRef.componentInstance.soid = original.ID;
    modalRef.componentInstance.workTypeCode = item.WorkTypeCode || 'DO';
    modalRef.componentInstance.isOpen = true;

    const clearReference = (): void => {
      if (this.viewModalRef === modalRef) {
        this.viewModalRef = null;
      }
    };

    modalRef.result.then(clearReference, clearReference);
  }

  openPlanning(item: IMergedPlanningLanding): void {
    this.selectedHeaderId.set(item.Id);
    this.modalService.open(this.mergedPlanningViewModal, {
      scrollable: true,
      fullscreen: true,
      windowClass: 'fullscreen-modal',
    });
  }

  ngOnDestroy(): void {
    this.viewModalRef?.close();
    this.destroy$.next();
    this.destroy$.complete();
  }
}
