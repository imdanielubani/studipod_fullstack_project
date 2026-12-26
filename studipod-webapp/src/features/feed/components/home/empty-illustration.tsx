import { useTranslations } from 'next-intl';

import { ShellIcon, type ShellIconName } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

export type EmptyKind =
  'posts' | 'following' | 'caughtUp' | 'exam' | 'comments' | 'share' | 'offline';

type Dot = { left: number; top: number; size: number };

type KindArt = {
  icon: ShellIconName;
  /** The soft circle behind the badge. */
  blob: string;
  /** Small floating dots around it. */
  dots?: readonly Dot[];
  dot?: string;
};

/** Shapes from the design's "Feed/Empty illustration" (240 × 168): a blob, a white badge, extras. */
const ART: Readonly<Record<EmptyKind, KindArt>> = {
  posts: { icon: 'feed', blob: 'bg-[#eff6ff]' },
  following: { icon: 'users', blob: 'bg-[#eff6ff]' },
  caughtUp: {
    icon: 'check-circle',
    blob: 'bg-[#f0fdf4]',
    dot: 'bg-[#bbf7d0]',
    dots: [
      { left: 30, top: 36, size: 10 },
      { left: 200, top: 40, size: 8 },
      { left: 190, top: 130, size: 12 },
      { left: 40, top: 130, size: 7 },
    ],
  },
  exam: { icon: 'book', blob: 'bg-[#eff6ff]' },
  comments: { icon: 'comment', blob: 'bg-[#eff6ff]' },
  share: { icon: 'send', blob: 'bg-[#eff6ff]' },
  offline: {
    icon: 'wifi-off',
    blob: 'bg-[#f1f5f9]',
    dot: 'bg-[#cbd5e1]',
    dots: [
      { left: 34, top: 40, size: 8 },
      { left: 196, top: 52, size: 10 },
      { left: 186, top: 128, size: 7 },
    ],
  },
};

/** Three plain partner faces around the badge ("Following"). */
const FOLLOWING_FACES = [
  { id: 'face-1', left: 18, top: 30, fill: 'bg-[#dbeafe] text-[#1d4ed8]' },
  { id: 'face-2', left: 188, top: 48, fill: 'bg-[#fce7f3] text-[#be185d]' },
  { id: 'face-3', left: 40, top: 124, fill: 'bg-[#dcfce7] text-[#15803d]' },
] as const;

/**
 * Feed/Empty illustration (design 541:10693): a 168px soft circle with an 88px white badge
 * holding the kind's icon, plus the small extras each kind has (floating dots, partner faces,
 * an "Add exam" pill, speech bubbles, empty seats). Built from shapes and the shell icons, so
 * it stays sharp at every size. Phones and desktop share the 240 × 168 frame.
 */
export function EmptyIllustration({ kind, className }: { kind: EmptyKind; className?: string }) {
  const t = useTranslations('Feed.Empty');
  const art = ART[kind];
  return (
    <div aria-hidden className={cn('relative h-[168px] w-[240px] shrink-0 animate-pop', className)}>
      <span className={cn('absolute top-0 left-9 size-[168px] rounded-full', art.blob)} />
      {art.dots?.map((dot) => (
        <span
          key={`${dot.left}-${dot.top}`}
          className={cn('absolute rounded-full', art.dot)}
          style={{ left: dot.left, top: dot.top, width: dot.size, height: dot.size }}
        />
      ))}
      <span className="absolute top-10 left-[76px] grid size-[88px] place-items-center rounded-full bg-white shadow-elevation-md">
        <ShellIcon
          name={art.icon}
          size={40}
          className={
            kind === 'caughtUp'
              ? 'text-icon-success'
              : kind === 'offline'
                ? 'text-icon-strong'
                : 'text-icon-brand'
          }
        />
      </span>
      {kind === 'following' ? (
        <>
          {FOLLOWING_FACES.map((face) => (
            <span key={face.id} className="absolute" style={{ left: face.left, top: face.top }}>
              <span
                className={cn(
                  'grid size-10 place-items-center rounded-full ring-2 ring-white',
                  face.fill,
                )}
              >
                <ShellIcon name="user" size={20} />
              </span>
            </span>
          ))}
          <span className="absolute top-[108px] left-[146px] grid size-7 place-items-center rounded-full bg-action-primary text-white ring-2 ring-white">
            <ShellIcon name="plus" size={16} />
          </span>
        </>
      ) : null}
      {kind === 'exam' ? (
        <span className="absolute top-[120px] left-[150px] flex h-6 items-center gap-1 rounded-full bg-white px-2.5 text-caption font-medium text-link shadow-elevation-sm">
          <ShellIcon name="plus" size={14} />
          {t('addExam')}
        </span>
      ) : null}
      {kind === 'comments' ? (
        <>
          <Bubble left={8} top={34} width={64} />
          <Bubble left={172} top={96} width={60} />
        </>
      ) : null}
      {kind === 'share' ? (
        <>
          <span className="absolute top-10 left-3.5 size-10 rounded-full border-2 border-dashed border-line-strong bg-white" />
          <span className="absolute top-[104px] left-[186px] size-10 rounded-full border-2 border-dashed border-line-strong bg-white" />
        </>
      ) : null}
    </div>
  );
}

function Bubble({ left, top, width }: { left: number; top: number; width: number }) {
  return (
    <span
      className="absolute flex h-7 items-center justify-center gap-[5px] rounded-full bg-white shadow-elevation-sm"
      style={{ left, top, width }}
    >
      {[0, 1, 2].map((index) => (
        <span key={index} className="size-[5px] rounded-full bg-[#cbd5e1]" />
      ))}
    </span>
  );
}
