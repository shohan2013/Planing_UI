import {
  Component,
  booleanAttribute,
  ElementRef,
  QueryList,
  ViewChildren,
  computed,
  forwardRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { FlatpickrDirective, provideFlatpickrDefaults } from 'angularx-flatpickr';
import { Instance as FlatpickrInstance } from 'flatpickr/dist/types/instance';

/** Payload of angularx-flatpickr's output events (not exported by the library). */
interface FlatPickrOutputOptions {
  selectedDates: Date[];
  dateString: string;
  instance: FlatpickrInstance;
}

type SegmentKey = 'day' | 'month' | 'year' | 'hour' | 'minute' | 'period';

interface SegmentDef {
  key: SegmentKey;
  placeholder: string;
  /** Max characters (digits) in the segment. */
  length: number;
  min: number;
  max: number;
  /** Text shown after the segment. */
  separator: string;
  label: string;
}

/** Micro fields in the order Enter walks through them. */
const SEGMENTS: SegmentDef[] = [
  { key: 'day', placeholder: 'dd', length: 2, min: 1, max: 31, separator: '/', label: 'Day' },
  { key: 'month', placeholder: 'mm', length: 2, min: 1, max: 12, separator: '/', label: 'Month' },
  { key: 'year', placeholder: 'yyyy', length: 4, min: 1900, max: 9999, separator: '', label: 'Year' },
  { key: 'hour', placeholder: 'hh', length: 2, min: 1, max: 12, separator: ':', label: 'Hour' },
  { key: 'minute', placeholder: 'mm', length: 2, min: 0, max: 59, separator: '', label: 'Minute' },
  { key: 'period', placeholder: '--', length: 2, min: 0, max: 0, separator: '', label: 'AM/PM' },
];

const HOUR_INDEX = SEGMENTS.findIndex((s) => s.key === 'hour');

type SegmentValues = Record<SegmentKey, string>;

const EMPTY: SegmentValues = { day: '', month: '', year: '', hour: '', minute: '', period: '' };

/**
 * Shared date-time field: micro fields (dd / mm / yyyy  hh : mm AM/PM) for
 * typing, plus a flatpickr calendar with date and time for the mouse.
 *
 * - The month is always shown as a number.
 * - Focusing any part opens the calendar; it stays open while typing and
 *   follows the typed parts (month/year navigate, a full date is selected,
 *   typed hour/minute/AM-PM show in its time row).
 * - Picking a day (or changing the time) in the calendar fills the parts;
 *   after a day click typing continues at the hour.
 * - Enter moves to the next part; Enter on the last part (AM/PM) leaves the
 *   field and closes the calendar. Escape just closes the calendar.
 * - Arrow Up/Down change the focused part; Arrow Left/Right and Backspace on an
 *   empty part move between parts. A / P set AM / PM.
 *
 * Form value is the local `yyyy-MM-ddTHH:mm` string the API uses; an empty or
 * incomplete entry gives `''`.
 *
 * Date only: `<app-date-time-input [enableTime]="false" />` hides the time
 * parts and the calendar's time row; the form value is then `yyyy-MM-dd`.
 */
@Component({
  selector: 'app-date-time-input',
  standalone: true,
  imports: [FlatpickrDirective],
  templateUrl: './date-time-input.html',
  styleUrl: './date-time-input.scss',
  providers: [
    provideFlatpickrDefaults(),
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => DateTimeInput),
      multi: true,
    },
  ],
})
export class DateTimeInput implements ControlValueAccessor {
  /** Earliest allowed value (`yyyy-MM-ddTHH:mm`); earlier days are disabled. */
  readonly min = input<string | null>(null);
  /** Parent-driven invalid state (e.g. required / range errors). */
  readonly invalid = input(false);
  /** Accessible name for the group. */
  readonly label = input('date & time');
  /**
   * Show the time parts (hh : mm AM/PM) and the calendar's time row.
   * Default `true`; set `[enableTime]="false"` for a date-only field.
   */
  readonly enableTime = input(true, { transform: booleanAttribute });
  /**
   * Editing finished: focus left the field and its calendar. Emits the current value.
   * Use it for work that shouldn't run on every keystroke (the form value changes
   * while a part is still being typed).
   */
  readonly committed = output<string>();

