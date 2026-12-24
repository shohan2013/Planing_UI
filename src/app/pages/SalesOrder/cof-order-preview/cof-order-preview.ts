import {
  Component,
  ElementRef,
  Input,
  OnDestroy,
  Optional,
  computed,
  signal,
  viewChild,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, finalize, takeUntil } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import {
  IOrderLineWisePreview,
  IOrderLineWisePreviewRequest,
} from 'src/app/core/model/SalesOrder/sales-order-model';
import { DeliveryOrderService } from 'src/app/core/services/SalesOrder/sales-order-service';

/** One printed line. SFT and weight are line totals (per piece × PCS). */
interface ICOFSheetRow {
  line: IOrderLineWisePreview;
  sft: number;
  weight: number;
  pieceSft: number;
  /** Rowspan of the customer cell on this row; 0 = the cell is drawn by an earlier row. */
  customerSpan: number;
  /** Rowspan of the COF code cell on this row; 0 = the cell is drawn by an earlier row. */
  orderSpan: number;
}

interface ICOFTotals {
  pcs: number;
  sft: number;
  weight: number;
}

/** All lines of one customer, already ordered COF by COF. */
interface ICOFCustomerGroup extends ICOFTotals {
  customerId: number;
  customerName: string;
  orderCount: number;
  rows: ICOFSheetRow[];
}

/** Rounding used on the paper sheet: SFT to 2 places, weight to 4. */
function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

@Component({
  selector: 'app-cof-order-preview',
  standalone: true,
  imports: [DecimalPipe],
  templateUrl: './cof-order-preview.html',
  styleUrl: './cof-order-preview.scss',
})
/**
 * Tempered order sheet (COF). Opened full screen through NgbModal, like the order View;
 * the page sets `request` on componentInstance, which starts the load.
 */
export class COFOrderPreview implements OnDestroy {
  private _request: IOrderLineWisePreviewRequest | null = null;

  /** Setting the query starts the load right away (no wait for a lifecycle hook). */
  @Input()
  set request(value: IOrderLineWisePreviewRequest | null) {
    this._request = value;
    if (value) {
      this.loadPreview();
    }
  }
  get request(): IOrderLineWisePreviewRequest | null {
    return this._request;
  }

  @Input() unitName = '';
  @Input() businessName = '';

  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');
  private destroy$ = new Subject<void>();
  private load$ = new Subject<void>();

  lines = signal<IOrderLineWisePreview[]>([]);
  isLoading = signal(false);
  error = signal<string | null>(null);
  search = signal('');

  readonly generatedOn = new Date();

  private readonly filteredLines = computed(() => {
    const term = this.search().trim().toLowerCase();
    if (!term) {
      return this.lines();
    }
    return this.lines().filter(
      (line) =>
        (line.CustomerName ?? '').toLowerCase().includes(term) ||
        (line.Code ?? '').toLowerCase().includes(term) ||
        String(line.CustomerId).includes(term),
    );
  });

  /** Customer → COF (ERPSOID) → lines, in the order the API returns them. */
  readonly groups = computed<ICOFCustomerGroup[]>(() => {
    const byCustomer = new Map<number, Map<number, IOrderLineWisePreview[]>>();
    for (const line of this.filteredLines()) {
      let orders = byCustomer.get(line.CustomerId);
      if (!orders) {
        orders = new Map();
        byCustomer.set(line.CustomerId, orders);
      }
      const orderLines = orders.get(line.ERPSOID) ?? [];
      orderLines.push(line);
      orders.set(line.ERPSOID, orderLines);
    }

    return [...byCustomer.entries()].map(([customerId, orders]) => {
      const rows: ICOFSheetRow[] = [];
      for (const orderLines of orders.values()) {
        orderLines.forEach((line, index) => {
          const pcs = Number(line.PCS) || 0;
          const pieceSft = Number(line.ActualSFT) || 0;
          rows.push({
            line,
            pieceSft,
            sft: round(pieceSft * pcs, 2),
            weight: round((Number(line.ActualWeightMT) || 0) * pcs, 4),
            customerSpan: 0,
            orderSpan: index === 0 ? orderLines.length : 0,
          });
        });
      }
      rows[0].customerSpan = rows.length;

      const firstLine = rows[0].line;
      return {
        customerId,
        customerName: firstLine.CustomerName?.trim() ?? '',
        orderCount: orders.size,
        rows,
        ...this.sumRows(rows),
      };
    });
  });

