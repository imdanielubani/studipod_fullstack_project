import Link from 'next/link';
import type { Route } from 'next';
import { Fragment, useMemo, type ReactNode } from 'react';

import { cn } from '@/lib/utilities/cn';

import { parseMarkdown, type MarkdownBlock, type MarkdownInline } from '../lib/markdown';

const LINK = 'font-medium text-link underline-offset-2 hover:underline';

function Inline({ parts }: { parts: readonly MarkdownInline[] }): ReactNode {
  return parts.map((part, index) => {
    switch (part.type) {
      case 'text':
        return <Fragment key={index}>{part.value}</Fragment>;
      case 'strong':
        return (
          <strong key={index} className="font-semibold text-fg">
            <Inline parts={part.children} />
          </strong>
        );
      case 'em':
        return (
          <em key={index}>
            <Inline parts={part.children} />
          </em>
        );
      case 'code':
        return (
          <code key={index} className="rounded bg-canvas px-1 py-0.5 text-body-sm">
            {part.value}
          </code>
        );
      case 'link':
        return part.href.startsWith('/') ? (
          <Link key={index} href={part.href as Route} className={LINK}>
            <Inline parts={part.children} />
          </Link>
        ) : (
          <a
            key={index}
            href={part.href}
            className={LINK}
            {...(/^https?:/i.test(part.href)
              ? { target: '_blank', rel: 'noopener noreferrer' }
              : {})}
          >
            <Inline parts={part.children} />
          </a>
        );
    }
  });
}

function Block({ block }: { block: MarkdownBlock }) {
  switch (block.type) {
    case 'heading':
      return block.level <= 2 ? (
        <h3 className="pt-1 text-h4 font-semibold text-fg">
          <Inline parts={block.children} />
        </h3>
      ) : (
        <h4 className="text-body-md font-semibold text-fg">
          <Inline parts={block.children} />
        </h4>
      );
    case 'paragraph':
      return (
        <p>
          <Inline parts={block.children} />
        </p>
      );
    case 'quote':
      return (
        <blockquote className="border-l-2 border-line pl-3">
          <Inline parts={block.children} />
        </blockquote>
      );
    case 'rule':
      return <hr className="border-line" />;
    case 'list': {
      const items = block.items.map((item, index) => (
        <li key={index}>
          <Inline parts={item} />
        </li>
      ));
      return block.ordered ? (
        <ol start={block.start} className="flex list-decimal flex-col gap-1.5 pl-5">
          {items}
        </ol>
      ) : (
        <ul className="flex list-disc flex-col gap-1.5 pl-5">{items}</ul>
      );
    }
  }
}

/**
 * A legal document's Markdown as page content. Built from React elements only (never HTML
 * strings), so markup in the text is shown as text and can't run.
 */
export function LegalMarkdown({ source, className }: { source: string; className?: string }) {
  const blocks = useMemo(() => parseMarkdown(source), [source]);
  return (
    <div className={cn('flex flex-col gap-3 text-body-md text-fg-secondary', className)}>
      {blocks.map((block, index) => (
        <Block key={index} block={block} />
      ))}
    </div>
  );
}
