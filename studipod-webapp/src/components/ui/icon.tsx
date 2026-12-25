import type { CSSProperties } from 'react';

import { cn } from '@/lib/utilities/cn';

/** Icons of the app shell set (24 grid, 1.75 stroke), served from `public/icons/shell`. */
export const SHELL_ICONS = [
  'alert',
  'audience-everyone',
  'audience-exam',
  'ban',
  'bell',
  'book',
  'bookmark',
  'bookmark-filled',
  'calendar',
  'card',
  'check',
  'check-circle',
  'chev',
  'chev-left',
  'chev-right',
  'clock',
  'comment',
  'download',
  'eye-off',
  'feed',
  'file',
  'file-pdf',
  'file-slides',
  'file-word',
  'flag',
  'folder',
  'globe',
  'grid',
  'groups',
  'heart',
  'heart-filled',
  'help',
  'home',
  'image',
  'info',
  'layers',
  'link',
  'lock',
  'logout',
  'mail',
  'map-pin',
  'megaphone',
  'menu',
  'message',
  'more',
  'paperclip',
  'pencil',
  'plus',
  'plus-square',
  'refresh',
  'reply',
  'search',
  'search-user',
  'send',
  'settings',
  'share',
  'shield',
  'sidebar',
  'sparkle',
  'story',
  'trash',
  'user',
  'users',
  'video',
  'volume',
  'volume-off',
  'wifi-off',
  'x',
] as const;

export type ShellIconName = (typeof SHELL_ICONS)[number];

type ShellIconProps = {
  name: ShellIconName;
  /**
   * Rendered size in px; the stroke stays 1.75px at every size, as in the design. A
   * responsive size can override it with a class such as `md:size-4`.
   */
  size: number;
  className?: string;
};

/**
 * One shell icon, painted in the current text colour so states can recolour it
 * (`text-icon`, `text-icon-strong`, `text-icon-brand`…). The SVG file is used as a mask, so
 * the artwork itself is never redrawn. Decorative: the control around it carries the name.
 */
export function ShellIcon({ name, size, className }: ShellIconProps) {
  const url = `url(/icons/shell/${name}.svg)`;
  const style = {
    '--icon-size': `${size}px`,
    maskImage: url,
    WebkitMaskImage: url,
  } as CSSProperties;
  return (
    <span
      aria-hidden
      data-icon={name}
      style={style}
      className={cn(
        'inline-block size-(--icon-size) shrink-0 bg-current mask-contain mask-center mask-no-repeat',
        className,
      )}
    />
  );
}
