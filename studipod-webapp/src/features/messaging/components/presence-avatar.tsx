import { Avatar, type AvatarTone } from '@/features/app-shell/components/avatar';
import { cn } from '@/lib/utilities/cn';

import type { PresenceState } from '../lib/sample-messages';

type AvatarSize = 28 | 36 | 40 | 44;

/** The dot grows with the avatar, so it reads at a glance on every screen. */
const DOT_SIZES: Record<AvatarSize, string> = {
  28: 'size-2.5',
  36: 'size-3',
  40: 'size-3',
  44: 'size-3.5',
};

type PresenceAvatarProps = {
  initials: string;
  tone: AvatarTone;
  /** Their profile photo; the initials show when there is none or it fails to load. */
  photoUrl?: string | null;
  size: AvatarSize;
  /** Online (green), offline (hollow grey) or null for no dot (groups, hidden or blocked). */
  presence: PresenceState;
  className?: string;
};

/**
 * A person's avatar with their online dot on its lower right edge, ringed in the surface
 * colour so it stands off any avatar tone. Decorative: rows say "Online", "Last seen …" or "Offline" in their label.
 * The dot fades in, and swaps colour gently when someone comes online or leaves.
 */
export function PresenceAvatar({
  initials,
  tone,
  photoUrl,
  size,
  presence,
  className,
}: PresenceAvatarProps) {
  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      <Avatar initials={initials} tone={tone} photoUrl={photoUrl} size={size} />
      {presence ? (
        <span
          aria-hidden
          data-presence={presence}
          className={cn(
            'absolute right-0 bottom-0 animate-fade-in rounded-full ring-2 ring-surface',
            'transition-colors duration-300 ease-out motion-reduce:transition-none',
            DOT_SIZES[size],
            // Offline is a hollow ring, so the two never differ by colour alone.
            presence === 'online' ? 'bg-success-fg' : 'border-2 border-line-strong bg-surface',
          )}
        />
      ) : null}
    </span>
  );
}