  @ViewChildren('segment') private segmentInputs!: QueryList<ElementRef<HTMLInputElement>>;
  private readonly anchor = viewChild.required<ElementRef<HTMLInputElement>>('anchor');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Date parts and time parts; the time group wraps to a new line when narrow. */
  private readonly groups = [
    { name: 'date', offset: 0, segments: SEGMENTS.slice(0, HOUR_INDEX) },
    { name: 'time', offset: HOUR_INDEX, segments: SEGMENTS.slice(HOUR_INDEX) },
  ];
  /** Groups rendered: the time group only when time is enabled. */
  readonly shownGroups = computed(() =>
    this.enableTime() ? this.groups : this.groups.filter((g) => g.name !== 'time'),
  );
  /** Parts in use: all of them, or just day/month/year for a date-only field. */
  private readonly activeSegments = computed(() =>
    this.enableTime() ? SEGMENTS : SEGMENTS.slice(0, HOUR_INDEX),
  );
  /** flatpickr format matching the form value. */
  readonly calendarFormat = computed(() => (this.enableTime() ? 'Y-m-d\\TH:i' : 'Y-m-d'));

  readonly values = signal<SegmentValues>({ ...EMPTY });
  /** Nothing typed yet: the whole mask shows in the placeholder colour. */
  readonly isEmpty = computed(() => this.activeSegments().every((s) => !this.values()[s.key]));
  readonly disabled = signal(false);
  /** Left the field with something that isn't a complete, real date-time. */
  readonly malformed = signal(false);

  /** Current value in `yyyy-MM-ddTHH:mm` (`yyyy-MM-dd` without time), '' when empty/incomplete. */
  value = '';

  private fp: FlatpickrInstance | null = null;
  /** Set on mousedown on a calendar day, so the change after it moves to the hour. */
  private dayPicked = false;
  /** Value the calendar currently shows (typed parts, "now" for the rest). */
  private calendarIso: string | null = null;

  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  // ---- ControlValueAccessor ----

  writeValue(value: string | null): void {
    this.value = normalizeIso(value, this.enableTime());
    this.values.set(isoToSegments(this.value));
    this.malformed.set(false);
    this.syncCalendar();
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
    if (isDisabled) {
      this.fp?.close();
    }
  }

  // ---- Public API ----

  /** Focuses the first empty micro field (or the first one). */
  focus(): void {
    const vals = this.values();
    const index = this.activeSegments().findIndex((s) => !vals[s.key]);
    this.focusSegment(index === -1 ? 0 : index);
  }

  /** Clear button: empties every part and puts the cursor back on the day. */
  clear(): void {
    if (this.disabled()) {
      return;
    }
    this.values.set({ ...EMPTY });
    this.malformed.set(false);
    this.emit('');
    this.syncCalendar();
    this.focusSegment(0); // opens the calendar, ready for a new entry
  }

  // ---- Flatpickr ----

  onCalendarReady(event: FlatPickrOutputOptions): void {
    this.fp = event.instance;
    // Hook for the project-theme styles in styles.scss (the calendar lives in <body>).
    this.fp.calendarContainer.classList.add('app-dt-calendar');
    // A click on a day should move typing on to the hour part afterwards.
    this.fp.calendarContainer.addEventListener('mousedown', (e) => {
      this.dayPicked = !!(e.target as HTMLElement).closest('.flatpickr-day');
    });
    // The calendar lives in <body>, so focus leaving it (e.g. after clicking its AM/PM or
    // time row) doesn't reach the field's (focusout); handle it the same way.
    this.fp.calendarContainer.addEventListener('focusout', (e) => this.onFocusOut(e));
    this.syncCalendar();
  }

