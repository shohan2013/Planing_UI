import {
  Component,
  OnDestroy,
  OnInit,
  output,
  signal,
  computed,
  ChangeDetectorRef,
  inject,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgSelectModule } from '@ng-select/ng-select';
import { NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { HttpErrorResponse } from '@angular/common/http';
import { finalize, Observable, Subject, takeUntil, tap, NEVER, of, debounceTime, switchMap, catchError } from 'rxjs';
import { IBusiness } from 'src/app/core/model/Common/BusinessType/BusinessType';
import { ServerQueryRequest,} from 'src/app/core/model/Common/Pagination/ServerQueryRequest';
import { IUnit } from 'src/app/core/model/Common/Unit/Unit';
import { IDropdownBind } from 'src/app/core/model/Common/dropdown-bind';
import {
  IDeliveryOrder,
  IMergeDeliveryOrderRequest,
  IMergePolicy,
  IOrderLineWisePreviewRequest,
} from 'src/app/core/model/SalesOrder/sales-order-model';
import { ServerSideFilteredPaginatedComponent } from 'src/app/core/server-side-filtered-paginated/server-side-filtered-paginated.component';
import { CommonService } from 'src/app/core/services/Common/CommonService';
import { DeliveryOrderService } from 'src/app/core/services/SalesOrder/sales-order-service';
import { PaginationComponent } from 'src/app/shared/pagination/pagination.component';
import { DatePipe } from '@angular/common';
import { DeliveryOrdersCart } from './sales-order-cart/sales-orders-cart';
import { DeliveryOrderView } from './sales-order-view/sales-order-view';
import { MergePreview } from './sales-order-cart/merge-preview/merge-preview';
import { COFOrderPreview } from './cof-order-preview/cof-order-preview';
import { ToastrService } from 'ngx-toastr';

import { DynamicCellValue, IDynamicResponseColumn, IDynamicPaginatedResponseSet } from 'src/app/core/model/Common/DynamicResponseSet/DynamicResponseSet';
import { DateTimeInput } from 'src/app/shared/date-time-input/date-time-input';

@Component({
  selector: 'app-delivery-orders',
  standalone: true,
  imports: [
    FormsModule,
    DatePipe,
    NgSelectModule,
    DateTimeInput,
    PaginationComponent,
    DeliveryOrdersCart,
    MergePreview,
  ],
  templateUrl: './sales-orders.html',
  styleUrl: './sales-orders.scss',
})
export class DeliveryOrders extends ServerSideFilteredPaginatedComponent<Record<string, DynamicCellValue>>
  implements OnInit, OnDestroy
{
  /** Fired after a merge succeeds; the Planning landing moves to the PLANNING tab. */
  readonly merged = output<void>();

  private destroy$ = new Subject<void>();
  private workTypeChange$ = new Subject<void>();
  units: IUnit[];
  businesses: IBusiness[];
  workTypes: { Id: number; Code: string; Name: string }[] = [];

  selectedWorkTypeId = 0;
  selectedUnitId: Number = 0;
  selectedBusinessId: Number = 0;


  // Glass COF filters
  thicknesses = signal<IDropdownBind[]>([]);
  colors = signal<IDropdownBind[]>([]);
  tempItems = signal<IDropdownBind[]>([]);

  thicknessesLoading = signal(false);
  colorsLoading = signal(false);
  tempItemsLoading = signal(false);

  private readonly cofDateChange$ = new Subject<void>();
  private readonly cofFiltersRequestCancel$ = new Subject<void>();
  private cofFiltersDateKey: string | null = null;
  cofFiltersDebouncing = signal(false);

  selectedThicknessId: number | null = null;
  selectedColorId: number | null = null;
  selectedTempItemId: number | null = null;
  startDate = this.getLocalDate(-1);
  endDate = this.getLocalDate();

  private appliedCOFFilters = {
    thicknessId: 0,
    colorId: 0,
    tempItemId: 0,
    startDate: this.startDate,
    endDate: this.endDate,
    customerIds: [] as number[],
  };

  // Customer search
  customerResults = signal<IDropdownBind[]>([]);
  selectedCustomers = signal<IDropdownBind[]>([]);
  customerSearchLoading = signal(false);
  readonly customerSearch$ = new Subject<string>();
  private readonly customerSearchCancel$ = new Subject<void>();

  readonly customerOptions = computed(() => {
    const customers = new Map<number, IDropdownBind>();
    this.selectedCustomers().forEach(customer => customers.set(customer.Id, customer));
    this.customerResults().forEach(customer => customers.set(customer.Id, customer));
    return [...customers.values()];
  });

  readonly selectedCustomerIds = computed(() => this.selectedCustomers().map(customer => customer.Id));



  /** True once the Unit list has loaded (or failed); the table waits for it. */
  private unitsLoaded = false;
  /** Zoneless: plain fields set from HTTP need an explicit re-render. */
  private readonly cdr = inject(ChangeDetectorRef);

  readonly columns = signal<IDynamicResponseColumn[]>([]);
  readonly visibleColumns = computed(() => this.columns().filter(column => !!column.DisplayName));
  /** Checkbox column + dynamic backend columns + action column. */
  readonly tableColspan = computed(() => this.visibleColumns().length + 2);


  selectedDeliveryOrders = signal<IDeliveryOrder[]>([]);
  cartOpen = signal(false);
  private viewModalRef: NgbModalRef | null = null;

  // Merge policies for the cart's Unit + Business + Work Type
  mergePolicies = signal<IMergePolicy[]>([]);
  mergePoliciesLoading = signal(false);
  mergePoliciesError = signal<string | null>(null);
  isMerging = signal(false);
  private mergePolicyScopeKey: string | null = null;
  private mergePolicyRequest$ = new Subject<void>();

  // Merge preview: holds the exact body that Confirm will send to MergeDOs
  mergePreviewRequest = signal<IMergeDeliveryOrderRequest | null>(null);
  mergePreviewPolicyName = signal<string | null>(null);

  // Tempered order sheet (COF), opened full screen like the order View
  private cofPreviewModalRef: NgbModalRef | null = null;

  constructor(
    private deliveryOrderService: DeliveryOrderService,
    private commonService: CommonService,
    private toaster: ToastrService,
    private modalService: NgbModal,
  ) {
    super();
  }

  ngOnInit(): void {
    this.initializeCustomerSearch();
    this.initializeCOFDateChange();
    this.GetWorkTypes();
    this.GetUnitList();
  }

  protected override fetchData(request: ServerQueryRequest): Observable<IDynamicPaginatedResponseSet> {
    if (!this.unitsLoaded) {
      return NEVER;
    }

    if (!this.selectedUnitId) {
      this.columns.set([]);
      return of({
        Columns: [],
        Data: [],
        Total: 0,
        Page: request.page,
        PageSize: request.pageSize,
        TotalPages: 0,
      });
    }

    return this.deliveryOrderService
      .GetDynamicDODataTest(
        request,
        Number(this.selectedUnitId),
        Number(this.selectedBusinessId),
        this.selectedWorkTypeId,
        this.appliedCOFFilters.thicknessId,
        this.appliedCOFFilters.colorId,
        this.appliedCOFFilters.tempItemId,
        this.appliedCOFFilters.startDate,
        this.appliedCOFFilters.endDate,
        this.appliedCOFFilters.customerIds,
      )
      .pipe(
        takeUntil(this.workTypeChange$),
        tap((response) => {
          this.columns.set(response.Columns);
          console.log('Delivery Orders Response', response);
        }),
      );
  }

  onUnitFilterChange(): void {
    //console.log(this.selectedUnitId);
    this.selectedBusinessId = 0;
    this.resetCustomerFilter();
    this.appliedCOFFilters.customerIds = [];
    this.GetBusinessList();
    this.currentPage.set(1);
    this.retry();
  }

  onBusinessFilterChange(): void {
    this.currentPage.set(1);
    this.retry();
  }

  onWorkTypeFilterChange(): void {
    this.workTypeChange$.next();
    this.resetCOFFilters();
    this.loadCOFFilters();
    this.isLoading.set(true);
    this.error.set(null);

    this.selectedDeliveryOrders.set([]);
    this.cartOpen.set(false);
    this.closeView();
    this.resetMergePolicies();

    this.currentPage.set(1);
    this.retry();
  }

  GetWorkTypes(): void {
    this.commonService
      .getWorkTypes()
      .pipe(takeUntil(this.destroy$))
      .subscribe((data) => {
        //console.log('Work Types:', data);
        this.workTypes = data;
        this.selectedWorkTypeId = data[0]?.Id ?? 0;
        this.loadCOFFilters();
        this.cdr.markForCheck();
      });
  }


  private initializeCOFDateChange(): void {
    this.cofDateChange$
      .pipe(
        debounceTime(800),
        takeUntil(this.destroy$),
      )
      .subscribe(() => {
        if (this.cofFiltersDebouncing()) {
          this.cofFiltersDebouncing.set(false);
          this.loadCOFFilters();
        }
      });
  }

  onCOFDateChange(startMalformed: boolean, endMalformed: boolean): void {
    if (startMalformed || endMalformed || (this.startDate && this.endDate && this.startDate > this.endDate)) {
      this.cofFiltersRequestCancel$.next();
      this.cofFiltersDateKey = null;
      this.cofFiltersDebouncing.set(false);
      return;
    }

    const dateKey = `${this.startDate}|${this.endDate}`;

    if (this.cofFiltersDateKey === dateKey) {
      return;
    }

    this.cofFiltersRequestCancel$.next();
    this.cofFiltersDateKey = null;
    this.cofFiltersDebouncing.set(true);
    this.cofDateChange$.next();
  }

  GetCOFThickness(): void {
    this.thicknessesLoading.set(true);

    this.commonService.GetCOFThickness(this.startDate, this.endDate)
      .pipe(
        takeUntil(this.cofFiltersRequestCancel$),
        takeUntil(this.workTypeChange$),
        takeUntil(this.destroy$),
        finalize(() => this.thicknessesLoading.set(false)),
      )
      .subscribe({
        next: data => {
          this.thicknesses.set(data ?? []);

          if (!this.thicknesses().some(item => item.Id === this.selectedThicknessId)) {
            this.selectedThicknessId = null;
          }

          this.cdr.markForCheck();
        },
        error: () => {
          this.cofFiltersDateKey = null;
          this.thicknesses.set([]);
          this.selectedThicknessId = null;
          this.toaster.error('Unable to load thicknesses.');
          this.cdr.markForCheck();
        },
      });
  }

  GetCOFColor(): void {
    this.colorsLoading.set(true);

    this.commonService.GetCOFColor(this.startDate, this.endDate)
      .pipe(
        takeUntil(this.cofFiltersRequestCancel$),
        takeUntil(this.workTypeChange$),
        takeUntil(this.destroy$),
        finalize(() => this.colorsLoading.set(false)),
      )
      .subscribe({
        next: data => {
          this.colors.set(data ?? []);

          if (!this.colors().some(item => item.Id === this.selectedColorId)) {
            this.selectedColorId = null;
          }

          this.cdr.markForCheck();
        },
        error: () => {
          this.cofFiltersDateKey = null;
          this.colors.set([]);
          this.selectedColorId = null;
          this.toaster.error('Unable to load colors.');
          this.cdr.markForCheck();
        },
      });
  }

  GetCOFTempItem(): void {
    this.tempItemsLoading.set(true);

    this.commonService.GetCOFTempItem(this.startDate, this.endDate)
      .pipe(
        takeUntil(this.cofFiltersRequestCancel$),
        takeUntil(this.workTypeChange$),
        takeUntil(this.destroy$),
        finalize(() => this.tempItemsLoading.set(false)),
      )
      .subscribe({
        next: data => {
          this.tempItems.set(data ?? []);

          if (!this.tempItems().some(item => item.Id === this.selectedTempItemId)) {
            this.selectedTempItemId = null;
          }

          this.cdr.markForCheck();
        },
        error: () => {
          this.cofFiltersDateKey = null;
          this.tempItems.set([]);
          this.selectedTempItemId = null;
          this.toaster.error('Unable to load categories.');
          this.cdr.markForCheck();
        },
      });
  }




  private initializeCustomerSearch(): void {
    this.customerSearch$
      .pipe(
        tap(() => {
          this.customerSearchCancel$.next();
          this.customerResults.set([]);
        }),
        debounceTime(400),
        switchMap(term => {
          const searchText = term?.trim() ?? '';

          if (this.selectedWorkTypeCode !== 'COF' || !this.selectedUnitId || searchText.length < 2) {
            return of([]);
          }

          this.customerSearchLoading.set(true);

          return this.commonService.GetCustomerList(Number(this.selectedUnitId), searchText)
            .pipe(
              takeUntil(this.customerSearchCancel$),
              catchError(() => {
                this.toaster.error('Unable to search customers.');
                return of([]);
              }),
              finalize(() => this.customerSearchLoading.set(false)),
            );
        }),
        takeUntil(this.destroy$),
      )
      .subscribe(customers => this.customerResults.set(customers ?? []));
  }



  onCustomerSelectionChange(customers: IDropdownBind[] | null): void {
    this.selectedCustomers.set(customers ?? []);
  }

  private resetCustomerFilter(): void {
    this.customerSearchCancel$.next();
    this.customerSearch$.next('');
    this.customerResults.set([]);
    this.selectedCustomers.set([]);
    this.customerSearchLoading.set(false);
  }


  private getLocalDate(dayOffset = 0): string {
    const date = new Date();
    date.setDate(date.getDate() + dayOffset);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  applyCOFFilters(): void {
    if (this.startDate && this.endDate && this.startDate > this.endDate) {
      this.toaster.error('Start Date cannot be after End Date.');
      return;
    }

    this.appliedCOFFilters = {
      thicknessId: this.selectedThicknessId ?? 0,
      colorId: this.selectedColorId ?? 0,
      tempItemId: this.selectedTempItemId ?? 0,
      startDate: this.startDate,
      endDate: this.endDate,
      customerIds: this.selectedCustomerIds(),
    };

    this.currentPage.set(1);
    this.retry();
  }

  /** Opens the tempered order sheet for the filters on screen (ticked orders are for the cart only). */
  openCOFPreview(): void {
    if (this.cofPreviewModalRef) return;
    if (!this.selectedUnitId) {
      this.toaster.error('Select a Unit first.');
      return;
    }
    if (!this.startDate) {
      this.toaster.error('Select a Start Date to preview.');
      return;
    }
    // No End Date in the filter → preview up to today.
    const endDate = this.endDate || this.todayLocal();
    if (this.startDate > endDate) {
      this.toaster.error(
        this.endDate ? 'Start Date cannot be after End Date.' : 'Start Date cannot be after today.',
      );
      return;
    }

    const request: IOrderLineWisePreviewRequest = {
      workTypeId: this.selectedWorkTypeId,
      unitId: Number(this.selectedUnitId),
      businessId: Number(this.selectedBusinessId),
      startDate: this.startDate,
      endDate,
      thicknessId: this.selectedThicknessId ?? 0,
      colorId: this.selectedColorId ?? 0,
      categoryId: this.selectedTempItemId ?? 0,
      customerIds: this.selectedCustomerIds(),
    };

    const modalRef = this.modalService.open(COFOrderPreview, {
      fullscreen: true,
      windowClass: 'fullscreen-modal',
    });

    this.cofPreviewModalRef = modalRef;
    modalRef.componentInstance.request = request;
    modalRef.componentInstance.unitName = this.selectedUnitName;
    modalRef.componentInstance.businessName = this.selectedBusinessName;

    const clearReference = (): void => {
      if (this.cofPreviewModalRef === modalRef) {
        this.cofPreviewModalRef = null;
      }
    };
    modalRef.result.then(clearReference, clearReference);
  }

  /** Today as yyyy-MM-dd in local time (toISOString would give the UTC date). */
  private todayLocal(): string {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${month}-${day}`;
  }

  private closeCOFPreview(): void {
    this.cofPreviewModalRef?.close();
    this.cofPreviewModalRef = null;
  }

  get selectedUnitName(): string {
    return this.units?.find((unit) => unit.Id === this.selectedUnitId)?.Name ?? '';
  }

  get selectedBusinessName(): string {
    return this.businesses?.find((business) => business.Id === this.selectedBusinessId)?.Name ?? '';
  }

  clearCOFFilters(): void {
    this.selectedThicknessId = null;
    this.selectedColorId = null;
    this.selectedTempItemId = null;
    this.resetCustomerFilter();
  }

  private loadCOFFilters(): void {
    if (this.selectedWorkTypeCode !== 'COF') {
      return;
    }

    if (this.startDate && this.endDate && this.startDate > this.endDate) {
      return;
    }

    const dateKey = `${this.startDate}|${this.endDate}`;

    if (this.cofFiltersDateKey === dateKey) {
      return;
    }

    this.cofFiltersRequestCancel$.next();
    this.cofFiltersDateKey = dateKey;

    this.GetCOFThickness();
    this.GetCOFColor();
    this.GetCOFTempItem();
  }

  private resetCOFFilters(): void {
    this.clearCOFFilters();
    this.startDate = this.getLocalDate(-1);
    this.endDate = this.getLocalDate();

    this.appliedCOFFilters = {
      thicknessId: 0,
      colorId: 0,
      tempItemId: 0,
      startDate: this.selectedWorkTypeCode === 'COF' ? this.startDate : '',
      endDate: this.selectedWorkTypeCode === 'COF' ? this.endDate : '',
      customerIds: [],
    };

    this.cofFiltersDebouncing.set(false);
    this.cofFiltersDateKey = null;
    this.thicknesses.set([]);
    this.colors.set([]);
    this.tempItems.set([]);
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

  isSelected(soid: Number): boolean {
    return this.selectedDeliveryOrders().some((order) => order.SOID === soid);
  }

  isAllSelected(): boolean {
    const items = this.paginatedItems();
    if (items.length === 0) {
      return false;
    }
    return items.every((item) =>
      this.selectedDeliveryOrders().some(
        (selected) => selected.SOID === item.SOID,
      ),
    );
  }

  toggleSelection(row: Record<string, DynamicCellValue>, event: Event): void {
    const item = this.toDeliveryOrder(row);
    const checkbox = event.target as HTMLInputElement;
    const isChecked = checkbox.checked;

    const currentSelection = this.selectedDeliveryOrders();

    if (isChecked) {
      // Prevent duplicate selection
      if (currentSelection.some((order) => order.SOID === item.SOID)) {
        return;
      }

      // Check Unit
      if (!this.canAddToCart(item)) {
        checkbox.checked = false;

        this.toaster.error(
          'You can only select orders from the same Unit and Business.',
        );
        return;
      }

      this.selectedDeliveryOrders.set([...currentSelection, item]);
    } else {
      this.selectedDeliveryOrders.set(
        currentSelection.filter((order) => order.SOID !== item.SOID),
      );
    }
  }

  toggleAll(event: Event): void {
    const checkbox = event.target as HTMLInputElement;
    const currentPageItems = this.paginatedItems().map(row => this.toDeliveryOrder(row));
    const currentSelection = this.selectedDeliveryOrders();

    if (checkbox.checked) {
      const itemsToAdd = currentPageItems.filter(
        (item) =>
          !currentSelection.some((selected) => selected.SOID === item.SOID),
      );

      if (!this.canSelectAll(itemsToAdd)) {
        checkbox.checked = false;

        this.toaster.error(
          'All selected orders must have the same Unit and Business.',
        );

        return;
      }

      this.selectedDeliveryOrders.set([...currentSelection, ...itemsToAdd]);
    } else {
      const currentPageIds = new Set(currentPageItems.map((item) => item.SOID));

      this.selectedDeliveryOrders.set(
        currentSelection.filter((item) => !currentPageIds.has(item.SOID)),
      );
    }
  }

  removeSelection(soid: Number) {
    this.selectedDeliveryOrders.update((items) =>
      items.filter((item) => item.SOID !== soid),
    );
    // The first order decides Unit/Business, so the scope may have changed
    if (this.cartOpen()) {
      this.loadMergePolicies();
    }
  }

  toggleCart() {
    this.cartOpen.update((value) => !value);
    if (this.cartOpen()) {
      this.loadMergePolicies();
    }
  }

  /** Unit/Business IDs of the cart, taken from the first selected order. */
  private getCartScope(): { unitId: number; businessId: number } | null {
    const first = this.selectedDeliveryOrders()[0];
    if (!first) {
      return null;
    }
    const unitId = this.units?.find((unit) => unit.Name === first.Unit)?.Id;
    const businessId = this.businesses?.find(
      (business) => business.Name === first.Business,
    )?.Id;
    if (!unitId || !businessId) {
      return null;
    }
    return { unitId: Number(unitId), businessId: Number(businessId) };
  }

  loadMergePolicies(force = false): void {
    const scope = this.getCartScope();
    if (!scope) {
      this.resetMergePolicies();
      if (this.selectedDeliveryOrders().length > 0) {
        this.mergePoliciesError.set(
          'Could not identify the Unit/Business of the selected orders.',
        );
      }
      return;
    }

    const workTypeCode = this.selectedWorkTypeCode;
    const key = `${scope.unitId}|${scope.businessId}|${workTypeCode}`;
    if (
      !force &&
      key === this.mergePolicyScopeKey &&
      !this.mergePoliciesError()
    ) {
      return; // already loaded for this scope
    }

    this.mergePolicyRequest$.next(); // cancel any in-flight request
    this.mergePolicyScopeKey = key;
    this.mergePoliciesLoading.set(true);
    this.mergePoliciesError.set(null);

    this.deliveryOrderService
      .GetMergePolicies(scope.unitId, scope.businessId, workTypeCode)
      .pipe(
        takeUntil(this.mergePolicyRequest$),
        takeUntil(this.destroy$),
        finalize(() => this.mergePoliciesLoading.set(false)),
      )
      .subscribe({
        next: (policies) => this.mergePolicies.set(policies ?? []),
        error: () => {
          this.mergePolicies.set([]);
          this.mergePoliciesError.set('Failed to load merge policies.');
        },
      });
  }

  private resetMergePolicies(): void {
    this.mergePolicyRequest$.next();
    this.mergePolicyScopeKey = null;
    this.mergePolicies.set([]);
    this.mergePoliciesLoading.set(false);
    this.mergePoliciesError.set(null);
  }

  closeCart() {
    this.cartOpen.set(false);
  }

  get selectedWorkTypeCode(): string {
    return (
      this.workTypes.find((type) => type.Id === this.selectedWorkTypeId)
        ?.Code ?? 'DO'
    );
  }


  private toDeliveryOrder(row: Record<string, DynamicCellValue>): IDeliveryOrder {
    return {
      SOID: row['SOID'],
      Code: row['Code'],
      CreatedDate: row['CreatedDate'],
      ReqDeliveryDate: row['ReqDeliveryDate'],
      Unit: row['Unit'],
      Business: row['Business'],
      CustomerName: row['CustomerName'],
      TotalQuantity: row['TotalQuantity'],
    };
  }

  isDateColumn(sqlType: string): boolean {
    const type = sqlType.split('(')[0].toLowerCase();
    return ['date', 'datetime', 'datetime2', 'smalldatetime', 'datetimeoffset'].includes(type);
  }

  isTextColumn(sqlType: string): boolean {
    const type = sqlType.split('(')[0].toLowerCase();
    return ['char', 'varchar', 'nchar', 'nvarchar', 'text', 'ntext'].includes(type);
  }

  openView(row: Record<string, DynamicCellValue>): void {
    if (this.viewModalRef) return;

    const modalRef = this.modalService.open(DeliveryOrderView, {
      fullscreen: true,
      windowClass: 'fullscreen-modal',
    });

    this.viewModalRef = modalRef;
    modalRef.componentInstance.fullscreen = true;
    modalRef.componentInstance.soid = row['SOID'];
    modalRef.componentInstance.workTypeCode = this.selectedWorkTypeCode;
    modalRef.componentInstance.isOpen = true;

    const clearReference = (): void => {
      if (this.viewModalRef === modalRef) {
        this.viewModalRef = null;
      }
    };

    modalRef.result.then(clearReference, clearReference);
  }

  closeView(): void {
    this.viewModalRef?.close();
    this.viewModalRef = null;
  }

  /** Builds the body shared by PreviewMerge and MergeDOs. */
  private buildMergeRequest(
    mergePolicyId: number,
  ): IMergeDeliveryOrderRequest | null {
    const orders = this.selectedDeliveryOrders();
    const scope = this.getCartScope();
    if (!mergePolicyId || orders.length === 0 || !scope) {
      return null;
    }

    const first = orders[0];
    return {
      DeliveryOrderIds: orders.map((order) => order.SOID),
      MergePolicyId: mergePolicyId,
      WorkTypeCode: this.selectedWorkTypeCode,
      Remarks: null,
      DocumentCreatedBy: Number(localStorage.getItem('Enroll')),
      IsCombineDO: orders.length > 1,
      BusinessID: scope.businessId,
      UnitID: scope.unitId,
      Business: first.Business,
      Unit: first.Unit,
    };
  }

  /** Cart "Preview Merge" → open the preview with the exact merge body. */
  openMergePreview(mergePolicyId: number): void {
    const request = this.buildMergeRequest(mergePolicyId);
    if (!request) {
      this.toaster.error(
        'Could not prepare the merge. Check the selected orders and policy.',
      );
      return;
    }

    this.mergePreviewPolicyName.set(
      this.mergePolicies().find((p) => Number(p.Id) === Number(mergePolicyId))
        ?.Name ?? null,
    );
    this.mergePreviewRequest.set(request);
  }

  closeMergePreview(): void {
    if (!this.isMerging()) {
      this.mergePreviewRequest.set(null);
    }
  }

  /** Preview "Confirm Merge" → send the same body that was previewed. */
  confirmMerge(remarks: string | null): void {
    const request = this.mergePreviewRequest();
    if (!request) {
      return;
    }
    this.MergeDO({ ...request, Remarks: remarks });
  }

  private MergeDO(request: IMergeDeliveryOrderRequest) {
    if (this.isMerging()) {
      return;
    }

    this.isMerging.set(true);
    this.deliveryOrderService
      .MergeDO(request)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => this.isMerging.set(false)),
      )
      .subscribe({
        next: (response) => {
          if (response?.Status) {
            this.toaster.success(
              response.Message || 'Merged successfully.',
              'Merge Completed',
            );
            this.mergePreviewRequest.set(null);
            this.cartOpen.set(false);
            this.selectedDeliveryOrders.set([]);
            this.retry();
            this.merged.emit();
          } else {
            // Keep the preview open so the user can adjust and retry.
            this.toaster.error(
              response?.Message || 'The merge could not be completed.',
              'Merge Failed',
            );
          }
        },
        error: (error: HttpErrorResponse) => {
          this.toaster.error(
            this.getApiErrorMessage(error, 'The merge could not be completed.'),
            'Merge Failed',
          );
        },
      });
  }

  /** Reads the backend message from an error response (IApiResponse body or plain text). */
  private getApiErrorMessage(
    error: HttpErrorResponse,
    fallback: string,
  ): string {
    const body = error?.error;
    if (typeof body === 'string' && body.trim()) {
      return body;
    }
    if (body?.Message) {
      return body.Message;
    }
    if (body?.errors) {
      // ASP.NET validation problem details: { errors: { Field: [msg] } }
      const messages = Object.values(body.errors as Record<string, string[]>)
        .flat()
        .filter(Boolean);
      if (messages.length > 0) {
        return messages.join(' ');
      }
    }
    if (body?.title) {
      return body.title;
    }
    if (error?.status === 0) {
      return 'Cannot reach the server. Check your connection.';
    }
    return fallback;
  }

  /**
   * Exceptions to the "same Business" rule: within a Unit, orders from the
   * listed businesses may be merged together. Add a row for each new case.
   */
  private readonly crossBusinessMergeExceptions: {
    unitId: number;
    businessIds: number[];
  }[] = [{ unitId: 6, businessIds: [1, 2] }];

  /** Two orders can be merged if they share the Unit and the Business (or an exception allows it). */
  private canMergeTogether(a: IDeliveryOrder, b: IDeliveryOrder): boolean {
    if (a.Unit !== b.Unit) {
      return false;
    }
    if (a.Business === b.Business) {
      return true;
    }

    const unitId = this.units?.find((unit) => unit.Name === a.Unit)?.Id;
    const businessIdOf = (order: IDeliveryOrder) =>
      this.businesses?.find((business) => business.Name === order.Business)?.Id;
    const businessA = businessIdOf(a);
    const businessB = businessIdOf(b);

    if (unitId == null || businessA == null || businessB == null) {
      return false;
    }

    return this.crossBusinessMergeExceptions.some(
      (rule) =>
        rule.unitId === unitId &&
        rule.businessIds.includes(businessA) &&
        rule.businessIds.includes(businessB),
    );
  }

  private canAddToCart(item: IDeliveryOrder): boolean {
    const selected = this.selectedDeliveryOrders();

    if (selected.length === 0) {
      return true;
    }

    return this.canMergeTogether(item, selected[0]);
  }

  private canSelectAll(items: IDeliveryOrder[]): boolean {
    if (items.length === 0) {
      return true;
    }

    const selected = this.selectedDeliveryOrders();

    // If cart already has items, compare against them
    const reference = selected.length > 0 ? selected[0] : items[0];

    return items.every((item) => this.canMergeTogether(item, reference));
  }

  ngOnDestroy(): void {
    this.closeView();
    this.closeCOFPreview();
    this.workTypeChange$.next();
    this.workTypeChange$.complete();
    this.mergePolicyRequest$.complete();
    this.destroy$.next();
    this.destroy$.complete();

    this.customerSearchCancel$.next();
    this.customerSearchCancel$.complete();
    this.customerSearch$.complete();

    this.cofFiltersRequestCancel$.next();
    this.cofFiltersRequestCancel$.complete();
    this.cofDateChange$.complete();
  }
}
