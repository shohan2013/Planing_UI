import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, TemplateRef, ViewChild, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormArray, FormControl, FormGroup, FormsModule, NgModel, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgbActiveModal, NgbModal, NgbModalRef, NgbPopoverModule, NgbTypeaheadModule, NgbTypeaheadSelectItemEvent } from '@ng-bootstrap/ng-bootstrap';
import { ToastrService } from 'ngx-toastr';
import { catchError, debounceTime, distinctUntilChanged, finalize, forkJoin, map, merge, Observable, of, startWith, Subject, Subscription, switchMap, tap } from 'rxjs';
import { MenuPermissionDirective } from 'src/app/core/directives/menu-permission.directive';
import { IBusiness } from 'src/app/core/model/Common/BusinessType/BusinessType';
import { IDropdownBind } from 'src/app/core/model/Common/dropdown-bind';
import { IItem } from 'src/app/core/model/Common/Items/Item';
import { IPriority } from 'src/app/core/model/Common/Priority/Priority';
import { IProductType } from 'src/app/core/model/Common/ProductType/ProductType';
import { IUnit } from 'src/app/core/model/Common/Unit/Unit';
import { IPlannerUoM } from 'src/app/core/model/Common/UOM/PlannerUoM';
import { DocumentStatusId } from 'src/app/core/model/document-status';
import { IRequisition } from 'src/app/core/model/Requisition/Requisition';
import { PermissionAction } from 'src/app/core/services/Authorization/authorization.service';
import { CommonService } from 'src/app/core/services/Common/CommonService';
import { RequisitionService } from 'src/app/core/services/Requisition/requisition.service';
import { PaginationComponent } from 'src/app/shared/pagination/pagination.component';
import { requisitionRemainingBadgeStyle, requisitionRemainingDisplayValue, requisitionTotalRemainingBadgeStyle, requisitionTotalRemainingDisplayValue } from 'src/app/shared/utils/requisition-quantity-badge.styles';
type FormModalState = 'initializing' | 'ready' | 'submitting' | 'failed';

type BulkRow = {
  itemId: number;
  itemName: string;
  sizeId: number | null;
  size: string | null;
  priority: number;
  uomId: number | null;
  stockQuantity: number | null;
  salesQuantity: number | null;
  count: number | null;
  countedRequisitions: Record<string, string>;
  totalRequestedQuantity: number | null;
  totalRemainingQuantity: number | null;
  producedQuantity: number | null;
  quantity: number | null;
  remarks: string;
};

@Component({
  selector: 'app-requisition-form-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, NgbTypeaheadModule, NgbPopoverModule, MenuPermissionDirective, PaginationComponent],
  templateUrl: './requisition-form-modal.component.html',
  styleUrl: './requisition-form-modal.component.scss',
})
export class RequisitionFormModalComponent implements OnInit {
  @ViewChild('bulkModal') bulkModal!: TemplateRef<unknown>;

  readonly PermissionAction = PermissionAction;
  readonly DocumentStatusId = DocumentStatusId;

    readonly requisitionRemainingBadgeStyle = requisitionRemainingBadgeStyle;
    readonly requisitionTotalRemainingBadgeStyle = requisitionTotalRemainingBadgeStyle;
    readonly requisitionRemainingDisplayValue = requisitionRemainingDisplayValue;
    readonly requisitionTotalRemainingDisplayValue = requisitionTotalRemainingDisplayValue;

  readonly state = signal<FormModalState>('initializing');
  readonly units = signal<IUnit[]>([]);
  readonly businesses = signal<IBusiness[]>([]);
  readonly plannerUoMs = signal<IPlannerUoM[]>([]);
  
  readonly plannerUoMsLoading = signal(false);
  readonly uomFailed = signal(false);
  readonly priorityLoading = signal(false);
  readonly priorityFailed = signal(false);
  private prioritySubscription?: Subscription;

  readonly productTypes = signal<IProductType[]>([]);
  readonly priorities = signal<IPriority[]>([]);
  readonly documentStatuses = signal<IDropdownBind[]>([]);
  readonly unitDataLoading = signal(false);

  readonly isItemSearching = signal(false);
  readonly itemSearchCompleted = signal(false);
  readonly itemSearchHasResults = signal(true);
  readonly itemSearchFailed = signal(false);
  readonly itemQuantitiesLoading = signal(false);
  readonly itemQuantitiesFailed = signal(false);
  readonly itemCountLoading = signal(false);
  readonly itemCountFailed = signal(false);

  readonly bulkSizes = signal<IDropdownBind[]>([]);
  readonly bulkSubCategories = signal<IDropdownBind[]>([]);
  readonly bulkGrades = signal<IDropdownBind[]>([]);
  readonly bulkFiltersLoading = signal(false);
  readonly bulkSubCategoriesLoading = signal(false);
  readonly bulkFiltersReady = signal(false);
  readonly bulkRows = signal<BulkRow[]>([]);
  readonly bulkItemsLoading = signal(false);
  readonly bulkAssessmentLoading = signal(false);
  readonly bulkAssessmentFailed = signal(false);
  readonly bulkMetricsLoading = signal(false);
  readonly bulkMetricsFailed = signal(false);
  readonly bulkViewed = signal(false);
  readonly bulkError = signal('');
  readonly bulkSearch = signal('');
  readonly bulkCurrentPage = signal(1);
  readonly bulkPageSize = signal(100);
  readonly bulkTotalItems = signal(0);

  readonly bulkFilters = new FormGroup({
    ProductTypeId: new FormControl(0, { nonNullable: true, validators: [Validators.required, Validators.min(1)] }),
    SizeId: new FormControl(0, { nonNullable: true }),
    SubCategoryId: new FormControl(0, { nonNullable: true }),
    GradeId: new FormControl(0, { nonNullable: true }),
  });

  readonly formGroup = new FormGroup({
    UnitId: new FormControl('', Validators.required),
    BusinessId: new FormControl('', Validators.required),
    ReqDate: new FormControl({ value: new Date().toISOString().split('T')[0], disabled: true }, Validators.required),
    StartDate: new FormControl('', Validators.required),
    EndDate: new FormControl('', Validators.required),
    Remarks: new FormControl('', Validators.maxLength(500)),
    Lines: new FormArray([]),
  });