  /**
   * Date or time picked in the calendar -> fill the micro fields. Bound to flatpickr's
   * valueUpdate (immediate), not change (debounced 300ms for the time row), so a
   * calendar AM/PM or time change is in the form before the field is left.
   */
  onCalendarChange(event: FlatPickrOutputOptions): void {
    const date = event.selectedDates[0];
    if (!date) {
      return;
    }
    const iso = this.enableTime() ? dateToIso(date) : dateToIsoDate(date);
    // valueUpdate also fires when the calendar closes; if it only echoes what it shows,
    // it must not fill parts the user left empty with "now".
    if (iso === this.calendarIso && !this.dayPicked) {
      return;
    }
    this.calendarIso = iso;
    this.values.set(isoToSegments(iso));
    this.malformed.set(false);
    this.emit(iso);

    if (this.dayPicked) {
      this.dayPicked = false;
      if (this.enableTime()) {
        this.focusSegment(HOUR_INDEX);
      }
    }
  }

  onCalendarClose(): void {
    // Enter in the calendar's time row focuses the hidden anchor: leave the field.
    if (document.activeElement === this.anchor().nativeElement) {
      this.anchor().nativeElement.blur();
    }
    if (!this.focusInside()) {
      this.finishEditing();
    }
  }

  private openCalendar(): void {
    if (!this.disabled() && this.fp && !this.fp.isOpen) {
      this.syncCalendar(); // refresh "now" for parts not typed yet
      this.fp.open();
    }
  }

  /** Reflect the typed parts in the calendar without firing its change event. */
  private syncCalendar(): void {
    const fp = this.fp;
    if (!fp) {
      return;
    }
    const v = this.values();
    const date = typedDate(v);

    // Parts not typed yet show the current date/time, so an empty field opens
    // on today with the time row at "now" (picking a day then keeps that time).
    const now = new Date();
    const nowParts = isoToSegments(dateToIso(now));
    const time = {
      hour: v.hour || nowParts.hour,
      minute: v.minute || nowParts.minute,
      period: v.period || nowParts.period,
    };

    if (date) {
      const hour24 = to24h(Number(time.hour), time.period);
      const minute = Math.min(59, Number(time.minute));
      const shown = new Date(date.year, date.month - 1, date.day, hour24, minute);
      fp.setDate(shown, false);
      this.calendarIso = this.enableTime() ? dateToIso(shown) : dateToIsoDate(shown);
    } else {
      this.calendarIso = null;
      if (fp.selectedDates.length) {
        fp.clear(false);
      }
      const view = viewMonth(v);
      fp.jumpToDate(view ? new Date(view.year, view.month - 1, 1) : now);
    }

    // Time row: typed parts, or the current time for parts still empty.
    if (fp.hourElement) fp.hourElement.value = time.hour.padStart(2, '0');
    if (fp.minuteElement) fp.minuteElement.value = time.minute.padStart(2, '0');
    if (fp.amPM) fp.amPM.textContent = time.period;
  }

  // ---- Micro field events ----

  onBoxMouseDown(event: MouseEvent): void {
    // A click on the box itself (not a micro field) focuses a field.
    if (event.target === event.currentTarget && !this.disabled()) {
      event.preventDefault();
      this.focus();
    }
  }

  onSegmentFocus(event: FocusEvent): void {
    (event.target as HTMLInputElement).select();
    this.openCalendar();
  }

  onSegmentMouseUp(event: MouseEvent): void {
    // Keep the whole part selected after a click, like the native field.
    event.preventDefault();
  }

  onSegmentInput(index: number, event: Event): void {
    const def = SEGMENTS[index];
    const input = event.target as HTMLInputElement;

    const next =
      def.key === 'period'
        ? this.values().period // handled in keydown
        : input.value.replace(/\D/g, '').slice(0, def.length);

    input.value = next;
    this.setSegment(def.key, next);
    this.openCalendar();
  }

