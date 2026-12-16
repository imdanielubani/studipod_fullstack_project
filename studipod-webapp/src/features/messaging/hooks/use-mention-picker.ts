'use client';

import {
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react';

import type { MessageMention } from '../api';
import {
  filterCandidates,
  insertMention,
  mentionIdsFor,
  mentionQueryAt,
  type MentionCandidate,
} from '../lib/mentions';

type MentionPickerOptions = {
  /** The group's members you can mention (never you); empty turns mentions off. */
  candidates: readonly MentionCandidate[];
  value: string;
  onChange: (value: string) => void;
  inputRef: RefObject<HTMLTextAreaElement | null>;
};

/**
 * The composer's @mention suggestions: typing "@" and a name lists matching members; the
 * arrows move through them, Enter or Tab (or a click or tap) writes "@Full Name ", and Esc
 * closes the list. Picking never moves focus, so a touch screen's keyboard stays as it was.
 */
export function useMentionPicker({ candidates, value, onChange, inputRef }: MentionPickerOptions) {
  const listboxId = useId();
  const [caret, setCaret] = useState<number | null>(null);
  const [picked, setPicked] = useState<readonly MentionCandidate[]>([]);
  /** Where the "@" was when Esc closed its list: that mention stays closed. */
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);
  const [active, setActive] = useState({ key: '', index: 0 });
  const pendingCaret = useRef<number | null>(null);

  const isEnabled = candidates.length > 0;
  const query = isEnabled && caret !== null ? mentionQueryAt(value, caret) : null;
  const suggestions =
    query && query.start !== dismissedAt ? filterCandidates(candidates, query.query) : [];
  const isOpen = suggestions.length > 0;
  const key = query ? `${query.start}:${query.query}` : '';
  const activeIndex = !isOpen
    ? -1
    : active.key === key
      ? Math.min(active.index, suggestions.length - 1)
      : 0;
  const optionId = useCallback((index: number) => `${listboxId}-option-${index}`, [listboxId]);

  // After a pick, the caret goes just after "@Full Name " (only in the box that has focus).
  useLayoutEffect(() => {
    const box = inputRef.current;
    const at = pendingCaret.current;
    if (!box || at === null) return;
    pendingCaret.current = null;
    if (document.activeElement === box) box.setSelectionRange(at, at);
  }, [value, inputRef]);

  /** Follows the caret (typing, clicking, arrow keys); a selection closes the list. */
  const track = (box: HTMLTextAreaElement) => {
    const at = box.selectionStart === box.selectionEnd ? box.selectionStart : null;
    setCaret(at);
    if (
      dismissedAt !== null &&
      (at === null || mentionQueryAt(box.value, at)?.start !== dismissedAt)
    ) {
      setDismissedAt(null);
    }
  };

  const pick = (candidate: MentionCandidate) => {
    if (!query || caret === null) return;
    const next = insertMention(value, query, caret, candidate.name);
    pendingCaret.current = next.caret;
    setCaret(next.caret);
    // The finished "@Full Name " reads like a name being typed: its list stays closed.
    setDismissedAt(query.start);
    setPicked((before) =>
      before.some((entry) => entry.id === candidate.id) ? before : [...before, candidate],
    );
    onChange(next.text);
  };

  const move = (step: number) =>
    setActive({ key, index: (activeIndex + step + suggestions.length) % suggestions.length });

  /** Handles the list's keys while it's open; true when the key was used. */
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (!isOpen || event.nativeEvent.isComposing) return false;
    const chosen = suggestions[activeIndex];
    switch (event.key) {
      case 'ArrowDown':
        move(1);
        break;
      case 'ArrowUp':
        move(-1);
        break;
      case 'Enter':
      case 'Tab':
        if (event.shiftKey || !chosen) return false;
        pick(chosen);
        break;
      case 'Escape':
        setDismissedAt(query?.start ?? null);
        break;
      default:
        return false;
    }
    event.preventDefault();
    return true;
  };

  /** Who the message names: people picked whose "@Full Name" is still written. */
  const mentionsFor = (text: string): MessageMention[] => {
    const ids = mentionIdsFor(text, picked);
    return ids.flatMap((id) => {
      const candidate = picked.find((entry) => entry.id === id);
      return candidate ? [{ userId: id, name: candidate.name, isMe: false }] : [];
    });
  };

  return {
    isEnabled,
    isOpen,
    suggestions,
    activeIndex,
    listboxId,
    optionId,
    /** Props for the message box: combobox semantics while mentions are on. */
    inputProps: isEnabled
      ? {
          role: 'combobox' as const,
          'aria-autocomplete': 'list' as const,
          'aria-expanded': isOpen,
          'aria-controls': isOpen ? listboxId : undefined,
          'aria-activedescendant': isOpen ? optionId(activeIndex) : undefined,
        }
      : {},
    track,
    close: () => setCaret(null),
    pick,
    hover: (index: number) => setActive({ key, index }),
    onKeyDown,
    mentionsFor,
    /** After sending: nobody is picked any more. */
    reset: () => setPicked([]),
  };
}