  readonly grandTotal = computed<ICOFTotals>(() =>
    this.groups().reduce(
      (total, group) => ({
        pcs: total.pcs + group.pcs,
        sft: round(total.sft + group.sft, 2),
        weight: round(total.weight + group.weight, 4),
      }),
      { pcs: 0, sft: 0, weight: 0 },
    ),
  );

  readonly orderCount = computed(() =>
    this.groups().reduce((count, group) => count + group.orderCount, 0),
  );

  readonly lineCount = computed(() => this.filteredLines().length);

  constructor(
    private deliveryOrderService: DeliveryOrderService,
    private toaster: ToastrService,
    @Optional() private activeModal: NgbActiveModal | null,
  ) {}

  loadPreview(): void {
    if (!this.request) {
      return;
    }

    this.load$.next(); // cancel any in-flight request
    this.isLoading.set(true);
    this.error.set(null);
    this.lines.set([]);

    this.deliveryOrderService
      .GetOrderLineWisePreview(this.request)
      .pipe(
        takeUntil(this.load$),
        takeUntil(this.destroy$),
        finalize(() => this.isLoading.set(false)),
      )
      .subscribe({
        next: (data) => this.lines.set(data ?? []),
        error: (error: HttpErrorResponse) =>
          this.error.set(
            error?.status === 0
              ? 'Cannot reach the server. Check that the API is running.'
              : `Could not load the order preview (HTTP ${error?.status}).`,
          ),
      });
  }

  get dateRangeLabel(): string {
    const start = this.request?.startDate;
    const end = this.request?.endDate;
    if (start && end) return `${start} to ${end}`;
    if (start) return `From ${start}`;
    if (end) return `Up to ${end}`;
    return 'All dates';
  }

  onSearchInput(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  /** Prints only the sheet, in a separate window with plain print styles. */
  print(): void {
    const sheet = this.sheet()?.nativeElement;
    if (!sheet) {
      return;
    }

    const printWindow = window.open('', '_blank', 'width=1100,height=800');
    if (!printWindow) {
      this.toaster.error('Allow pop-ups for this site to print the sheet.');
      return;
    }

    printWindow.onload = () => {
      printWindow.focus();
      printWindow.print();
    };
    printWindow.onafterprint = () => printWindow.close();

    printWindow.document.write(`<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Tempered Order - ${this.unitName}</title>
    <style>${PRINT_STYLES}</style>
  </head>
  <body>${sheet.outerHTML}</body>
</html>`);
    printWindow.document.close();
  }

  get customerFilterLabel(): string {
    const count = this.request?.customerIds?.length ?? 0;
    return count > 0 ? `${count} selected` : 'All customers';
  }

  close(): void {
    this.activeModal?.close();
  }

  private sumRows(rows: ICOFSheetRow[]): ICOFTotals {
    return rows.reduce(
      (total, row) => ({
        pcs: total.pcs + (Number(row.line.PCS) || 0),
        sft: round(total.sft + row.sft, 2),
        weight: round(total.weight + row.weight, 4),
      }),
      { pcs: 0, sft: 0, weight: 0 },
    );
  }

  ngOnDestroy(): void {
    this.load$.complete();
    this.destroy$.next();
    this.destroy$.complete();
  }
}

/** Styles for the print window (component styles are scoped and don't travel with the HTML). */
const PRINT_STYLES = `
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #000; }
  .cof-sheet-head { text-align: center; margin-bottom: 10px; }
  .cof-sheet-head h2 { margin: 0; font-size: 18px; letter-spacing: 0.5px; }
  .cof-sheet-head h3 { margin: 4px 0 0; font-size: 14px; }
  .cof-sheet-head p { margin: 2px 0 0; font-size: 11px; color: #333; }
  table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
  th, td { border: 1px solid #555; padding: 3px 5px; vertical-align: middle; }
  thead { display: table-header-group; }
  thead th { background: #e5e7eb; font-weight: 700; text-align: center;
    -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  tbody { break-inside: avoid; }
  .num { text-align: right; white-space: nowrap; }
  .center { text-align: center; }
  .cof-customer-cell, .cof-code-cell { text-align: center; }
  .cof-customer-cell small, .cof-code-cell small, .cof-piece { display: none; }
  .cof-subtotal td { font-weight: 700; background: #f3f4f6;
    -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .cof-grand td { font-weight: 700; font-size: 11.5px; background: #d1fae5;
    -webkit-print-color-adjust: exact; print-color-adjust: exact; }
`;
