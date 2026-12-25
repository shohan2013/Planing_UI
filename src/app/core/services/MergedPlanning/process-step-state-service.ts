import { Injectable, signal } from '@angular/core';
import { moveItemInArray } from '@angular/cdk/drag-drop';
import { Subject } from 'rxjs';
import { IProcessStepInput } from '../../model/MergedPlanning/planning-processes-model';

@Injectable({
  providedIn: 'root',
})
export class ProcessStepStateService {
  private readonly _processSteps = signal<IProcessStepInput[]>([]);
  private readonly _recentlyAddedStepIds = signal<Set<number>>(new Set());

  readonly processSteps = this._processSteps.asReadonly();
  readonly recentlyAddedStepIds = this._recentlyAddedStepIds.asReadonly();

  private readonly _lineCleared = new Subject<number>();
  /** Emits a line's Id when all its steps are removed (Taken Qty emptied), so its step UI can reset. */
  readonly lineCleared$ = this._lineCleared.asObservable();

  updateProcessStep(step: IProcessStepInput): void {
    this._processSteps.update((steps) => {
      const index = steps.findIndex(
        (x) => x.lineId === step.lineId && x.stepId == step.stepId,
      );

      if (index === -1) {
        this.markRecentlyAdded(step.stepId);
        const nextOrderNo =
          steps.filter((x) => x.lineId === step.lineId).length + 1;
        return [...steps, { ...step, orderNo: nextOrderNo }];
      }

      return steps.map((x, i) =>
        i === index ? { ...step, orderNo: x.orderNo } : x,
      );
    });
  }

  // Marks a step as "just added" so the desk card entrance animation can be
  // scoped to genuine additions only, never to a reorder-triggered DOM move
  // (which would otherwise replay the keyframe animation and flash the card).
  private markRecentlyAdded(stepId: number): void {
    this._recentlyAddedStepIds.update((ids) => new Set(ids).add(stepId));

    setTimeout(() => {
      this._recentlyAddedStepIds.update((ids) => {
        if (!ids.has(stepId)) return ids;
        const next = new Set(ids);
        next.delete(stepId);
        return next;
      });
    }, 200);
  }

  removeProcessStep(lineId: number, stepId: number): void {
    this._processSteps.update((steps) => {
      const remaining = steps.filter(
        (x) => !(x.lineId === lineId && x.stepId === stepId),
      );

      let orderCounter = 0;
      return remaining.map((x) =>
        x.lineId === lineId ? { ...x, orderNo: ++orderCounter } : x,
      );
    });
  }

  removeStepsForLine(lineId: number): void {
    this._processSteps.update((steps) =>
      steps.filter((x) => x.lineId !== lineId),
    );
    this._lineCleared.next(lineId);
  }

  getStepsForLine(lineId: number): IProcessStepInput[] {
    return this._processSteps().filter((x) => x.lineId === lineId);
  }

  reorderWithinLine(
    lineId: number,
    previousIndex: number,
    currentIndex: number,
  ): void {
    this._processSteps.update((steps) => {
      // Sort by orderNo first — the backing array's insertion order can
      // drift from display order (e.g. after a removal reassigns orderNo
      // without physically reordering the array), while previousIndex/
      // currentIndex from CDK always refer to the rendered (orderNo) order.
      // Indexing into an out-of-sync array here moves the wrong step and
      // the next render then has to silently correct it — seen as a stray
      // reorder animation replaying after the drop.
      const lineSteps = steps
        .filter((x) => x.lineId === lineId)
        .sort((a, b) => a.orderNo - b.orderNo);
      const otherSteps = steps.filter((x) => x.lineId !== lineId);

      moveItemInArray(lineSteps, previousIndex, currentIndex);

      const reindexedLineSteps = lineSteps.map((step, i) => ({
        ...step,
        orderNo: i + 1,
      }));

      return [...otherSteps, ...reindexedLineSteps];
    });
  }

  /**
   * Renumbers a line's stored steps (orderNo 1..n) to follow `stepIds`, the
   * line's display order. Ids not in state yet are skipped; stored steps not
   * in `stepIds` go last, keeping their relative order.
   */
  setLineOrder(lineId: number, stepIds: number[]): void {
    this._processSteps.update((steps) => {
      const position = new Map(stepIds.map((id, i) => [id, i]));
      const lineSteps = steps
        .filter((x) => x.lineId === lineId)
        .sort(
          (a, b) =>
            (position.get(a.stepId) ?? Number.MAX_SAFE_INTEGER) -
              (position.get(b.stepId) ?? Number.MAX_SAFE_INTEGER) ||
            a.orderNo - b.orderNo,
        );
      const otherSteps = steps.filter((x) => x.lineId !== lineId);

      return [
        ...otherSteps,
        ...lineSteps.map((step, i) => ({ ...step, orderNo: i + 1 })),
      ];
    });
  }

  clear(): void {
    this._processSteps.set([]);
  }
}
