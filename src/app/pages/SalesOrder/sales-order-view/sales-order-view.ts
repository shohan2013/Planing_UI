import {
  Component,
  computed,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  Optional,
  Output,
  signal,
  SimpleChanges,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { Subject, takeUntil } from 'rxjs';
import { IDeliveryOrder } from 'src/app/core/model/SalesOrder/sales-order-model';
import { IDynamicResponseSet } from 'src/app/core/model/Common/DynamicResponseSet/DynamicResponseSet';
 import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';

import { DeliveryOrderService } from 'src/app/core/services/SalesOrder/sales-order-service';
import { DateTimePipe } from '../../../shared/pipes/date-time-pipe';

/**
 * DO / Requisition view. The parent passes only SOID + workTypeCode;
 * the header and the lines are loaded here by two separate APIs.
 */
@Component({
  selector: 'app-delivery-order-view',
  standalone: true,
  imports: [DateTimePipe, DecimalPipe],
  templateUrl: './sales-order-view.html',
  styleUrl: './sales-order-view.scss',
})
export class DeliveryOrderView implements OnInit, OnChanges, OnDestroy {
  @Input() fullscreen = false;
  @Input() isOpen = false;
  @Input() soid: number | null = null;
  @Input() workTypeCode = 'DO';
  @Output() closeView = new EventEmitter<void>();

  private destroy$ = new Subject<void>();
  /** Cancels unfinished requests when another order is opened. */
  private reload$ = new Subject<void>();

  header = signal<IDeliveryOrder | null>(null);
  headerLoading = signal(false);
  headerError = signal(false);

  lineResult = signal<IDynamicResponseSet | null>(null);
  isLoading = signal(false);
  viewLinesError = signal(false);

  readonly visibleLineColumns = computed(() =>
    (this.lineResult()?.Columns ?? []).filter(column => !!column.DisplayName),
  );

  constructor(private deliveryOrderService: DeliveryOrderService, @Optional() private activeModal: NgbActiveModal | null) {}

  /** Header total; falls back to the sum of the lines. */
  get totalQuantity(): number {
    const total = this.header()?.TotalQuantity;
    if (total != null) return total;

    return (this.lineResult()?.Rows ?? []).reduce((sum, row) => {
      return sum + (this.quantityValue(row['Quantity']) ?? 0);
    }, 0);
  }

  quantityValue(value: unknown): number | null {
    return typeof value === 'number' ? value : null;
  }

  ngOnInit(): void {
    if (this.fullscreen && this.soid) {
      this.GetOrderHeader();
      this.GetOrderDetails();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.fullscreen && (changes['soid'] || changes['workTypeCode']) && this.soid) {
      this.reload$.next();
      this.GetOrderHeader();
      this.GetOrderDetails();
    }
  }

  GetOrderHeader(): void {
    if (!this.soid) return;
    this.header.set(null);
    this.headerError.set(false);
    this.headerLoading.set(true);

    this.deliveryOrderService
      .GetDeliveryOrderHeader(this.soid, this.workTypeCode)
      .pipe(takeUntil(this.reload$), takeUntil(this.destroy$))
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
    if (!this.soid) return;
    this.lineResult.set(null);
    this.viewLinesError.set(false);
    this.isLoading.set(true);

    this.deliveryOrderService
      .GetDynamicDOLineDataTest([this.soid], this.workTypeCode)
      .pipe(takeUntil(this.reload$), takeUntil(this.destroy$))
      .subscribe({
        next: (data) => {
          this.lineResult.set(data);
          this.isLoading.set(false);
        },
        error: () => {
          this.lineResult.set(null);
          this.viewLinesError.set(true);
          this.isLoading.set(false);
        },
      });
  }

  close(): void {
    if (this.fullscreen && this.activeModal) {
      this.activeModal.close();
    } else {
      this.closeView.emit();
    }
  }

  ngOnDestroy(): void {
    this.reload$.complete();
    this.destroy$.next();
    this.destroy$.complete();
  }
}
