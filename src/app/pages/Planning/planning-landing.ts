import { Component, OnDestroy, computed, signal } from '@angular/core';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import {
debounceTime,
distinctUntilChanged,
Subject
} from 'rxjs';
import { DeliveryOrders } from '../SalesOrder/sales-orders';
import { MergedPlanning } from '../MergedPlanning/merged-planning';
import { PlanningHistoryList } from '../PlanningHistory/planning-history-list/planning-history-list';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
@Component({
  selector: 'app-planning',
  imports: [DeliveryOrders, MergedPlanning, PlanningHistoryList],
  templateUrl: './planning-landing.html',
  styleUrl: './planning-landing.scss',
})
export class Planning implements OnDestroy {
  private destroy$ = new Subject<void>();
  private tabChange$ = new Subject<string>();
  
  constructor(private modalService: NgbModal) {
     this.tabChange$
      .pipe(
        debounceTime(1000),
        distinctUntilChanged(),
        takeUntilDestroyed()
      )
      .subscribe((tab) => {
        this.renderedTab.set(tab);
      });
  }

  activeTab = signal<string>('mergeOrSplit');
  renderedTab = signal<string>('mergeOrSplit');

  /** Hint shown at the right of the page header; follows the selected tab. */
  private readonly tabHints: Record<string, string> = {
    mergeOrSplit: 'Select DO or Requisition to merge',
    planning: 'Select a merged to start planning',
    planningHistory: 'View and edit saved production plans for Delivery Orders',
  };

  activeHint = computed(() => this.tabHints[this.activeTab()] ?? '');

  onTabChange(tab: string) {
    this.activeTab.set(tab);
    this.tabChange$.next(tab);
  }

  /**
   * Switch tab from code (after a successful merge / plan save): render it now,
   * without the click debounce. Still pushed through tabChange$ so its
   * distinctUntilChanged stays in sync with the tab on screen.
   */
  goToTab(tab: string) {
    this.activeTab.set(tab);
    this.renderedTab.set(tab);
    this.tabChange$.next(tab);
  }

  PermissionModal(content: any) {
    this.modalService.open(content, {
      size: 'lg',
    });
  }

  isActive = signal(false);

  toggle() {
    this.isActive.update((v) => !v);
  }

  trackById(index: number, item: any): number {
    return item.Id;
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