  readonly lineFormGroup = new FormGroup({
    ProductTypeId: new FormControl<number | null>(null, Validators.required),
    ItemSearch: new FormControl<IItem | string>({ value: '', disabled: true }, Validators.required),
    ItemId: new FormControl('', Validators.required),
    ItemName: new FormControl(''),
    SizeID: new FormControl<number | null>(null),
    Size: new FormControl<string | null>(null),
    Priority: new FormControl(0, { nonNullable: true }),
    UOMId: new FormControl('', Validators.required),
    Quantity: new FormControl('', [Validators.required, Validators.min(1)]),
    StockQuantity: new FormControl<number | null>(null),
    SalesQuantity: new FormControl<number | null>(null),
    Count: new FormControl<number | null>(null),
    CountedRequisitions: new FormControl<Record<string, string>>({}, { nonNullable: true }),
    TotalRequestedQuantity: new FormControl<number | null>(null),
    TotalRemainingQuantity: new FormControl<number | null>(null),
    ProducedQuantity: new FormControl<number | null>(null),
    RemainingQuantity: new FormControl<number | null>(null),
    Remarks: new FormControl('', Validators.maxLength(500)),
  });

  readonly lineSearch = signal('');
  private readonly mainLineRows = signal<{ line: AbstractControl; index: number }[]>([]);

  private readonly linesByProduct = computed(() => {
    const lookup = new Map<string, AbstractControl>();
    for (const { line } of this.mainLineRows()) {
      const key = `${Number(line.get('ProductTypeId')?.value)}:${Number(line.get('ItemId')?.value)}`;
      if (!lookup.has(key)) lookup.set(key, line);
    }
    return lookup;
  });

  readonly filteredLines = computed(() => {
    const rows = this.mainLineRows();
    const search = this.lineSearch().trim().toLowerCase();
    if (!search) return rows;
    return rows.filter(({ line }) =>
      String(line.get('ItemName')?.value ?? '').toLowerCase().includes(search) ||
      String(line.get('ItemId')?.value ?? '').includes(search));
  });

  readonly totalQuantity = toSignal(
    this.lines.valueChanges.pipe(
      map(() => this.lines.controls.reduce(
        (total, line) => total + Number(line.get('Quantity')?.value ?? 0),
        0,
      )),
    ),
    { initialValue: 0 },
  );

  submitted = false;
  lineSubmitted = false;
  private readonly destroyRef = inject(DestroyRef);
  private bulkModalRef?: NgbModalRef;
  private bulkRequestId = 0;
  private filterRequestId = 0;
  private plannerUoMRequestId = 0;
  private bulkSizeSubscription?: Subscription;
  private bulkItemsSubscription?: Subscription;
  private bulkAssessmentSubscription?: Subscription;
  private bulkMetricsSubscription?: Subscription;
  private itemQuantitiesSubscription?: Subscription;
  private itemCountSubscription?: Subscription;
  private appliedBulkFilters = { ProductTypeId: 0, SizeId: 0, SubCategoryId: 0, GradeId: 0 };
  private bulkResultContext = '';
  private bulkNeedsReload = false;
  private readonly bulkDrafts = new Map<number, BulkRow>();
  private readonly bulkReload$ = new Subject<void>();
  private bulkSearchPending = false;

  constructor(
    public readonly activeModal: NgbActiveModal,
    private readonly modalService: NgbModal,
    private readonly commonService: CommonService,
    private readonly requisitionService: RequisitionService,
    private readonly toastr: ToastrService,
  ) {}

