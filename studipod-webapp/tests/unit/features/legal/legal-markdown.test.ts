import { describe, expect, it } from 'vitest';

import {
  parseInline,
  parseMarkdown,
  plainText,
  safeHref,
  type MarkdownBlock,
} from '@/features/legal/lib/markdown';

function blockOf<T extends MarkdownBlock['type']>(block: MarkdownBlock | undefined, type: T) {
  if (block?.type !== type) throw new Error(`Expected a ${type} block`);
  return block as Extract<MarkdownBlock, { type: T }>;
}

describe('parseMarkdown', () => {
  it('reads headings, paragraphs, lists, quotes and rules', () => {
    const blocks = parseMarkdown(
      [
        '## 1. Who we are',
        '',
        'StudiPod helps',
        'candidates.',
        '',
        '- One',
        '- Two',
        '  continued',
        '',
        '3. Third',
        '4. Fourth',
        '',
        '> Quoted',
        '',
        '***',
      ].join('\r\n'),
    );
    expect(blocks.map((block) => block.type)).toEqual([
      'heading',
      'paragraph',
      'list',
      'list',
      'quote',
      'rule',
    ]);
    expect(blocks[0]).toMatchObject({ level: 2 });
    expect(plainText(blockOf(blocks[1], 'paragraph').children)).toBe('StudiPod helps candidates.');
    const bullets = blockOf(blocks[2], 'list');
    expect(bullets.ordered).toBe(false);
    expect(bullets.items.map((item) => plainText(item))).toEqual(['One', 'Two continued']);
    expect(blocks[3]).toMatchObject({ ordered: true, start: 3 });
  });

  it('reads bold, italic, code and links, nested', () => {
    expect(parseInline('**Bold _and italic_** and `code`')).toEqual([
      {
        type: 'strong',
        children: [
          { type: 'text', value: 'Bold ' },
          { type: 'em', children: [{ type: 'text', value: 'and italic' }] },
        ],
      },
      { type: 'text', value: ' and ' },
      { type: 'code', value: 'code' },
    ]);
    expect(parseInline('Email [us](mailto:privacy@studipod.com).')).toEqual([
      { type: 'text', value: 'Email ' },
      {
        type: 'link',
        href: 'mailto:privacy@studipod.com',
        children: [{ type: 'text', value: 'us' }],
      },
      { type: 'text', value: '.' },
    ]);
  });

  it('leaves snake_case, lone stars and escapes as text', () => {
    expect(plainText(parseInline('a_b_c and 2 * 3 * 4'))).toBe('a_b_c and 2 * 3 * 4');
    expect(parseInline('\\*not italic\\*')).toEqual([{ type: 'text', value: '*not italic*' }]);
  });

  it('keeps unsafe links as plain words', () => {
    expect(parseInline('[click](javascript:alert(1))')).toEqual([
      { type: 'text', value: 'click' },
      { type: 'text', value: ')' },
    ]);
    expect(safeHref('https://studipod.com/help')).toBe('https://studipod.com/help');
    expect(safeHref('/settings/terms/privacy')).toBe('/settings/terms/privacy');
    expect(safeHref('#section')).toBe('#section');
    expect(safeHref('//evil.example')).toBeNull();
    expect(safeHref('data:text/html,hi')).toBeNull();
    expect(safeHref('JAVASCRIPT:alert(1)')).toBeNull();
    expect(safeHref('https://a b')).toBeNull();
  });

  it('treats HTML as text', () => {
    const blocks = parseMarkdown('<script>alert(1)</script>');
    expect(blocks).toEqual([
      { type: 'paragraph', children: [{ type: 'text', value: '<script>alert(1)</script>' }] },
    ]);
  });
});
