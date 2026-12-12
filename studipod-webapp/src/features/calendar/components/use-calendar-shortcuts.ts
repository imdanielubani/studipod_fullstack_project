import { useEffect, useRef } from 'react';

import { today } from '../lib/calendar-clock';
import type { IsoDate } from '../lib/calendar-dates';
import { stepDate } from '../lib/calendar-nav';
import type { CalendarView } from '../lib/sample-calendar';

const VIEW_KEYS: Readonly<Record<string, CalendarView>> = { d: 'day', w: 'week', m: 'month' };
const NEXT_KEYS = new Set(['ArrowRight', 'j', 'n']);
const PREVIOUS_KEYS = new Set(['ArrowLeft', 'k', 'p']);

/** What the shortcuts say, for the buttons' aria-keyshortcuts and tooltips. */
export const CALENDAR_SHORTCUTS = {
  today: 'T',
  previous: 'ArrowLeft',
  next: 'ArrowRight',
  day: 'D',
  week: 'W',
  month: 'M',
} as const;

/**
 * An open popup: a native <dialog> only while it shows (closed ones stay in the page), or a
 * popover such as a session's details.
 */
const OPEN_POPUP =
  'dialog[open], [role="dialog"]:not(dialog), [role="alertdialog"]:not(dialog), [role="menu"]';

/** Typing, a control that uses arrows itself, or a popup open: leave the keys alone. */
function isBusyTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target.closest('input, textarea, select, [role="radiogroup"], [role="menu"]')) return true;
  return Boolean(document.querySelector(OPEN_POPUP));
}

/**
 * Calendar shortcuts: T for today, D, W and M for the views, and Left/Right (or J/N and K/P)
 * for the next or previous day, week or month.
 */
export function useCalendarShortcuts(
  view: CalendarView,
  date: IsoDate,
  go: (view: CalendarView, date: IsoDate) => void,
): void {
  // Read the latest view and date without re-adding the listener on every change.
  const latest = useRef({ view, date, go });
  useEffect(() => {
    latest.current = { view, date, go };
  }, [view, date, go]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isBusyTarget(event.target)) return;
      const { view: current, date: shown, go: navigate } = latest.current;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      let handled = true;
      if (key === 't') navigate(current, today());
      else if (VIEW_KEYS[key]) navigate(VIEW_KEYS[key], shown);
      else if (NEXT_KEYS.has(key)) navigate(current, stepDate(current, shown, 1));
      else if (PREVIOUS_KEYS.has(key)) navigate(current, stepDate(current, shown, -1));
      else handled = false;
      if (handled) event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