  onSegmentKeydown(index: number, event: KeyboardEvent): void {
    const def = SEGMENTS[index];
    const input = event.target as HTMLInputElement;
    const last = index === this.activeSegments().length - 1;

    if (event.key === 'Enter') {
      event.preventDefault();
      this.normalizeSegment(index);
      if (last) {
        input.blur();
      } else {
        this.focusSegment(index + 1);
      }
      return;
    }

    if (event.key === 'Escape' && this.fp?.isOpen) {
      event.preventDefault();
      event.stopPropagation(); // don't close a surrounding modal
      this.fp.close();
      return;
    }

    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      this.stepSegment(index, event.key === 'ArrowUp' ? 1 : -1);
      input.select();
      return;
    }

    if (event.key === 'ArrowLeft' && input.selectionStart === 0 && index > 0) {
      event.preventDefault();
      this.normalizeSegment(index);
      this.focusSegment(index - 1);
      return;
    }

    if (event.key === 'ArrowRight' && input.selectionEnd === input.value.length && !last) {
      event.preventDefault();
      this.normalizeSegment(index);
      this.focusSegment(index + 1);
      return;
    }

    if (event.key === 'Backspace' && !input.value && index > 0) {
      event.preventDefault();
      this.focusSegment(index - 1);
      return;
    }

    if (def.key === 'period') {
      const key = event.key.toLowerCase();
      if (key === 'a' || key === 'p') {
        event.preventDefault();
        this.setSegment('period', key === 'a' ? 'AM' : 'PM');
        input.select();
      } else if (event.key === 'Backspace' || event.key === 'Delete') {
        event.preventDefault();
        this.setSegment('period', '');
      } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
      }
    }
  }

  onSegmentBlur(index: number): void {
    this.normalizeSegment(index);
  }

  /** Fires when focus moves anywhere; only acts once it leaves field and calendar. */
  onFocusOut(event: FocusEvent): void {
    if (this.isInside(event.relatedTarget as Node | null)) {
      return;
    }
    this.fp?.close();
    this.finishEditing();
  }

  // ---- Internals ----

  private finishEditing(): void {
    const vals = this.values();
    const anyFilled = this.activeSegments().some((s) => vals[s.key]);
    this.malformed.set(anyFilled && !this.toIso(vals));
    this.onTouched();
    this.committed.emit(this.value);
  }

  private isInside(node: Node | null): boolean {
    return (
      !!node &&
      (this.host.nativeElement.contains(node) || !!this.fp?.calendarContainer.contains(node))
    );
  }

  private focusInside(): boolean {
    return this.isInside(document.activeElement);
  }

  private focusSegment(index: number): void {
    const el = this.segmentInputs?.get(index)?.nativeElement;
    if (el) {
      el.focus();
      el.select();
    }
  }

  private setSegment(key: SegmentKey, value: string): void {
    this.values.update((v) => ({ ...v, [key]: value }));
    this.emit(this.toIso(this.values()));
    this.syncCalendar();
  }

  /** Pads ("5" -> "05") and clamps a numeric part into range. */
  private normalizeSegment(index: number): void {
    const def = SEGMENTS[index];
    const raw = this.values()[def.key];
    if (def.key === 'period' || !raw) {
      return;
    }
    if (def.key === 'year' && raw.length < 4) {
      return; // leave an incomplete year for the user to finish
    }
    const n = def.key === 'year' ? Number(raw) : Math.min(def.max, Math.max(def.min, Number(raw)));
    const padded = String(n).padStart(def.length, '0');
    if (padded !== raw) {
      this.setSegment(def.key, padded);
    }
  }

  /** Arrow Up/Down on a part: +1 / -1 with wrap-around. */
  private stepSegment(index: number, delta: number): void {
    const def = SEGMENTS[index];
    const current = this.values()[def.key];

    if (def.key === 'period') {
      this.setSegment('period', current === 'AM' ? 'PM' : 'AM');
      return;
    }
    if (def.key === 'year') {
      const year = current ? Number(current) + delta : new Date().getFullYear();
      this.setSegment('year', String(Math.min(def.max, Math.max(def.min, year))));
      return;
    }

    let n = current === '' ? (delta > 0 ? def.min : def.max) : Number(current) + delta;
    if (n > def.max) n = def.min;
    if (n < def.min) n = def.max;
    this.setSegment(def.key, String(n).padStart(def.length, '0'));
  }

  /** Micro field values -> form value for the current mode. */
  private toIso(v: SegmentValues): string {
    return this.enableTime() ? segmentsToIso(v) : segmentsToIsoDate(v);
  }

  private emit(iso: string): void {
    if (iso === this.value) {
      return;
    }
    this.value = iso;
    this.onChange(iso);
  }
}

