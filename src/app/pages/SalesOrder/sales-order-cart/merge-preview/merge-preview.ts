import {
  Component,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  computed,
  signal,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { Subject, finalize, takeUntil } from 'rxjs';
import {
  IDeliveryOrder,
  IMergeDeliveryOrderRequest,
  IMergePreview,
  IMergePreviewColumn,
  IMergePreviewRow,
} from 'src/app/core/model/SalesOrder/sales-order-model';
import { DeliveryOrderService } from 'src/app/core/services/SalesOrder/sales-order-service';

type CellKind = 'id' | 'integer' | 'number' | 'priority' | 'code' | 'text';

interface PreviewCol {
  key: string;
  label: string;
  kind: CellKind;
}

interface ProductView {
  titleLabel: string;
  title: string;
  id: any;
  lineCount: number;
  cells: { col: PreviewCol; value: any }[];
  lines: IMergePreviewRow[];
}

@Component({
  selector: 'app-merge-preview',
  standalone: true,
  imports: [DecimalPipe],
  templateUrl: './merge-preview.html',
  styleUrl: './merge-preview.scss',
})
export class MergePreview implements OnChanges, OnDestroy {
  /** The exact body that will be sent to MergeDOs on confirm. */
  @Input() request: IMergeDeliveryOrderRequest | null = null;
  @Input() orders: IDeliveryOrder[] = [];
  @Input() policyName: string | null = null;
  @Input() workTypeCode = 'DO';
  @Input() isMerging = false;

  /** Emits the optional remarks entered by the user. */
  @Output() confirm = new EventEmitter<string | null>();
  @Output() closePreview = new EventEmitter<void>();

  private destroy$ = new Subject<void>();
  private load$ = new Subject<void>();

  preview = signal<IMergePreview | null>(null);
  isLoading = signal(false);
  error = signal<string | null>(null);
  remarks = signal('');

  /** Placeholder rows for the loading skeleton. */
  readonly skeletonRows = [1, 2, 3];

  products = computed(() => this.preview()?.MergedProducts ?? []);
  totalProducts = computed(() => this.products().length);

  /** Original-line columns with how each cell is rendered. */
  lineColumns = computed<PreviewCol[]>(() =>
    (this.preview()?.OriginalLineColumns ?? []).map((c) => this.toCol(c)),
  );

  /** Grouped-line columns that identify the group (shown as the title). */
  private groupTitleKeys = computed<Set<string>>(() => {
    const preview = this.preview();
    const keys = new Set<string>();
    if (!preview) return keys;
    const available = new Set((preview.GroupedLineColumns ?? []).map((c) => c.Key));
    for (const key of preview.GroupingKeys ?? []) {
      // GroupingKeys may be ids (ThicknessId) while the line shows names (ThicknessName).
      const candidates = [key, key.replace(/Id$/i, 'Name'), key.replace(/Id$/i, '')];
      const match = candidates.find((k) => available.has(k));
      if (match) keys.add(match);
    }
    return keys;
  });

  /** Human-readable "Grouped by" text. */
  groupedByLabel = computed(() => {
    const preview = this.preview();
    if (!preview) return '';
    const cols = preview.GroupedLineColumns ?? [];
    const titleKeys = this.groupTitleKeys();
    const names = cols.filter((c) => titleKeys.has(c.Key)).map((c) => c.DisplayName || c.Key);
    return (names.length ? names : preview.GroupingKeys ?? []).join(', ');
  });

  /** Merged products prepared for the template. */
  productViews = computed<ProductView[]>(() => {
    const preview = this.preview();
    if (!preview) return [];
    const cols = (preview.GroupedLineColumns ?? []).map((c) => this.toCol(c));
    const titleKeys = this.groupTitleKeys();
    const idCol = cols.find((c) => c.kind === 'id');
    const titleCols = cols.filter((c) => titleKeys.has(c.key));
    const cellCols = cols.filter((c) => c !== idCol && !titleKeys.has(c.key));

    return this.products().map((product) => {
      const row = product.GroupedLine ?? {};
      const lines = product.OriginalLines ?? [];
      return {
        titleLabel: titleCols.map((c) => c.label).join(' · '),
        title: titleCols.map((c) => this.text(row[c.key])).join(' · '),
        id: idCol ? row[idCol.key] : null,
        lineCount: lines.length,
        cells: cellCols.map((col) => ({ col, value: row[col.key] })),
        lines,
      };
    });
  });
  totalOriginalLines = computed(() =>
    this.products().reduce(
      (sum, product) => sum + (product.OriginalLines?.length ?? 0),
      0,
    ),
  );

  constructor(private deliveryOrderService: DeliveryOrderService) {}

  get orderLabel(): string {
    return this.workTypeCode === 'REQ' ? 'Requisitions' : 'Orders';
  }

  get displayPolicyName(): string {
    return this.preview()?.MergePolicyName || this.policyName || '-';
  }

  get canConfirm(): boolean {
    return (
      !this.isLoading() &&
      !this.error() &&
      !this.isMerging &&
      this.totalProducts() > 0
    );
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['request'] && this.request) {
      this.loadPreview();
    }
  }

  loadPreview(): void {
    if (!this.request) {
      return;
    }

    this.load$.next(); // cancel any in-flight preview
    this.isLoading.set(true);
    this.error.set(null);
    this.preview.set(null);

    this.deliveryOrderService
      .PreviewMerge(this.request)
      .pipe(
        takeUntil(this.load$),
        takeUntil(this.destroy$),
        finalize(() => this.isLoading.set(false)),
      )
      .subscribe({
        next: (data) => this.preview.set(data),
        error: () => this.error.set('Could not generate the merge preview.'),
      });
  }

  private toCol(column: IMergePreviewColumn): PreviewCol {
    const key = column.Key;
    const type = (column.DataType ?? '').toLowerCase();
    let kind: CellKind = 'text';
    if (/^(id|lineid)$/i.test(key)) kind = 'id';
    else if (/priority/i.test(key)) kind = 'priority';
    else if (/^(number|decimal|double|float|money|numeric)/.test(type)) kind = 'number';
    else if (/^(integer|int|bigint|long|smallint)/.test(type)) kind = 'integer';
    else if (/^code$/i.test(key)) kind = 'code';
    return { key, label: column.DisplayName || key, kind };
  }

  /** Display text for a cell: trims padding (e.g. "SQM       ") and shows '-' for empty. */
  text(value: unknown): string {
    if (value === null || value === undefined) return '-';
    const str = String(value).trim();
    return str.length ? str : '-';
  }

  isEmpty(value: unknown): boolean {
    return this.text(value) === '-';
  }

  /** Colour class for a priority badge, picked from the priority name. */
  priorityClass(name: unknown): string {
    const value = String(name ?? '').trim().toLowerCase();
    if (!value) return 'mp-prio-none';
    if (/urgent|critical|emergency|highest/.test(value)) return 'mp-prio-urgent';
    if (/high/.test(value)) return 'mp-prio-high';
    if (/medium|normal|moderate/.test(value)) return 'mp-prio-medium';
    if (/low/.test(value)) return 'mp-prio-low';
    return 'mp-prio-default';
  }

  onRemarksInput(event: Event): void {
    this.remarks.set((event.target as HTMLTextAreaElement).value);
  }

  onConfirm(): void {
    if (!this.canConfirm) {
      return;
    }
    const remarks = this.remarks().trim();
    this.confirm.emit(remarks.length > 0 ? remarks : null);
  }

  close(): void {
    if (!this.isMerging) {
      this.closePreview.emit();
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.close();
  }

  ngOnDestroy(): void {
    this.load$.complete();
    this.destroy$.next();
    this.destroy$.complete();
  }
}
