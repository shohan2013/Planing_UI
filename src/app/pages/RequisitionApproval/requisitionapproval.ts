import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { ToastrService } from 'ngx-toastr';
import { EMPTY, Observable, Subject, finalize, takeUntil } from 'rxjs';
import { IBusiness } from 'src/app/core/model/Common/BusinessType/BusinessType';
import { IDropdownBind } from 'src/app/core/model/Common/dropdown-bind';
import { IUnit } from 'src/app/core/model/Common/Unit/Unit';
import { IRequisitionApprovalHeader } from 'src/app/core/model/RequisitionApproval/requisition-approval.model';
import { ServerQueryRequest, ServerQueryResponse } from 'src/app/core/model/Common/Pagination/ServerQueryRequest';
import { CommonService } from 'src/app/core/services/Common/CommonService';
import { RequisitionApprovalService } from 'src/app/core/services/RequisitionApproval/requisition-approval.service';
import { ServerSideFilteredPaginatedComponent } from 'src/app/core/server-side-filtered-paginated/server-side-filtered-paginated.component';
import { PaginationComponent } from 'src/app/shared/pagination/pagination.component';
import { DateTimePipe } from '../../shared/pipes/date-time-pipe';
import { MenuPermissionDirective } from 'src/app/core/directives/menu-permission.directive';
import { PermissionAction } from 'src/app/core/services/Authorization/authorization.service';
import { RequisitionApprovalViewModalComponent } from './RequisitionApprovalComponents/requisition-approval-view-modal.component';

import { RequisitionRequestsComponent } from './RequisitionRequestComponents/requisition-requests.component';

@Component({
  selector: 'app-requisition-approval',
  standalone: true,
  imports: [CommonModule, FormsModule, PaginationComponent, DateTimePipe, MenuPermissionDirective],
  templateUrl: './requisitionapproval.html',
  styleUrl: './requisitionapproval.scss',
})
export class RequisitionApproval extends ServerSideFilteredPaginatedComponent<IRequisitionApprovalHeader> implements OnInit, OnDestroy {
  readonly PermissionAction = PermissionAction;
  selectedStatusId = 0;
  selectedUnitFilterId: number | null = null;
  selectedBusinessFilterId = 0;
  readonly units = signal<IUnit[]>([]);
  readonly businesses = signal<IBusiness[]>([]);
  readonly documentStatuses = signal<IDropdownBind[]>([]);
  readonly businessesLoading = signal(false);
  readonly actionInProgress = signal(false);
  private viewModalRef: NgbModalRef | null = null;
  private requestHistoryModalRef: NgbModalRef | null = null;
  private readonly destroy$ = new Subject<void>();
  private readonly cancelBusinesses$ = new Subject<void>();

  constructor(private readonly commonService: CommonService, private readonly modalService: NgbModal, private readonly approvalService: RequisitionApprovalService, private readonly toastr: ToastrService) {
    super();
  }

  ngOnInit(): void {
    // this.pageSize.set(2);
    this.loadUnits();
    this.loadDocumentStatuses();
  }

  get approvalStatuses(): IDropdownBind[] {
        return this.documentStatuses().filter(status => [2, 4, 5].includes(Number(status.Id)));
  }

  get selectedStatusCode(): string {
    if (this.selectedStatusId === 2) return 'PEND';
    if (this.selectedStatusId === 4) return 'APPR';
    if (this.selectedStatusId === 5) return 'REJC';
    return '';
  }

  protected override fetchData(request: ServerQueryRequest): Observable<ServerQueryResponse<IRequisitionApprovalHeader>> {
    // if (!this.selectedStatusCode) return EMPTY;
    if (!this.selectedStatusCode || !this.selectedUnitFilterId) return EMPTY;
    const enroll = Number(localStorage.getItem('Enroll'));
    if (!enroll) {
      this.toastr.error('Unable to identify the current user.');
      return EMPTY;
    }
    return this.approvalService.GetData(request, enroll, this.selectedStatusCode, this.selectedUnitFilterId, this.selectedBusinessFilterId);
  }

  // onStatusChange(statusId: number): void {
  //   this.selectedStatusId = Number(statusId);
  //   this.currentPage.set(1);
  //   if (this.selectedStatusCode) this.retry();
  // }
  onStatusChange(statusId: number): void {
  this.selectedStatusId = Number(statusId);
  this.currentPage.set(1);
  if (this.selectedStatusCode && this.selectedUnitFilterId) this.retry();
}

  // onUnitFilterChange(unitId: number | null): void {
  //   this.cancelBusinesses$.next();
  //   this.selectedUnitFilterId = unitId === null ? null : Number(unitId);
  //   this.selectedBusinessFilterId = 0;
  //   this.businesses.set([]);
  //   this.businessesLoading.set(false);
  //   this.currentPage.set(1);
  //   if (this.selectedUnitFilterId !== null && this.selectedUnitFilterId > 0) {
  //     this.loadBusinesses(this.selectedUnitFilterId);
  //   }
  //   if (this.selectedStatusCode) this.retry();
  // }
  onUnitFilterChange(unitId: number): void {
    if (!unitId || unitId <= 0) return;
    this.cancelBusinesses$.next();
    this.selectedUnitFilterId = Number(unitId);
    this.selectedBusinessFilterId = 0;
    this.businesses.set([]);
    this.businessesLoading.set(false);
    this.currentPage.set(1);
    this.loadBusinesses(this.selectedUnitFilterId);
    if (this.selectedStatusCode) this.retry();
  }