// ---- Helpers ----

const pad = (n: number) => String(n).padStart(2, '0');

function to24h(hour12: number, period: string): number {
  return (hour12 % 12) + (period === 'PM' ? 12 : 0);
}

/** Typed day/month/year when they form a real date. */
function typedDate(v: SegmentValues): { year: number; month: number; day: number } | null {
  const day = Number(v.day);
  const month = Number(v.month);
  const year = Number(v.year);
  if (!v.day || !v.month || v.year.length !== 4 || month < 1 || month > 12 || year < 1900) {
    return null;
  }
  if (day < 1 || day > new Date(year, month, 0).getDate()) {
    return null;
  }
  return { year, month, day };
}

/** Month/year the typed parts point to (partial input allowed). */
function viewMonth(v: SegmentValues): { year: number; month: number } | null {
  const month = Number(v.month);
  const year = Number(v.year);
  const hasMonth = !!v.month && month >= 1 && month <= 12;
  const hasYear = v.year.length === 4 && year >= 1900;
  if (!hasMonth && !hasYear) {
    return null;
  }
  const today = new Date();
  return {
    year: hasYear ? year : today.getFullYear(),
    month: hasMonth ? month : today.getMonth() + 1,
  };
}

function dateToIso(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function dateToIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * With time: accepts `yyyy-MM-ddTHH:mm[:ss...]` and trims it to minutes.
 * Date only: accepts `yyyy-MM-dd[...]` and keeps just the date.
 * Anything else -> ''.
 */
function normalizeIso(value: string | null | undefined, withTime = true): string {
  if (!withTime) {
    const date = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
    return date ? `${date[1]}-${date[2]}-${date[3]}` : '';
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(value ?? '');
  return match ? `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}` : '';
}

/** `yyyy-MM-ddTHH:mm` (or `yyyy-MM-dd`) -> micro field values (12-hour clock). */
function isoToSegments(iso: string): SegmentValues {
  if (!iso) {
    return { ...EMPTY };
  }
  if (iso.length < 16) {
    return { ...EMPTY, day: iso.slice(8, 10), month: iso.slice(5, 7), year: iso.slice(0, 4) };
  }
  const hour24 = Number(iso.slice(11, 13));
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return {
    day: iso.slice(8, 10),
    month: iso.slice(5, 7),
    year: iso.slice(0, 4),
    hour: pad(hour12),
    minute: iso.slice(14, 16),
    period: hour24 < 12 ? 'AM' : 'PM',
  };
}

/** Micro field values -> `yyyy-MM-ddTHH:mm`, or '' if incomplete/invalid. */
function segmentsToIso(v: SegmentValues): string {
  const date = typedDate(v);
  if (!date || !v.hour || !v.minute || !v.period) {
    return '';
  }
  const hour12 = Number(v.hour);
  const minute = Number(v.minute);
  if (hour12 < 1 || hour12 > 12 || minute < 0 || minute > 59) {
    return '';
  }
  return `${date.year}-${pad(date.month)}-${pad(date.day)}T${pad(to24h(hour12, v.period))}:${pad(minute)}`;
}

/** Day/month/year micro fields -> `yyyy-MM-dd`, or '' if incomplete/invalid. */
function segmentsToIsoDate(v: SegmentValues): string {
  const date = typedDate(v);
  return date ? `${date.year}-${pad(date.month)}-${pad(date.day)}` : '';
}
