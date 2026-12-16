import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  COLLAPSED_COUNT,
  CollapsibleList,
  PAGE_COUNT,
  collapseItems,
  isCollapsible,
  nextShownCount,
} from './collapsible-list';

const numbers = (count: number) => Array.from({ length: count }, (_, index) => `Exam ${index + 1}`);

// Rendering long lists can be slow on a busy machine.
vi.setConfig({ testTimeout: 15_000 });

describe('collapseItems', () => {
  it('shows short lists in full', () => {
    expect(collapseItems(numbers(3), COLLAPSED_COUNT)).toEqual({
      visible: numbers(3),
      hiddenCount: 0,
    });
  });

  it('never hides a single item behind the toggle', () => {
    const items = numbers(COLLAPSED_COUNT + 1);
    expect(collapseItems(items, COLLAPSED_COUNT).hiddenCount).toBe(0);
    expect(isCollapsible(items.length)).toBe(false);
  });

  it('shows the first items of a long list until expanded', () => {
    const items = numbers(100);
    const collapsed = collapseItems(items, COLLAPSED_COUNT);
    expect(collapsed.visible).toEqual(items.slice(0, COLLAPSED_COUNT));
    expect(collapsed.hiddenCount).toBe(100 - COLLAPSED_COUNT);
    expect(collapseItems(items, 100).visible).toBe(items);
    expect(collapseItems(items, 0, 10).visible).toHaveLength(10);
  });

  it('opens very long lists a page at a time, never past the end', () => {
    expect(nextShownCount(COLLAPSED_COUNT, 1000)).toBe(COLLAPSED_COUNT + PAGE_COUNT);
    expect(nextShownCount(COLLAPSED_COUNT, 37)).toBe(37);
    expect(nextShownCount(990, 1000)).toBe(1000);
  });
});

describe('CollapsibleList', () => {
  it('expands a long list with "Show all" and collapses it again', () => {
    render(
      <CollapsibleList
        items={numbers(37)}
        itemKey={(item) => item}
        renderItem={(item) => item}
        label="Their exams"
        layout="wrap"
      />,
    );
    const list = screen.getByRole('list', { name: 'Their exams' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(COLLAPSED_COUNT);

    const toggle = screen.getByRole('button', { name: 'Show all 37' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls', list.id);
    fireEvent.click(toggle);
    expect(within(list).getAllByRole('listitem')).toHaveLength(37);
    expect(screen.getByRole('button', { name: 'Show fewer' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Show fewer' }));
    expect(within(list).getAllByRole('listitem')).toHaveLength(COLLAPSED_COUNT);
  });

  it('opens 1,000 items 50 at a time and never renders them all at once', () => {
    render(
      <CollapsibleList
        items={numbers(1000)}
        itemKey={(item) => item}
        renderItem={(item) => item}
        label="Their exams"
      />,
    );
    const list = screen.getByRole('list', { name: 'Their exams' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(COLLAPSED_COUNT);
    expect(screen.getByText('Showing 8 of 1,000')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Show 50 more' }));
    expect(within(list).getAllByRole('listitem')).toHaveLength(COLLAPSED_COUNT + PAGE_COUNT);
    expect(screen.getByText('Showing 58 of 1,000')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Show fewer' }));
    expect(within(list).getAllByRole('listitem')).toHaveLength(COLLAPSED_COUNT);
  });

  it('has no toggle for a short list', () => {
    render(
      <CollapsibleList
        items={numbers(2)}
        itemKey={(item) => item}
        renderItem={(item) => item}
        label="Their exams"
      />,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
