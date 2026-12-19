import { render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';

import { PageIntro, PageIntroIcon } from '@/components/layout/page-intro';

describe('PageIntro', () => {
  it('gives the page a single h1 with its title and description', () => {
    render(<PageIntro title="Groups" description="Study with people sitting the same exam." />);

    const headings = screen.getAllByRole('heading', { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]?.textContent).toBe('Groups');
    expect(screen.getByText('Study with people sitting the same exam.').tagName).toBe('P');
  });

  it('keeps the title for screen readers on phones, where the top bar shows it', () => {
    render(<PageIntro title="Sessions" />);

    expect(screen.getByRole('heading', { level: 1 }).className).toContain('max-md:sr-only');
  });

  it('shows the page icon in a decorative tile', () => {
    const { container } = render(<PageIntro title="My examinations" icon="book" />);

    const tile = container.querySelector('[data-page-intro-icon]');
    expect(tile?.getAttribute('data-page-intro-icon')).toBe('book');
    expect(tile?.getAttribute('aria-hidden')).toBe('true');
    expect(tile?.querySelector('[data-icon="book"]')).not.toBeNull();
  });

  it('leaves the icon out when the page has none', () => {
    const { container } = render(<PageIntro title="Plan & billing" />);

    expect(container.querySelector('[data-page-intro-icon]')).toBeNull();
  });

  it('renders the actions and the eyebrow', () => {
    render(
      <PageIntro
        title="Groups"
        eyebrow={<span>Back to Settings</span>}
        actions={<button type="button">Create group</button>}
      />,
    );

    expect(screen.getByRole('button', { name: 'Create group' })).toBeTruthy();
    expect(screen.getByText('Back to Settings').parentElement?.className).toContain(
      'max-md:hidden',
    );
  });

  it('hides the actions on phones unless the page keeps them there', () => {
    const { rerender } = render(
      <PageIntro title="Groups" actions={<button type="button">Create group</button>} />,
    );
    const wrapperOf = () => screen.getByRole('button', { name: 'Create group' }).parentElement;
    expect(wrapperOf()?.className).toContain('max-md:hidden');

    rerender(
      <PageIntro
        title="Notifications"
        actions={<button type="button">Create group</button>}
        hasPhoneActions
      />,
    );
    expect(wrapperOf()?.className).not.toContain('max-md:hidden');
  });

  it('takes no room on phones unless it has something to show there', () => {
    const { container, rerender } = render(<PageIntro title="Groups" description="Long line" />);
    const header = () => container.querySelector('header');
    expect(header()?.className).toContain('max-md:contents');

    rerender(<PageIntro title="My examinations" description="Long" phoneDescription="Short" />);
    expect(header()?.className).not.toContain('max-md:contents');
    expect(screen.getByText('Short').className).toContain('md:hidden');
  });

  it('can keep the description itself on phones, written once', () => {
    const { container } = render(
      <PageIntro title="Notifications" description="2 unread." keepsDescriptionOnPhone />,
    );

    expect(screen.getAllByText('2 unread.')).toHaveLength(1);
    expect(screen.getByText('2 unread.').className).toContain('max-md:text-body-sm');
    expect(container.querySelector('header')?.className).not.toContain('max-md:contents');
  });

  it('lets the page move focus to its heading', () => {
    const ref = createRef<HTMLHeadingElement>();
    render(
      <PageIntro title="Exam directory" titleId="dir-title" titleRef={ref} isTitleFocusable />,
    );

    expect(ref.current?.id).toBe('dir-title');
    expect(ref.current?.getAttribute('tabindex')).toBe('-1');
    ref.current?.focus();
    expect(document.activeElement).toBe(ref.current);
  });

  it('rises into place without fading, and not at all with reduced motion', () => {
    render(<PageIntro title="Feed" description="Posts from your partners" />);

    const title = screen.getByRole('heading', { level: 1 });
    expect(title.className).toContain('animate-rise');
    expect(title.className).toContain('motion-reduce:animate-none');
    expect(title.className).not.toMatch(/fade/);
    expect(screen.getByText('Posts from your partners').className).toContain(
      '[animation-delay:40ms]',
    );
  });
});

describe('PageIntroIcon', () => {
  it('draws the named icon', () => {
    const { container } = render(<PageIntroIcon icon="calendar" />);

    expect(container.querySelector('[data-icon="calendar"]')).not.toBeNull();
  });
});