  onBusinessFilterChange(businessId: number): void {
    this.selectedBusinessFilterId = Number(businessId);
    this.currentPage.set(1);
    if (this.selectedStatusCode) this.retry();
  }

  openRequestHistory(header: IRequisitionApprovalHeader): void {
    if (this.selectedStatusCode !== 'APPR' || header.ApprovalStatusCode !== 'APPR' ||
        this.viewModalRef || this.requestHistoryModalRef) return;

    const ref = this.modalService.open(RequisitionRequestsComponent, {
      fullscreen: true,
      windowClass: 'fullscreen-modal',
      scrollable: true,
      backdrop: 'static',
      keyboard: false,
      ariaLabelledBy: 'resolve-requisition-title',
    });

    this.requestHistoryModalRef = ref;
    const component: RequisitionRequestsComponent = ref.componentInstance;
    component.header = header;
    component.documentStatuses = this.documentStatuses();

    const clearReference = (): void => {
      if (this.requestHistoryModalRef === ref) this.requestHistoryModalRef = null;
    };
      void ref.result.then(changed => {
      clearReference();
      if (changed === true) this.retry();
    }, clearReference);
  }

  openViewModal(header: IRequisitionApprovalHeader): void {
    if (this.viewModalRef || this.requestHistoryModalRef || !this.selectedStatusCode) return;
    try {
      const modalRef = this.modalService.open(RequisitionApprovalViewModalComponent, {
        fullscreen: true,
        windowClass: 'fullscreen-modal',
      });
      this.viewModalRef = modalRef;
      modalRef.componentInstance.header = header;
      modalRef.componentInstance.docStatus = this.selectedStatusCode;
      const clearReference = (): void => {
        if (this.viewModalRef === modalRef) this.viewModalRef = null;
      };
      modalRef.result.then(clearReference, clearReference);
    } catch {
      this.viewModalRef = null;
      this.toastr.error('Unable to open the requisition details.');
    }
  }



    approveRequisition(header: IRequisitionApprovalHeader): void {
    this.submitApprovalAction(header, false);
  }

  rejectRequisition(header: IRequisitionApprovalHeader): void {
    this.submitApprovalAction(header, true);
  }

  private submitApprovalAction(header: IRequisitionApprovalHeader, reject: boolean): void {
    if (this.actionInProgress() || header.ApprovalStatusCode !== 'PEND') return;

    const enroll = Number(localStorage.getItem('Enroll'));
    if (!Number.isInteger(enroll) || enroll <= 0) {
      this.toastr.error('Unable to identify the current user.');
      return;
    }

    if (!window.confirm(
      reject ? 'Reject this requisition?' : 'Approve this requisition?',
    )) return;

    this.actionInProgress.set(true);

    const request$ = reject
      ? this.approvalService.RejectProcess(header.ApprovalHistoryId, enroll)
      : this.approvalService.AcceptProcess(header.ApprovalHistoryId, enroll);

    request$
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => this.actionInProgress.set(false)),
      )
      .subscribe({
        next: response => {
          if (!response.Status) {
            this.toastr.error(response.Message || 'Unable to process this requisition.');
            return;
          }

          this.toastr.success(response.Message || (reject ? 'Rejected successfully.' : 'Approved successfully.'));
          this.currentPage.set(1);
          this.retry();
        },
        error: error => {
          const message = error.error?.detail
            || error.error?.Detail
            || error.error?.Message
            || error.error?.message
            || 'Unable to process this requisition.';
          this.toastr.error(message);
        },
      });
  }

  // private loadUnits(): void {
  //   this.commonService.GetUnitList()
  //     .pipe(takeUntil(this.destroy$))
  //     .subscribe({
  //       next: units => this.units.set(units),
  //       error: () => {
  //         this.units.set([]);
  //         this.toastr.error('Unable to load the Unit filter.');
  //       },
  //     });
  // }

  private loadUnits(): void {
  this.commonService.GetUnitList()
    .pipe(takeUntil(this.destroy$))
    .subscribe({
      next: units => {
        this.units.set(units);
        if (units.length === 1) {
          this.onUnitFilterChange(units[0].Id);
        }
      },
      error: () => {
        this.units.set([]);
        this.toastr.error('Unable to load the Unit filter.');
      },
    });
}



  private loadBusinesses(unitId: number): void {
    this.businessesLoading.set(true);
    this.commonService.GetBusinessList(unitId)
      .pipe(
        takeUntil(this.cancelBusinesses$),
        takeUntil(this.destroy$),
        finalize(() => this.businessesLoading.set(false)),
      )
      .subscribe({
        next: businesses => this.businesses.set(businesses),
        error: () => {
          this.businesses.set([]);
          this.toastr.error('Unable to load the Business filter.');
        },
      });
  }

  private loadDocumentStatuses(): void {
    this.commonService.GetDocumentStatusList()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: statuses => this.documentStatuses.set(statuses),
        error: () => {
          this.documentStatuses.set([]);
          this.toastr.error('Unable to load document statuses.');
        },
      });
  }

  ngOnDestroy(): void {
    this.viewModalRef?.dismiss('approval-page-destroyed');
    this.requestHistoryModalRef?.dismiss('approval-page-destroyed');
    this.viewModalRef = null;
    this.destroy$.next();
    this.destroy$.complete();
    this.cancelBusinesses$.next();
    this.cancelBusinesses$.complete();
  }
}