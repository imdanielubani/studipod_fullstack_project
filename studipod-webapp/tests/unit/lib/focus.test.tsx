import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { Dialog } from '@/components/ui/dialog';
import { OtpInput } from '@/components/ui/otp-input';
import {
  focusWithoutKeyboard,
  isTextEntry,
  isTouchScreen,
  raisesKeyboard,
} from '@/lib/utilities/focus';

function field(html: string): HTMLElement {
  document.body.innerHTML = html;
  return document.body.firstElementChild as HTMLElement;
}

describe('focus helpers', () => {
  it('tells text fields from controls that never bring up a keyboard', () => {
    expect(isTextEntry(field('<input type="text">'))).toBe(true);
    expect(isTextEntry(field('<input type="search">'))).toBe(true);
    expect(isTextEntry(field('<textarea></textarea>'))).toBe(true);
    expect(isTextEntry(field('<input type="radio">'))).toBe(false);
    expect(isTextEntry(field('<button>Send</button>'))).toBe(false);
    expect(isTextEntry(null)).toBe(false);
  });

  it('treats a coarse pointer as a touch screen', () => {
    expect(isTouchScreen()).toBe(false);
    globalThis.__touchScreen = true;
    expect(isTouchScreen()).toBe(true);
    expect(raisesKeyboard(field('<input>'))).toBe(true);
    expect(raisesKeyboard(field('<button>Go</button>'))).toBe(false);
  });

  it('focuses a field with a mouse and keyboard', () => {
    const input = field('<input type="text">');
    expect(focusWithoutKeyboard(input)).toBe(true);
    expect(document.activeElement).toBe(input);
  });

  it('leaves a field alone on a touch screen, unless it already has focus', () => {
    const input = field('<input type="text">');
    globalThis.__touchScreen = true;
    expect(focusWithoutKeyboard(input)).toBe(false);
    expect(document.activeElement).not.toBe(input);
    input.focus();
    expect(focusWithoutKeyboard(input)).toBe(true);
    expect(document.activeElement).toBe(input);
  });

  it('still focuses buttons on a touch screen', () => {
    const button = field('<button type="button">Close</button>');
    globalThis.__touchScreen = true;
    expect(focusWithoutKeyboard(button)).toBe(true);
    expect(document.activeElement).toBe(button);
  });
});

function SearchDialog() {
  const [open] = useState(true);
  return (
    <Dialog open={open} labelledBy="search-title">
      <h2 id="search-title">Find a partner</h2>
      <input aria-label="Search partners" data-autofocus />
      <button type="button">Close</button>
    </Dialog>
  );
}

describe('dialogs and the on-screen keyboard', () => {
  it('focuses the marked field with a mouse and keyboard', () => {
    render(<SearchDialog />);
    expect(document.activeElement).toBe(screen.getByLabelText('Search partners'));
  });

  it('focuses the dialog itself on a touch screen, not its text field', () => {
    globalThis.__touchScreen = true;
    render(<SearchDialog />);
    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Find a partner' }));
  });

  it('still focuses a marked button on a touch screen', () => {
    globalThis.__touchScreen = true;
    render(
      <Dialog open labelledBy="confirm-title">
        <h2 id="confirm-title">Leave the group?</h2>
        <button type="button" data-autofocus>
          Cancel
        </button>
      </Dialog>,
    );
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
  });
});

describe('the code boxes', () => {
  const renderCode = () =>
    render(
      <OtpInput
        value=""
        onChange={() => undefined}
        labelledBy="code"
        autoFocus
        cellLabel={(index, length) => `Digit ${index} of ${length}`}
      />,
    );

  it('focus the first box on arrival with a mouse and keyboard', () => {
    renderCode();
    expect(document.activeElement).toBe(screen.getByLabelText('Digit 1 of 6'));
  });

  it('wait for a tap on a touch screen', () => {
    globalThis.__touchScreen = true;
    renderCode();
    expect(document.activeElement).toBe(document.body);
  });
});