  ngOnInit(): void {
    this.bulkReload$.pipe(debounceTime(800), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.bulkSearchPending && this.bulkModalRef && this.bulkViewed()) {
        this.bulkSearchPending = false;
        this.loadBulkPage();
      }
    });
    merge(
      this.bulkFilters.controls.SubCategoryId.valueChanges,
      this.bulkFilters.controls.GradeId.valueChanges,
    ).pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.onBulkFilterChange());

    this.watchItemInput();
    this.watchProductType();
    this.watchDateRange();
    this.loadInitialData();
  }

  get isSubmitting(): boolean { return this.state() === 'submitting'; }
  get f(): { [key: string]: AbstractControl } { return this.formGroup.controls; }
  get lf(): { [key: string]: AbstractControl } { return this.lineFormGroup.controls; }
  get lines(): FormArray { return this.formGroup.get('Lines') as FormArray; }
  get selectedUnitId(): number { return Number(this.formGroup.controls.UnitId.value); }
  get selectedLineProductTypeId(): number { return Number(this.lineFormGroup.controls.ProductTypeId.value); }
  get selectedBulkProductTypeId(): number { return Number(this.bulkFilters.controls.ProductTypeId.value); }
  get hasSelectedLineProductType(): boolean { return this.isValidProductType(this.selectedLineProductTypeId); }
  get hasSelectedBulkProductType(): boolean { return this.isValidProductType(this.selectedBulkProductTypeId); }
  get isACRL(): boolean { return this.selectedUnitId === 6; }

  get dateRangeInvalid(): boolean {
    const start = this.formGroup.controls.StartDate.value;
    const end = this.formGroup.controls.EndDate.value;
    return !!start && !!end && start > end;
  }

  get canShowAddProduct(): boolean {
    return this.state() === 'ready' && !this.unitDataLoading() && this.selectedUnitId > 0 &&
      Number(this.formGroup.controls.BusinessId.value) > 0 &&
      !!this.formGroup.controls.StartDate.value && !!this.formGroup.controls.EndDate.value && !this.dateRangeInvalid;
  }

  get canAddLine(): boolean {
    const { StockQuantity, SalesQuantity } = this.lineFormGroup.controls;
    return this.canShowAddProduct && this.hasSelectedLineProductType &&
      StockQuantity.value !== null && SalesQuantity.value !== null &&
      !this.itemQuantitiesLoading() && !this.itemCountLoading() &&
      !this.itemQuantitiesFailed() && !this.itemCountFailed();
  }

  get bulkSelectedCount(): number {
    return this.selectedBulkRows.length;
  }

  get canAddBulk(): boolean {
    const selected = this.selectedBulkRows;
    return this.canShowAddProduct && this.isValidProductType(this.appliedBulkFilters.ProductTypeId) && this.bulkViewed() &&
      !this.bulkItemsLoading() && !this.bulkError() && selected.length > 0 &&
      selected.every(row => row.stockQuantity !== null && row.salesQuantity !== null) &&
      this.bulkResultContext === this.currentBulkContext();
  }

  private get selectedBulkRows(): BulkRow[] {
    return Array.from(this.bulkDrafts.values()).filter(row =>
      row.quantity !== null && Number.isFinite(row.quantity) && row.quantity > 0);
  }

  priorityName(id: number | null): string {
    return this.priorities().find(p => p.Id === (id ?? 0))?.PriorityName ?? 'N/A';
  }

  private isValidProductType(productTypeId: number): boolean {
    return (productTypeId === 1 || productTypeId === 2) &&
      this.productTypes().some(type => Number(type.Id) === productTypeId);
  }

  private findAddedLine(itemId: number, productTypeId: number): AbstractControl | undefined {
    return this.linesByProduct().get(`${productTypeId}:${itemId}`);
  }

  getAddedBulkLine(itemId: number): AbstractControl | undefined {
    return this.findAddedLine(itemId, this.appliedBulkFilters.ProductTypeId);
  }

  isAlreadyAdded(itemId: number, productTypeId: number): boolean {
    return !!this.findAddedLine(itemId, productTypeId);
  }

  private invalidateBulkResults(): void {
    this.bulkSearchPending = false;
    ++this.bulkRequestId;
    this.cancelBulkDetails();
    this.bulkItemsSubscription?.unsubscribe();
    this.bulkItemsSubscription = undefined;
    this.bulkDrafts.clear();
    this.bulkRows.set([]);
    this.bulkViewed.set(false);
    this.bulkItemsLoading.set(false);
    this.bulkTotalItems.set(0);
    this.bulkSearch.set('');
    this.bulkCurrentPage.set(1);
    this.bulkError.set('');
    this.bulkResultContext = '';
    this.bulkNeedsReload = false;
    this.bulkFilters.reset({
      ProductTypeId: 0,
      SizeId: 0,
      SubCategoryId: 0,
      GradeId: 0,
    }, { emitEvent: false });
    this.bulkSubCategories.set([]);
  }

  private currentBulkContext(): string {
    return [
      this.selectedUnitId, this.formGroup.controls.BusinessId.value,
      this.formGroup.controls.StartDate.value, this.formGroup.controls.EndDate.value,
      this.appliedBulkFilters.ProductTypeId, this.appliedBulkFilters.SizeId,
      this.appliedBulkFilters.SubCategoryId, this.appliedBulkFilters.GradeId,
    ].join('|');
  }

  private syncHeaderLock(): void {
    this.mainLineRows.set(this.lines.controls.map((line, index) => ({ line, index })));
    const locked = this.lines.length > 0;
    for (const key of ['UnitId', 'BusinessId', 'StartDate', 'EndDate']) {
      const control = this.formGroup.get(key);
      if (locked) control?.disable({ emitEvent: false });
      else control?.enable({ emitEvent: false });
    }
  }

  close(): void {
    if (!this.isSubmitting) this.activeModal.close({ changed: false });
  }

  dismiss(): void {
    if (!this.isSubmitting) this.activeModal.dismiss('dismissed');
  }

  submit(): void {
    if (!this.isSubmitting) this.create();
  }

  onUnitChange(): void {
    this.invalidateBulkResults();
    this.clearPlannerUoMs();
    const unitId = this.selectedUnitId;
    this.formGroup.controls.BusinessId.reset('');
    this.businesses.set([]);
    this.lines.clear();
    this.syncHeaderLock();
    this.resetLineInput();
    if (unitId <= 0) {
      this.unitDataLoading.set(false);
      return;
    }
    this.loadUnitDependentData(unitId);
  }

  onBusinessChange(): void {
    this.invalidateBulkResults();
    this.clearPlannerUoMs();
    this.lines.clear();
    this.syncHeaderLock();
    this.resetLineInput();
    const businessId = Number(this.formGroup.controls.BusinessId.value);
    if (this.selectedUnitId > 0 && businessId > 0) this.loadPlannerUoMs(this.selectedUnitId, businessId);
  }

  addLine(): void {
    this.lineSubmitted = true;
    this.lineFormGroup.markAllAsTouched();
    if (!this.canAddLine || this.lineFormGroup.invalid) return;

    const value = this.lineFormGroup.getRawValue();
    const productTypeId = Number(value.ProductTypeId);
    const itemId = Number(value.ItemId);
    if (!Number.isSafeInteger(itemId) || itemId <= 0 || itemId > 2147483647) {
      this.toastr.warning('Please search and select a valid Item.');
      return;
    }
    if (this.isAlreadyAdded(itemId, productTypeId)) {
      this.toastr.warning('Item already exists for this Product Type.');
      return;
    }
    const selectedUoM = this.plannerUoMs().find(uom => uom.UoMId === Number(value.UOMId));
    if (!selectedUoM) {
      this.toastr.warning('Please select a valid UoM.');
      return;
    }

    this.lines.push(new FormGroup({
      ID: new FormControl(0),
      ReqID: new FormControl(0),
      ProductTypeId: new FormControl(productTypeId),
      ItemId: new FormControl(itemId),
      ItemName: new FormControl(value.ItemName ?? ''),
      SizeID: new FormControl<number | null>(value.SizeID),
      Size: new FormControl<string | null>(value.Size),
      Priority: new FormControl(value.Priority, { nonNullable: true }),
      UOMId: new FormControl(selectedUoM.UoMId),
      UOMName: new FormControl(selectedUoM.UoMName ?? ''),
      Quantity: new FormControl(Number(value.Quantity), [Validators.required, Validators.min(0.0001)]),
      RemainingQuantity: new FormControl<number | null>(value.RemainingQuantity),
      ProducedQuantity: new FormControl<number | null>(value.ProducedQuantity),
      TotalRequestedQuantity: new FormControl<number | null>(value.TotalRequestedQuantity),
      TotalRemainingQuantity: new FormControl<number | null>(value.TotalRemainingQuantity),
      StockQuantity: new FormControl(value.StockQuantity),
      SalesQuantity: new FormControl(value.SalesQuantity),
      Count: new FormControl<number | null>(value.Count),
      CountedRequisitions: new FormControl<Record<string, string>>(value.CountedRequisitions, { nonNullable: true }),
      Remarks: new FormControl(value.Remarks ?? ''),
      DocStatusId: new FormControl(DocumentStatusId.Pending),
      IsActive: new FormControl(true),
    }));
    this.syncHeaderLock();
    this.resetLineInput(productTypeId);
  }

  removeLine(index: number): void {
    this.lines.removeAt(index);
    this.syncHeaderLock();
  }

  onItemSelect(event: NgbTypeaheadSelectItemEvent): void {
    event.preventDefault();
    if (!this.canShowAddProduct || !this.hasSelectedLineProductType) {
      this.toastr.warning('Select Product Type and valid header information first.');
      return;
    }

    const item = event.item as IItem;
    const itemId = Number(item.Id);
    if (!Number.isSafeInteger(itemId) || itemId <= 0 || itemId > 2147483647) {
      this.toastr.warning('Please select a valid Item.');
      return;
    }

    this.lineFormGroup.patchValue({
      ItemSearch: item,
      ItemId: String(itemId),
      ItemName: item.Name,
      SizeID: item.SizeId ?? null,
      Size: item.Size ?? null
    }, { emitEvent: false });

    this.loadItemQuantities(itemId);
    this.loadItemCount();
    this.resetItemSearchState();

    if (this.isAlreadyAdded(itemId, this.selectedLineProductTypeId)) {
      this.toastr.warning('Item already exists for this Product Type.');
    }
  }

  searchItems = (text$: Observable<string>): Observable<IItem[]> =>
    text$.pipe(
      debounceTime(800),
      distinctUntilChanged(),
      switchMap(searchText => {
        const text = searchText.trim();
        this.itemSearchCompleted.set(false);
        this.itemSearchHasResults.set(true);
        this.itemSearchFailed.set(false);
        if (!this.hasSelectedLineProductType || !this.canShowAddProduct || text.length < 2) {
          this.isItemSearching.set(false);
          return of([]);
        }

        this.isItemSearching.set(true);
        return this.requisitionService.GetItemList(
          this.selectedUnitId, text, Number(this.formGroup.controls.BusinessId.value),
        ).pipe(
          tap(items => {
            this.itemSearchCompleted.set(true);
            this.itemSearchHasResults.set(items.length > 0);
            this.itemSearchFailed.set(false);
          }),
          catchError(() => {
            this.itemSearchCompleted.set(true);
            this.itemSearchHasResults.set(false);
            this.itemSearchFailed.set(true);
            this.toastr.error('Unable to search requisition items.');
            return of([]);
          }),
          finalize(() => this.isItemSearching.set(false)),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    );

  itemFormatter = (item: IItem | string): string =>
    typeof item === 'string' ? item : (item?.Name ?? '');

  scrollActiveItem(): void {
    setTimeout(() => {
      const dropdown = document.querySelector('.requisition-item-dropdown') as HTMLElement | null;
      const activeItem = dropdown?.querySelector('.dropdown-item.active') as HTMLElement | null;
      if (!dropdown || !activeItem) return;
      const top = activeItem.offsetTop;
      const bottom = top + activeItem.offsetHeight;
      if (top < dropdown.scrollTop) dropdown.scrollTop = top;
      else if (bottom > dropdown.scrollTop + dropdown.clientHeight) dropdown.scrollTop = bottom - dropdown.clientHeight;
    });
  }

  getProductTypeName(productTypeId: number): string {
    return this.productTypes().find(type => Number(type.Id) === Number(productTypeId))?.Name ?? '-';
  }

  getDocStatusName(docStatusId: number): string {
    return this.documentStatuses().find(status => Number(status.Id) === Number(docStatusId))?.Name ?? '-';
  }

  openBulkModal(): void {
    if (!this.canShowAddProduct || !this.isACRL || !this.bulkModal || this.bulkModalRef) return;

    const modalRef = this.modalService.open(this.bulkModal, {
      fullscreen: true, scrollable: true, backdrop: 'static', keyboard: false,
      windowClass: 'requisition-bulk-modal',
    });
    this.bulkModalRef = modalRef;
    modalRef.hidden.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.bulkModalRef === modalRef) this.cleanupBulkModal();
    });

    const reloadPage = this.bulkNeedsReload;
    this.bulkNeedsReload = false;

    const unitId = this.selectedUnitId;
    const businessId = Number(this.formGroup.controls.BusinessId.value);
    const requestId = ++this.filterRequestId;
    let firstSizeEmission = true;

    this.bulkSizeSubscription = this.bulkFilters.controls.SizeId.valueChanges.pipe(
      startWith(this.bulkFilters.controls.SizeId.value),
      distinctUntilChanged(),
      tap(sizeId => {
        this.bulkSubCategoriesLoading.set(sizeId > 0);
        if (!firstSizeEmission) {
          this.bulkFilters.controls.SubCategoryId.setValue(0, { emitEvent: false });
          this.bulkSubCategories.set([]);
          this.onBulkFilterChange();
        }
        firstSizeEmission = false;
      }),
      switchMap(sizeId => {
        if (sizeId <= 0) return of([]);
        return this.requisitionService.GetACRLtilesSubCategory(unitId, businessId, sizeId).pipe(
          catchError((error: HttpErrorResponse) => {
            this.toastr.error(this.getErrorMessage(error, 'Unable to load ACRL Subcategories.'));
            return of([]);
          }),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(subCategories => {
      this.bulkSubCategories.set(subCategories);
      this.bulkSubCategoriesLoading.set(false);
    });

    this.bulkFiltersLoading.set(true);
    this.bulkFiltersReady.set(false);
    forkJoin({
      sizes: this.requisitionService.GetACRLtilesSize(unitId, businessId),
      grades: this.requisitionService.GetItemDimentionGrade(unitId, businessId),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ sizes, grades }) => {
        if (requestId !== this.filterRequestId || !this.bulkModalRef ||
            unitId !== this.selectedUnitId || businessId !== Number(this.formGroup.controls.BusinessId.value)) return;
        this.bulkSizes.set(sizes);
        this.bulkGrades.set(grades);
        this.bulkFiltersLoading.set(false);
        this.bulkFiltersReady.set(true);
      },
      error: (error: HttpErrorResponse) => {
        if (requestId !== this.filterRequestId || !this.bulkModalRef) return;
        this.bulkFiltersLoading.set(false);
        this.toastr.error(this.getErrorMessage(error, 'Unable to load ACRL Size or Grade.'));
      },
    });

    if (!this.bulkViewed()) this.onBulkFilterChange();
    else if (reloadPage) this.queueBulkPage();
  }

  private cleanupBulkModal(): void {
    if (this.bulkSearchPending || this.bulkItemsLoading() ||
        this.bulkAssessmentLoading() || this.bulkMetricsLoading()) {
      this.bulkNeedsReload = true;
    }

    this.bulkSearchPending = false;
    ++this.bulkRequestId;
    ++this.filterRequestId;
    this.bulkItemsSubscription?.unsubscribe();
    this.bulkItemsSubscription = undefined;
    this.bulkItemsLoading.set(false);
    this.cancelBulkDetails();
    this.bulkSizeSubscription?.unsubscribe();
    this.bulkSizeSubscription = undefined;
    this.bulkSubCategoriesLoading.set(false);
    this.bulkFiltersLoading.set(false);
    this.bulkModalRef = undefined;
  }

  closeBulkModal(): void {
    const modalRef = this.bulkModalRef;
    this.cleanupBulkModal();
    modalRef?.close();
  }

  onBulkTypeChange(productTypeId: number, productTypeModel: NgModel): void {
    const control = this.bulkFilters.controls.ProductTypeId;
    const nextType = Number(productTypeId);
    if (nextType === control.value) return;

    if (this.bulkSelectedCount > 0 &&
        !window.confirm('Your saved draft will be lost upon changing Product Type. Continue?')) {
      productTypeModel.control.setValue(control.value, { emitViewToModelChange: false });
      return;
    }

    control.setValue(nextType);
    this.bulkDrafts.clear();
    this.bulkRows.set([]);
    this.bulkTotalItems.set(0);
    if (this.hasSelectedBulkProductType) {
      this.onBulkFilterChange();
    } else {
      ++this.bulkRequestId;
      this.bulkSearchPending = false;
      this.bulkItemsSubscription?.unsubscribe();
      this.bulkItemsLoading.set(false);
      this.cancelBulkDetails();
      this.bulkViewed.set(false);
      this.bulkError.set('');
      this.bulkResultContext = '';
    }
  }

  private onBulkFilterChange(): void {
    if (!this.bulkModalRef || !this.canShowAddProduct || !this.hasSelectedBulkProductType) return;
    this.appliedBulkFilters = this.bulkFilters.getRawValue();
    this.bulkResultContext = this.currentBulkContext();
    this.bulkCurrentPage.set(1);
    this.bulkViewed.set(true);
    this.queueBulkPage();
  }

  retryBulkLoad(): void {
    this.queueBulkPage();
  }

  private queueBulkPage(): void {
    if (!this.bulkModalRef || !this.bulkViewed() || !this.hasSelectedBulkProductType) return;
    ++this.bulkRequestId;
    this.bulkItemsSubscription?.unsubscribe();
    this.cancelBulkDetails();
    this.bulkSearchPending = true;
    this.bulkItemsLoading.set(true);
    this.bulkError.set('');
    this.bulkReload$.next();
  }

  private loadBulkPage(): void {
    if (!this.canShowAddProduct || !this.isValidProductType(this.appliedBulkFilters.ProductTypeId) ||
        this.bulkResultContext !== this.currentBulkContext()) {
      this.bulkItemsLoading.set(false);
      this.bulkError.set('The requisition context changed. Reopen bulk items to continue.');
      return;
    }

    const requestId = ++this.bulkRequestId;
    this.bulkItemsSubscription?.unsubscribe();
    this.cancelBulkDetails();
    this.bulkItemsLoading.set(true);
    this.bulkError.set('');
    const search = this.bulkSearch().trim();

    this.bulkItemsSubscription = this.requisitionService.GetBulkItems({
      UnitID: this.selectedUnitId,
      BusinessID: Number(this.formGroup.controls.BusinessId.value),
      ProductTypeId: this.appliedBulkFilters.ProductTypeId,
      ExcludeReqId: 0,
      FromDate: this.formGroup.controls.StartDate.value!,
      ToDate: this.formGroup.controls.EndDate.value!,
      SizeID: this.appliedBulkFilters.SizeId,
      SubCategoryID: this.appliedBulkFilters.SubCategoryId,
      GradeID: this.appliedBulkFilters.GradeId,
    }, {
      page: this.bulkCurrentPage(),
      pageSize: this.bulkPageSize(),
      globalSearch: search.length >= 2 ? search : '',
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        if (requestId !== this.bulkRequestId) return;

        this.bulkRows.set(response.Data.map(item => {
          const itemId = Number(item.ItemID);
          const draft = this.bulkDrafts.get(itemId);
          const row: BulkRow = {
            itemId,
            itemName: item.ItemName,
            sizeId: item.SizeId ?? null,
            size: item.Size ?? null,
            priority: draft?.priority ?? 0,
            uomId: draft?.uomId ?? (this.plannerUoMs().length === 1 ? this.plannerUoMs()[0].UoMId : null),
            stockQuantity: draft?.stockQuantity ?? null,
            salesQuantity: draft?.salesQuantity ?? null,
            count: draft?.count ?? null,
            countedRequisitions: draft?.countedRequisitions ?? {},
            totalRequestedQuantity: draft?.totalRequestedQuantity ?? null,
            totalRemainingQuantity: draft?.totalRemainingQuantity ?? null,
            producedQuantity: draft?.producedQuantity ?? null,
            quantity: draft?.quantity ?? null,
            remarks: draft?.remarks ?? '',
          };
          if (draft) this.bulkDrafts.set(itemId, row);
          return row;
        }));

        this.bulkTotalItems.set(response.Total);
        this.bulkItemsLoading.set(false);
        this.loadBulkAssessment();
        this.loadBulkMetrics();
      },
      error: (error: HttpErrorResponse) => {
        if (requestId !== this.bulkRequestId) return;
        this.bulkItemsLoading.set(false);
        this.bulkError.set(this.getErrorMessage(error, 'Unable to load bulk items.'));
      },
    });
  }

  private cancelBulkDetails(): void {
    this.bulkAssessmentSubscription?.unsubscribe();
    this.bulkMetricsSubscription?.unsubscribe();
    this.bulkAssessmentSubscription = undefined;
    this.bulkMetricsSubscription = undefined;
    this.bulkAssessmentLoading.set(false);
    this.bulkMetricsLoading.set(false);
    this.bulkAssessmentFailed.set(false);
    this.bulkMetricsFailed.set(false);
  }

  private patchBulkDetails(getDetails: (itemId: number) => Partial<BulkRow> | undefined): void {
    this.bulkRows.update(rows => rows.map(row => {
      const details = getDetails(row.itemId);
      if (!details) return row;
      const updated = { ...row, ...details };
      if (this.bulkDrafts.has(row.itemId)) this.bulkDrafts.set(row.itemId, updated);
      return updated;
    }));
  }

  loadBulkAssessment(): void {
    this.bulkAssessmentSubscription?.unsubscribe();
    this.bulkAssessmentFailed.set(false);

    const itemIds = this.bulkRows().map(row => row.itemId);
    const { BusinessId, StartDate, EndDate } = this.formGroup.controls;
    const fromDate = StartDate.value;
    const toDate = EndDate.value;
    if (!this.bulkModalRef || this.bulkItemsLoading() || this.bulkError() ||
        this.bulkResultContext !== this.currentBulkContext() || !itemIds.length || !fromDate || !toDate) return;

    const requestId = this.bulkRequestId;
    this.bulkAssessmentLoading.set(true);
    this.bulkAssessmentSubscription = this.requisitionService.GetSalesStockAssessment(
      itemIds, this.selectedUnitId, Number(BusinessId.value), fromDate, toDate,
    ).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (requestId === this.bulkRequestId) this.bulkAssessmentLoading.set(false);
      }),
    ).subscribe({
      next: items => {
        if (requestId !== this.bulkRequestId) return;
        const byId = new Map(items.map(item => [item.ItemId, item]));

        this.patchBulkDetails(itemId => {
          const item = byId.get(itemId);
          return item ? {
            stockQuantity: item.StockQuantity,
            salesQuantity: item.SalesQuantity,
          } : undefined;
        });

        if (itemIds.some(itemId => !byId.has(itemId))) {
          this.bulkAssessmentFailed.set(true);
          this.toastr.error('Sales and stock were not returned for some bulk items.');
        }
      },
      error: () => {
        if (requestId !== this.bulkRequestId) return;
        this.bulkAssessmentFailed.set(true);
        this.toastr.error('Unable to load sales and stock for bulk items.');
      },
    });
  }

  loadBulkMetrics(): void {
    this.bulkMetricsSubscription?.unsubscribe();
    this.bulkMetricsFailed.set(false);

    const itemIds = this.bulkRows().map(row => row.itemId);
    const { BusinessId, StartDate, EndDate } = this.formGroup.controls;
    const fromDate = StartDate.value;
    const toDate = EndDate.value;
    if (!this.bulkModalRef || this.bulkItemsLoading() || this.bulkError() ||
        this.bulkResultContext !== this.currentBulkContext() || !itemIds.length || !fromDate || !toDate) return;

    const requestId = this.bulkRequestId;
    this.bulkMetricsLoading.set(true);
    this.bulkMetricsSubscription = this.requisitionService.GetItemMetrics(
      itemIds, this.selectedUnitId, Number(BusinessId.value), fromDate, toDate,
    ).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (requestId === this.bulkRequestId) this.bulkMetricsLoading.set(false);
      }),
    ).subscribe({
      next: items => {
        if (requestId !== this.bulkRequestId) return;
        const byId = new Map(items.map(item => [item.ItemId, item]));

        this.patchBulkDetails(itemId => {
          const item = byId.get(itemId);
          return item ? {
            count: item.Count,
            countedRequisitions: item.CountedRequisitions,
            totalRequestedQuantity: item.TotalRequestedQuantity,
            totalRemainingQuantity: item.TotalRemainingQuantity,
            producedQuantity: item.ProducedQuantity,
          } : undefined;
        });

        if (itemIds.some(itemId => !byId.has(itemId))) {
          this.bulkMetricsFailed.set(true);
          this.toastr.error('Requisition metrics were not returned for some bulk items.');
        }
      },
      error: () => {
        if (requestId !== this.bulkRequestId) return;
        this.bulkMetricsFailed.set(true);
        this.toastr.error('Unable to load requisition metrics for bulk items.');
      },
    });
  }

  setBulkSearch(value: string): void {
    const previous = this.bulkSearch().trim();
    const next = value.trim();
    this.bulkSearch.set(value);
    if ((previous.length >= 2 ? previous : '') === (next.length >= 2 ? next : '')) return;
    this.bulkCurrentPage.set(1);
    this.queueBulkPage();
  }

  onBulkPageChange(page: number): void {
    this.bulkCurrentPage.set(Number(page));
    this.queueBulkPage();
  }

  onBulkPageSizeChange(pageSize: number): void {
    this.bulkPageSize.set(Number(pageSize));
    this.bulkCurrentPage.set(1);
    this.queueBulkPage();
  }

  setBulkQuantity(row: BulkRow, raw: string, input: HTMLInputElement): void {
    const cleaned = raw.replace(/[^\d.]/g, '');
    const dot = cleaned.indexOf('.');
    const validText = dot === -1 ? cleaned : cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, '');
    input.value = validText;
    const quantity = validText === '' || validText === '.' ? null : Number(validText);
    if (quantity !== null && quantity > 0 && this.isAlreadyAdded(row.itemId, this.appliedBulkFilters.ProductTypeId)) {
      input.value = row.quantity == null ? '' : String(row.quantity);
      this.toastr.warning(`${row.itemName} is already added for this Product Type.`);
      return;
    }
    this.updateBulkDraft({ ...row, quantity });
  }

  setBulkPriority(row: BulkRow, priority: number | null): void {
    this.updateBulkDraft({ ...row, priority: priority ?? 0 });
  }

  setBulkRemarks(row: BulkRow, remarks: string): void {
    this.updateBulkDraft({ ...row, remarks });
  }

  setBulkUoM(row: BulkRow, value: string): void {
    const uomId = Number(value);
    this.updateBulkDraft({
      ...row,
      uomId: this.plannerUoMs().some(uom => uom.UoMId === uomId) ? uomId : null,
    });
  }

  private updateBulkDraft(row: BulkRow): void {
    this.bulkDrafts.set(row.itemId, row);
    this.bulkRows.update(rows => rows.map(current => current.itemId === row.itemId ? row : current));
  }

  addBulkLines(): void {
    if (!this.canShowAddProduct || this.bulkItemsLoading() || this.bulkError()) return;

    const productTypeId = this.appliedBulkFilters.ProductTypeId;
    if (!this.isValidProductType(productTypeId)) {
      this.toastr.warning('Please select Product Type.');
      return;
    }
    if (!this.bulkViewed() || this.bulkResultContext !== this.currentBulkContext()) {
      this.toastr.warning('The requisition context changed. Reopen bulk items before adding.');
      return;
    }

    const selected = this.selectedBulkRows;
    if (!selected.length) {
      this.toastr.warning('Enter a quantity greater than zero for at least one item.');
      return;
    }
    if (selected.some(row => row.stockQuantity === null || row.salesQuantity === null)) {
      this.toastr.warning('Load sales and stock for every selected item before adding.');
      return;
    }
    if (selected.some(row => row.quantity !== null && row.quantity < 0.0001)) {
      this.toastr.warning('Quantity must be at least 0.0001 for every selected item.');
      return;
    }
    if (selected.some(row => row.uomId === null || !this.plannerUoMs().some(uom => uom.UoMId === row.uomId))) {
      this.toastr.warning('Please select UoM for every selected item.');
      return;
    }
    if (selected.some(row => this.isAlreadyAdded(row.itemId, productTypeId))) {
      this.toastr.warning('Some selected items are already added for this Product Type.');
      return;
    }
    if (selected.some(row => !Number.isSafeInteger(row.itemId) || row.itemId <= 0 || row.itemId > 2147483647)) {
      this.toastr.error('An item ID is outside the supported range.');
      return;
    }

    selected.forEach(row => {
      const selectedUoM = this.plannerUoMs().find(uom => uom.UoMId === row.uomId)!;
      this.lines.push(new FormGroup({
        ID: new FormControl(0),
        ReqID: new FormControl(0),
        ProductTypeId: new FormControl(productTypeId),
        ItemId: new FormControl(row.itemId),
        ItemName: new FormControl(row.itemName),
        SizeID: new FormControl<number | null>(row.sizeId),
        Size: new FormControl<string | null>(row.size),
        Priority: new FormControl(row.priority, { nonNullable: true }),
        UOMId: new FormControl(selectedUoM.UoMId),
        UOMName: new FormControl(selectedUoM.UoMName ?? ''),
        Quantity: new FormControl(row.quantity, [Validators.required, Validators.min(0.0001)]),
        RemainingQuantity: new FormControl<number | null>(null),
        ProducedQuantity: new FormControl<number | null>(row.producedQuantity),
        TotalRequestedQuantity: new FormControl<number | null>(row.totalRequestedQuantity),
        TotalRemainingQuantity: new FormControl<number | null>(row.totalRemainingQuantity),
        StockQuantity: new FormControl(row.stockQuantity),
        SalesQuantity: new FormControl(row.salesQuantity),
        Count: new FormControl(row.count),
        CountedRequisitions: new FormControl<Record<string, string>>(row.countedRequisitions, { nonNullable: true }),
        Remarks: new FormControl(row.remarks.trim()),
        DocStatusId: new FormControl(DocumentStatusId.Pending),
        IsActive: new FormControl(true),
      }));
    });

    this.syncHeaderLock();
    this.bulkDrafts.clear();
    this.bulkRows.set([]);
    this.bulkTotalItems.set(0);
    this.bulkNeedsReload = true;
    this.closeBulkModal();
  }

  private loadInitialData(): void {
    this.state.set('initializing');
    forkJoin({
      units: this.commonService.GetUnitList(),
      productTypes: this.commonService.GetProductTypeList(),
      priorities: this.commonService.GetPriorityList(),
      documentStatuses: this.commonService.GetDocumentStatusList(),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ units, productTypes, priorities, documentStatuses }) => {
        this.units.set(units);
        this.productTypes.set(productTypes);
        this.priorities.set(priorities);
        this.documentStatuses.set(documentStatuses);
        this.syncItemSearchEnabled();
        this.state.set('ready');
      },
      error: (error: HttpErrorResponse) => {
        this.failInitialization(this.getErrorMessage(error, 'Unable to initialize the requisition form.'));
      },
    });
  }

  private clearPlannerUoMs(): void {
    ++this.plannerUoMRequestId;
    this.lineFormGroup.controls.UOMId.setValue('');
    this.plannerUoMs.set([]);
    this.plannerUoMsLoading.set(false);
  }

  private loadPlannerUoMs(unitId: number, businessId: number): void {
    const requestId = ++this.plannerUoMRequestId;
    this.plannerUoMs.set([]);
    this.plannerUoMsLoading.set(true);
    this.commonService.GetPlannerUoM(unitId, businessId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: plannerUoMs => {
        if (requestId !== this.plannerUoMRequestId || unitId !== this.selectedUnitId ||
            businessId !== Number(this.formGroup.controls.BusinessId.value)) return;
        this.plannerUoMs.set(plannerUoMs);
        this.lineFormGroup.controls.UOMId.setValue(plannerUoMs.length === 1 ? String(plannerUoMs[0].UoMId) : '');
        this.plannerUoMsLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (requestId !== this.plannerUoMRequestId) return;
        this.plannerUoMsLoading.set(false);
        this.toastr.error(this.getErrorMessage(error, 'Unable to load UoM options.'));
      },
    });
  }

  private loadUnitDependentData(unitId: number): void {
    this.unitDataLoading.set(true);
    this.commonService.GetBusinessList(unitId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: businesses => {
        if (this.selectedUnitId !== unitId) return;
        this.businesses.set(businesses);
        this.unitDataLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (this.selectedUnitId !== unitId) return;
        this.businesses.set([]);
        this.unitDataLoading.set(false);
        this.toastr.error(this.getErrorMessage(error, 'Unable to load Unit-related information.'));
      },
    });
  }

  private watchItemInput(): void {
    this.lineFormGroup.controls.ItemSearch.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(value => {
        if (value !== null && typeof value !== 'string') return;
        this.cancelItemQuantities();
        this.clearItemCount();
        this.lineFormGroup.patchValue({
          ItemId: '', ItemName: '', SizeID: null, Size: null,
          StockQuantity: null, SalesQuantity: null,
        }, { emitEvent: false });
      });
  }

  private watchProductType(): void {
    this.lineFormGroup.controls.ProductTypeId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.syncItemSearchEnabled();
        this.loadItemCount();
      });
  }

  private syncItemSearchEnabled(): void {
    const control = this.lineFormGroup.controls.ItemSearch;
    if (this.hasSelectedLineProductType) control.enable({ emitEvent: false });
    else control.disable({ emitEvent: false });
  }

  private watchDateRange(): void {
    for (const key of ['StartDate', 'EndDate']) {
      this.formGroup.get(key)?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
        if (this.lines.length > 0) return;
        this.invalidateBulkResults();
        this.resetLineInput(this.selectedLineProductTypeId || null);
      });
    }
  }

  private clearItemCount(): void {
    this.itemCountSubscription?.unsubscribe();
    this.itemCountSubscription = undefined;
    this.itemCountLoading.set(false);
    this.itemCountFailed.set(false);
    this.lineFormGroup.patchValue({
      Count: null,
      CountedRequisitions: {},
      TotalRequestedQuantity: null,
      TotalRemainingQuantity: null,
      RemainingQuantity: null,
      ProducedQuantity: null,
    }, { emitEvent: false });
  }

  private loadItemCount(): void {
    this.clearItemCount();
    const itemId = Number(this.lineFormGroup.controls.ItemId.value);
    const { BusinessId, StartDate, EndDate } = this.formGroup.controls;
    const fromDate = StartDate.value;
    const toDate = EndDate.value;
    if (!this.canShowAddProduct || !this.hasSelectedLineProductType || itemId <= 0 || !fromDate || !toDate) return;

    this.itemCountLoading.set(true);
    this.itemCountSubscription = this.requisitionService.GetItemMetrics(
      [itemId], this.selectedUnitId, Number(BusinessId.value), fromDate, toDate,
    ).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.itemCountLoading.set(false)),
    ).subscribe({
      next: rows => {
        const metrics = rows.find(row => row.ItemId === itemId);
        if (!metrics) {
          this.itemCountFailed.set(true);
          this.toastr.error('No requisition metrics returned for this item.');
          return;
        }
        this.lineFormGroup.patchValue({
          Count: metrics.Count,
          CountedRequisitions: metrics.CountedRequisitions,
          TotalRequestedQuantity: metrics.TotalRequestedQuantity,
          TotalRemainingQuantity: metrics.TotalRemainingQuantity,
          RemainingQuantity: metrics.RemainingQuantity,
          ProducedQuantity: metrics.ProducedQuantity,
        }, { emitEvent: false });
      },
      error: () => {
        this.itemCountFailed.set(true);
        this.toastr.error('Unable to load requisition metrics.');
      },
    });
  }

  private cancelItemQuantities(): void {
    this.itemQuantitiesSubscription?.unsubscribe();
    this.itemQuantitiesSubscription = undefined;
    this.itemQuantitiesLoading.set(false);
    this.itemQuantitiesFailed.set(false);
  }

  private loadItemQuantities(itemId: number): void {
    this.cancelItemQuantities();
    this.lineFormGroup.patchValue({ StockQuantity: null, SalesQuantity: null }, { emitEvent: false });

    const { BusinessId, StartDate, EndDate } = this.formGroup.controls;
    const fromDate = StartDate.value;
    const toDate = EndDate.value;
    if (!this.canShowAddProduct || itemId <= 0 || !fromDate || !toDate) return;

    this.itemQuantitiesLoading.set(true);
    this.itemQuantitiesSubscription = this.requisitionService.GetSalesStockAssessment(
      [itemId], this.selectedUnitId, Number(BusinessId.value), fromDate, toDate,
    ).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.itemQuantitiesLoading.set(false)),
    ).subscribe({
      next: rows => {
        const assessment = rows.find(row => row.ItemId === itemId);
        if (!assessment) {
          this.itemQuantitiesFailed.set(true);
          this.toastr.error('No sales and stock assessment returned for this item.');
          return;
        }
        this.lineFormGroup.patchValue({
          StockQuantity: assessment.StockQuantity,
          SalesQuantity: assessment.SalesQuantity,
        }, { emitEvent: false });
      },
      error: () => {
        this.itemQuantitiesFailed.set(true);
        this.toastr.error('Unable to load sales and stock.');
      },
    });
  }

  retrySalesStockAssessment(): void {
    this.loadItemQuantities(Number(this.lineFormGroup.controls.ItemId.value));
  }

  retryItemMetrics(): void {
    this.loadItemCount();
  }

  private resetLineInput(productTypeId: number | null = null): void {
    this.cancelItemQuantities();
    this.clearItemCount();
    this.lineFormGroup.reset({
      ProductTypeId: productTypeId,
      ItemSearch: '',
      ItemId: '',
      ItemName: '',
      SizeID: null,
      Size: null,
      Priority: 0,
      UOMId: this.plannerUoMs().length === 1 ? String(this.plannerUoMs()[0].UoMId) : '',
      Quantity: '',
      StockQuantity: null,
      SalesQuantity: null,
      Count: null,
      CountedRequisitions: {},
      TotalRequestedQuantity: null,
      TotalRemainingQuantity: null,
      ProducedQuantity: null,
      RemainingQuantity: null,
      Remarks: '',
    }, { emitEvent: false });
    this.syncItemSearchEnabled();
    this.resetItemSearchState();
    this.lineSubmitted = false;
  }

  private resetItemSearchState(): void {
    this.isItemSearching.set(false);
    this.itemSearchCompleted.set(false);
    this.itemSearchHasResults.set(true);
    this.itemSearchFailed.set(false);
  }

  private create(): void {
    this.submitted = true;
    this.formGroup.markAllAsTouched();
    if (this.formGroup.invalid || !this.canShowAddProduct || this.lines.length === 0) return;

    this.state.set('submitting');
    const value = this.formGroup.getRawValue();
    const enroll = Number(localStorage.getItem('Enroll'));
    const now = new Date();
    const requisitionData: IRequisition = {
      Header: {
        ReqID: 0, RequisitionNumber: '',
        UnitId: Number(value.UnitId), BusinessId: Number(value.BusinessId),
        ReqDate: now, StartDate: new Date(value.StartDate!), EndDate: new Date(value.EndDate!),
        TotalQuantity: Number(this.totalQuantity().toFixed(4)),
        Remarks: value.Remarks?.trim() ?? '', DocStatusId: DocumentStatusId.Pending,
        IsActive: true, CREATEDBY: enroll, UPDATEDBY: enroll, CREATEDDATE: now, UPDATEDDATE: now,
      },
      Lines: this.lines.getRawValue().map((line: any) => ({
        ID: 0, ReqID: 0, ProductTypeId: Number(line.ProductTypeId), ItemId: Number(line.ItemId),
        ItemName: line.ItemName?.trim() ?? '', UOMId: Number(line.UOMId), Quantity: Number(line.Quantity),
        SizeID: line.SizeID ?? null,
        Size: line.Size ?? null,
        Priority: line.Priority ?? 0,
        StockQuantity: Number(line.StockQuantity) || 0,
        SalesQuantity: Number(line.SalesQuantity) || 0,
        Remarks: line.Remarks?.trim() ?? '', DocStatusId: DocumentStatusId.Pending, IsActive: true,
      })),
      DeletedLineIds: [],
    };

    this.requisitionService.addData(requisitionData).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        if (response.Status) {
          this.toastr.success(response.Message);
          this.activeModal.close({ changed: true });
        } else {
          this.finishSubmissionFailure(response.Message || 'Unable to save the requisition.');
        }
      },
      error: (error: HttpErrorResponse) => {
        this.finishSubmissionFailure(this.getErrorMessage(error, 'Something went wrong while saving the requisition.'));
      },
    });
  }

  private finishSubmissionFailure(message: string): void {
    this.state.set('failed');
    this.toastr.error(message);
    this.activeModal.dismiss('submission-failed');
  }

  private failInitialization(message: string): void {
    this.state.set('failed');
    this.toastr.error(message);
    this.activeModal.dismiss('initialization-failed');
  }

  private getErrorMessage(error: HttpErrorResponse, fallback: string): string {
    const detail = error.error?.detail ?? error.error?.Detail;
    if (typeof detail === 'string' && detail.trim()) return detail;
    const message = error.error?.message ?? error.error?.Message;
    return typeof message === 'string' && message.trim() ? message : fallback;
  }
}