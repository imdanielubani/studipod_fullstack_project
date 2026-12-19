'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { ActionMenu, type MenuItem } from '@/features/feed/components/post/action-menu';
import { useFeedUi } from '@/features/feed/lib/feed-ui-store';
import { useStoryUi } from '@/features/feed/lib/story-ui-store';
import { cn } from '@/lib/utilities/cn';

/**
 * The + on your own profile: a small menu with Create post, Create reel and Add to your story,
 * which open the Feed's composers (and New story) right here. A dropdown on tablet and desktop, a bottom sheet on phones.
 */
export function CreateButton({ className }: { className?: string }) {
  const t = useTranslations('Profile.create');
  const openOverlay = useFeedUi((state) => state.open);
  const openStoryCreate = useStoryUi((state) => state.openCreate);
  // The + that opened the menu, so it drops down from it; null while closed.
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const items: readonly MenuItem[] = [
    {
      id: 'post',
      label: t('post'),
      icon: 'image',
      onSelect: () => openOverlay({ kind: 'composer', mode: 'post' }),
    },
    {
      id: 'reel',
      label: t('reel'),
      icon: 'video',
      onSelect: () => openOverlay({ kind: 'composer', mode: 'reel' }),
    },
    {
      id: 'story',
      label: t('story'),
      icon: 'story',
      onSelect: openStoryCreate,
    },
  ];
  return (
    <>
      <button
        type="button"
        aria-label={t('label')}
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        onClick={(event) => setAnchor(event.currentTarget)}
        className={cn('cursor-pointer', className)}
      >
        <ShellIcon name="plus" size={20} />
      </button>
      <ActionMenu
        open={anchor !== null}
        label={t('label')}
        items={items}
        anchor={anchor}
        onClose={() => setAnchor(null)}
      />
    </>
  );
}
