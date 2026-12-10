import {
  ChangeDetectorRef,
  Component,
    computed,
  inject,
  OnDestroy,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import {
  finalize,
  map,
  NEVER,
  Observable,
  of,
  Subject,
  takeUntil,
  tap,
} from 'rxjs';
import { ToastrService } from 'ngx-toastr';

import { IBusiness } from 'src/app/core/model/Common/BusinessType/BusinessType';
import {
  ServerQueryRequest,
  ServerQueryResponse,
} from 'src/app/core/model/Common/Pagination/ServerQueryRequest';
import { IUnit } from 'src/app/core/model/Common/Unit/Unit';
import {
  IDeliveryOrder,
  IMergeDeliveryOrderRequest,
  IMergePolicy,
} from 'src/app/core/model/SalesOrder/sales-order-model';
import {
  IDynamicResponseColumn,
  IDynamicResponseSet,
} from 'src/app/core/model/Common/DynamicResponseSet/DynamicResponseSet';
import {
  SALES_ORDER_HEADER_COLUMNS,
  SALES_ORDER_LINE_COLUMNS,
} from 'src/app/core/model/SalesOrder/dynamic-column-model';
import { resolveDynamicColumns } from 'src/app/core/utils/resolve-dynamic-columns';
import { ServerSideFilteredPaginatedComponent } from 'src/app/core/server-side-filtered-paginated/server-side-filtered-paginated.component';
import { CommonService } from 'src/app/core/services/Common/CommonService';
import { DeliveryOrderService } from 'src/app/core/services/SalesOrder/sales-order-service';
import { PaginationComponent } from 'src/app/shared/pagination/pagination.component';
import { DateTimePipe } from 'src/app/shared/pipes/date-time-pipe';

import { DeliveryOrdersCart } from '../../SalesOrder/sales-order-cart/sales-orders-cart';
import { MergePreview } from '../../SalesOrder/sales-order-cart/merge-preview/merge-preview';

@Component({
  selector: 'app-bom-form-test',
  standalone: true,
  imports: [
    FormsModule,
    DateTimePipe,
    DecimalPipe,
    PaginationComponent,
    DeliveryOrdersCart,
    MergePreview,
  ],
templateUrl: './bom-form-test.html',
styleUrl: './bom-form-test.scss',
})
export class BomFormTest
  extends ServerSideFilteredPaginatedComponent<IDeliveryOrder>
  implements OnInit, OnDestroy
{
  readonly merged = output<void>();

  private destroy$ = new Subject<void>();
  private workTypeChange$ = new Subject<void>();
  private viewReload$ = new Subject<void>();
  private mergePolicyRequest$ = new Subject<void>();
  private readonly cdr = inject(ChangeDetectorRef);

  units: IUnit[];
  businesses: IBusiness[];
  workTypes: { Id: number; Code: string; Name: string }[] = [];

  selectedWorkTypeId = 0;
  selectedUnitId: Number = 0;
  selectedBusinessId: Number = 0;
  private unitsLoaded = false;

  selectedDeliveryOrders = signal<IDeliveryOrder[]>([]);
  cartOpen = signal(false);

  viewOpen = signal(false);
  OrderForView = signal<IDeliveryOrder | null>(null);
  header = signal<IDeliveryOrder | null>(null);
  headerLoading = signal(false);
  headerError = signal(false);

  headerColumns = signal<IDynamicResponseColumn[]>([]);
  readonly visibleHeaderColumns = computed(() => resolveDynamicColumns(this.headerColumns(), SALES_ORDER_HEADER_COLUMNS), );

  lineResult = signal<IDynamicResponseSet | null>(null);
  viewLinesLoading = signal(false);
  viewLinesError = signal(false);

  visibleLineColumns = computed(() =>
    resolveDynamicColumns(
      this.lineResult()?.Columns ?? [],
      SALES_ORDER_LINE_COLUMNS,
    ),
  );

  mergePolicies = signal<IMergePolicy[]>([]);
  mergePoliciesLoading = signal(false);
  mergePoliciesError = signal<string | null>(null);
  isMerging = signal(false);
  private mergePolicyScopeKey: string | null = null;

  mergePreviewRequest = signal<IMergeDeliveryOrderRequest | null>(null);
  mergePreviewPolicyName = signal<string | null>(null);

  constructor(
    private deliveryOrderService: DeliveryOrderService,
    private commonService: CommonService,
    private toaster: ToastrService,
  ) {
    super();
  }

  ngOnInit(): void {
    this.GetWorkTypes();
    this.GetUnitList();
  }

  protected override fetchData(
    request: ServerQueryRequest,
  ): Observable<ServerQueryResponse<IDeliveryOrder>> {
    if (!this.unitsLoaded) {
      return NEVER;
    }

    if (!this.selectedUnitId) {
      this.headerColumns.set([]);
      return of({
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
      )
      .pipe(
        takeUntil(this.workTypeChange$),
        tap((response) => this.headerColumns.set(response.Columns)),
        map((response) => {
          const orders = response.Data.map((row) => ({
            ...row,
            Code: String(
              row['DOCode'] ?? row['REQCode'] ?? row['COFCode'] ?? '',
            ),
          })) as unknown as IDeliveryOrder[];

          return {
            ...response,
            Data: orders,
          };
        }),
      );
  }

  headerCellValue(order: IDeliveryOrder, key: string) {
    return (order as unknown as Record<string, unknown>)[key];
  }

  headerDateValue(order: IDeliveryOrder, key: string): string | null {
    const value = this.headerCellValue(order, key);
    return typeof value === 'string' ? value : null;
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

  onWorkTypeFilterChange(): void {
    this.workTypeChange$.next();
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
        this.workTypes = data;
        this.selectedWorkTypeId = data[0].Id;
      });
  }

  GetBusinessList(): void {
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

  get selectedWorkTypeCode(): string {
    return (
      this.workTypes.find((type) => type.Id === this.selectedWorkTypeId)
        ?.Code ?? 'DO'
    );
  }

  isSelected(soid: Number): boolean {
    return this.selectedDeliveryOrders().some(
      (order) => order.SOID === soid,
    );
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

  toggleSelection(item: IDeliveryOrder, event: Event): void {
    const checkbox = event.target as HTMLInputElement;
    const currentSelection = this.selectedDeliveryOrders();

    if (checkbox.checked) {
      if (currentSelection.some((order) => order.SOID === item.SOID)) {
        return;
      }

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
    const currentPageItems = this.paginatedItems();
    const currentSelection = this.selectedDeliveryOrders();

    if (checkbox.checked) {
      const itemsToAdd = currentPageItems.filter(
        (item) =>
          !currentSelection.some(
            (selected) => selected.SOID === item.SOID,
          ),
      );

      if (!this.canSelectAll(itemsToAdd)) {
        checkbox.checked = false;
        this.toaster.error(
          'All selected orders must have the same Unit and Business.',
        );
        return;
      }

      this.selectedDeliveryOrders.set([
        ...currentSelection,
        ...itemsToAdd,
      ]);
    } else {
      const currentPageIds = new Set(
        currentPageItems.map((item) => item.SOID),
      );

      this.selectedDeliveryOrders.set(
        currentSelection.filter(
          (item) => !currentPageIds.has(item.SOID),
        ),
      );
    }
  }

  removeSelection(soid: Number): void {
    this.selectedDeliveryOrders.update((items) =>
      items.filter((item) => item.SOID !== soid),
    );

    if (this.cartOpen()) {
      this.loadMergePolicies();
    }
  }

  toggleCart(): void {
    this.cartOpen.update((value) => !value);

    if (this.cartOpen()) {
      this.loadMergePolicies();
    }
  }

  closeCart(): void {
    this.cartOpen.set(false);
  }

  private getCartScope(): {
    unitId: number;
    businessId: number;
  } | null {
    const first = this.selectedDeliveryOrders()[0];

    if (!first) {
      return null;
    }

    const unitId = this.units?.find(
      (unit) => unit.Name === first.Unit,
    )?.Id;

    const businessId = this.businesses?.find(
      (business) => business.Name === first.Business,
    )?.Id;

    if (!unitId || !businessId) {
      return null;
    }

    return {
      unitId: Number(unitId),
      businessId: Number(businessId),
    };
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
      return;
    }

    this.mergePolicyRequest$.next();
    this.mergePolicyScopeKey = key;
    this.mergePoliciesLoading.set(true);
    this.mergePoliciesError.set(null);

    this.deliveryOrderService
      .GetMergePolicies(
        scope.unitId,
        scope.businessId,
        workTypeCode,
      )
      .pipe(
        takeUntil(this.mergePolicyRequest$),
        takeUntil(this.destroy$),
        finalize(() => this.mergePoliciesLoading.set(false)),
      )
      .subscribe({
        next: (policies) => this.mergePolicies.set(policies ?? []),
        error: () => {
          this.mergePolicies.set([]);
          this.mergePoliciesError.set(
            'Failed to load merge policies.',
          );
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

  get totalQuantity(): number {
    const total = this.header()?.TotalQuantity;
    if (total != null) return total;

    return (this.lineResult()?.Rows ?? []).reduce((sum, row) => {
      const quantity = row['Quantity'] ?? row['intQty'];
      return sum + (typeof quantity === 'number' ? quantity : 0);
    }, 0);
  }

  openView(order: IDeliveryOrder): void {
    this.viewReload$.next();
    this.OrderForView.set(order);
    this.viewOpen.set(true);
    this.GetOrderHeader();
    this.GetOrderDetails();
  }

  closeView(): void {
    this.viewReload$.next();
    this.viewOpen.set(false);
    this.OrderForView.set(null);
    this.lineResult.set(null);
    this.viewLinesError.set(false);
  }

  GetOrderHeader(): void {
    const soid = this.OrderForView()?.SOID;

    if (soid == null) {
      return;
    }

    this.header.set(null);
    this.headerError.set(false);
    this.headerLoading.set(true);

    this.deliveryOrderService
      .GetDeliveryOrderHeader(soid, this.selectedWorkTypeCode)
      .pipe(
        takeUntil(this.viewReload$),
        takeUntil(this.destroy$),
      )
      .subscribe({
        next: (data) => {
          this.header.set(data ?? null);
          this.headerError.set(!data);
          this.headerLoading.set(false);
        },
        error: () => {
          this.header.set(null);
          this.headerError.set(true);
          this.headerLoading.set(false);
        },
      });
  }

  GetOrderDetails(): void {
    const soid = this.OrderForView()?.SOID;
    if (soid == null) return;

    this.lineResult.set(null);
    this.viewLinesError.set(false);
    this.viewLinesLoading.set(true);

    this.deliveryOrderService
      .GetDynamicDOLineDataTest([soid], this.selectedWorkTypeCode)
      .pipe(
        takeUntil(this.viewReload$),
        takeUntil(this.destroy$),
      )
      .subscribe({
        next: (data) => {
          this.lineResult.set(data);
          this.viewLinesLoading.set(false);
        },
        error: () => {
          this.lineResult.set(null);
          this.viewLinesError.set(true);
          this.viewLinesLoading.set(false);
        },
      });
  }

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
      DocumentCreatedBy: Number(
        localStorage.getItem('Enroll'),
      ),
      IsCombineDO: orders.length > 1,
      BusinessID: scope.businessId,
      UnitID: scope.unitId,
      Business: first.Business,
      Unit: first.Unit,
    };
  }

  openMergePreview(mergePolicyId: number): void {
    const request = this.buildMergeRequest(mergePolicyId);

    if (!request) {
      this.toaster.error(
        'Could not prepare the merge. Check the selected orders and policy.',
      );
      return;
    }

    this.mergePreviewPolicyName.set(
      this.mergePolicies().find(
        (policy) => policy.Id === mergePolicyId,
      )?.Name ?? null,
    );

    this.mergePreviewRequest.set(request);
  }

  closeMergePreview(): void {
    if (!this.isMerging()) {
      this.mergePreviewRequest.set(null);
    }
  }

  confirmMerge(remarks: string | null): void {
    const request = this.mergePreviewRequest();

    if (!request) {
      return;
    }

    this.MergeDO({ ...request, Remarks: remarks });
  }

  private MergeDO(
    request: IMergeDeliveryOrderRequest,
  ): void {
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
            this.toaster.error(
              response?.Message ||
                'The merge could not be completed.',
              'Merge Failed',
            );
          }
        },
        error: (error: HttpErrorResponse) => {
          this.toaster.error(
            this.getApiErrorMessage(
              error,
              'The merge could not be completed.',
            ),
            'Merge Failed',
          );
        },
      });
  }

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
      const messages = Object.values(
        body.errors as Record<string, string[]>,
      )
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

  private readonly crossBusinessMergeExceptions: {
    unitId: number;
    businessIds: number[];
  }[] = [{ unitId: 6, businessIds: [1, 2] }];

  private canMergeTogether(
    a: IDeliveryOrder,
    b: IDeliveryOrder,
  ): boolean {
    if (a.Unit !== b.Unit) {
      return false;
    }

    if (a.Business === b.Business) {
      return true;
    }

    const unitId = this.units?.find(
      (unit) => unit.Name === a.Unit,
    )?.Id;

    const businessIdOf = (order: IDeliveryOrder) =>
      this.businesses?.find(
        (business) => business.Name === order.Business,
      )?.Id;

    const businessA = businessIdOf(a);
    const businessB = businessIdOf(b);

    if (
      unitId == null ||
      businessA == null ||
      businessB == null
    ) {
      return false;
    }

    return this.crossBusinessMergeExceptions.some(
      (rule) =>
        rule.unitId === unitId &&
        rule.businessIds.includes(businessA) &&
        rule.businessIds.includes(businessB),
    );
  }

  private canAddToCart(
    item: IDeliveryOrder,
  ): boolean {
    const selected = this.selectedDeliveryOrders();

    if (selected.length === 0) {
      return true;
    }

    return this.canMergeTogether(item, selected[0]);
  }

  private canSelectAll(
    items: IDeliveryOrder[],
  ): boolean {
    if (items.length === 0) {
      return true;
    }

    const selected = this.selectedDeliveryOrders();
    const reference =
      selected.length > 0 ? selected[0] : items[0];

    return items.every((item) =>
      this.canMergeTogether(item, reference),
    );
  }

  ngOnDestroy(): void {
    this.viewReload$.next();
    this.viewReload$.complete();

    this.workTypeChange$.next();
    this.workTypeChange$.complete();

    this.mergePolicyRequest$.complete();

    this.destroy$.next();
    this.destroy$.complete();
  }
}