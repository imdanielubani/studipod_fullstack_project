import type { Ref } from 'react';

import { cn } from '@/lib/utilities/cn';

import { Flag } from './flag';
import { RadioDot } from './radio-dot';

type CountryTileProps = {
  code: string;
  name: string;
  /** Radio group name shared by the tiles. */
  groupName: string;
  checked: boolean;
  onChoose: (code: string) => void;
  /** Hidden on phones (the six-tile default grid), unless chosen. */
  isPhoneHidden?: boolean;
  /** Appended through search: rises in when it arrives. */
  isAppended?: boolean;
  inputRef?: Ref<HTMLInputElement>;
};

/**
 * Country tile (design "Chip"): radio, flag and name in a 48px tile. One tile is chosen. Selected turns
 * brand-soft with a 2px blue border; the second pixel is an inset shadow so the content
 * never moves. Colours and borders ease over 150ms.
 */
export function CountryTile({
  code,
  name,
  groupName,
  checked,
  onChoose,
  isPhoneHidden = false,
  isAppended = false,
  inputRef,
}: CountryTileProps) {
  return (
    <label
      className={cn(
        'flex h-12 min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2 md:gap-2 md:px-3',
        'transition-[background-color,border-color,box-shadow] duration-150 ease-out',
        checked
          ? 'border-focus bg-brand-soft shadow-[inset_0_0_0_1px_var(--color-border-focus)] has-focus-visible:shadow-[inset_0_0_0_1px_var(--color-border-focus),var(--shadow-focus)]'
          : 'border-line bg-surface hover:border-line-strong hover:bg-canvas has-focus-visible:shadow-focus',
        isPhoneHidden && !checked && 'hidden md:flex',
        isAppended && 'animate-enter',
      )}
    >
      <input
        ref={inputRef}
        type="radio"
        name={groupName}
        value={code}
        checked={checked}
        onChange={() => onChoose(code)}
        className="sr-only"
      />
      <RadioDot checked={checked} />
      <Flag code={code} className="h-3.5 w-5 md:h-4 md:w-6" />
      <span className="min-w-0 flex-1 truncate text-body-sm font-medium text-fg">{name}</span>
    </label>
  );
}
