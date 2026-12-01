import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * tailwind-merge only knows Tailwind's default scale. Registering the design system's type
 * scale and shadows (globals.css) stops it treating `text-body-md` as a colour that
 * conflicts with `text-fg`, which would silently drop the font size.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        'display-xl',
        'display-lg',
        'h1',
        'h2',
        'h3',
        'h4',
        'body-lg',
        'body-md',
        'body-sm',
        'caption',
      ],
      shadow: [
        'elevation-xs',
        'elevation-sm',
        'elevation-md',
        'elevation-lg',
        'elevation-xl',
        'focus',
        'focus-danger',
      ],
    },
  },
});

/** Merges conditional class names and resolves conflicting Tailwind utilities. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
