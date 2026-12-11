'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utilities/cn';

import type { SsoProvider } from '../api/contract';

type SsoButtonsProps = {
  onSelect: (provider: SsoProvider) => void;
  disabled?: boolean;
};

const PROVIDERS = [
  { id: 'google', mark: '/icons/brand/google.svg', label: 'continueWithGoogle' },
  { id: 'apple', mark: '/icons/brand/apple.svg', label: 'continueWithApple' },
] as const;

/**
 * Google and Apple buttons, stacked and labelled "Continue with Google" / "Continue with
 * Apple" on every screen size. Disabled: subtle fill, faded marks.
 */
export function SsoButtons({ onSelect, disabled = false }: SsoButtonsProps) {
  const t = useTranslations('Auth.Sso');

  return (
    <div className="flex flex-col gap-3">
      {PROVIDERS.map((provider) => (
        <button
          key={provider.id}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(provider.id)}
          className={cn(
            'flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-md border px-5 text-body-md font-medium transition-colors md:h-11',
            'focus-visible:shadow-focus focus-visible:outline-none',
            'border-line-strong bg-surface text-fg hover:bg-action-secondary-hover',
            'disabled:cursor-not-allowed disabled:border-line disabled:bg-action-disabled disabled:text-fg-disabled',
          )}
        >
          <Image
            src={provider.mark}
            alt=""
            width={18}
            height={18}
            unoptimized
            className={cn('size-[18px]', disabled && 'opacity-40')}
          />
          <span>{t(provider.label)}</span>
        </button>
      ))}
    </div>
  );
}

/** Replaces the form while the provider window is open (design "SSO / Connecting"). */
export function SsoConnecting({
  provider,
  onCancel,
}: {
  provider: SsoProvider;
  onCancel: () => void;
}) {
  const t = useTranslations('Auth.Sso');
  const name = t(provider);

  return (
    <div role="status" className="flex flex-col items-center gap-5 text-center">
      <Image
        src="/icons/ui/spinner-72-brand-tile.svg"
        alt=""
        width={72}
        height={72}
        unoptimized
        className="size-[72px] animate-spin [animation-duration:1.2s] motion-reduce:animate-none"
      />
      <h1 className="text-h2 font-semibold text-fg md:text-h1 md:font-bold">
        {t('connectingTitle', { provider: name })}
      </h1>
      <p className="text-body-md text-fg-secondary">
        {provider === 'google' ? t('connectingBodyGoogle') : t('connectingBodyApple')}
      </p>
      <button
        type="button"
        onClick={onCancel}
        className="h-12 cursor-pointer rounded-md border border-line-strong bg-surface px-5 text-body-md font-medium text-fg hover:bg-action-secondary-hover focus-visible:shadow-focus focus-visible:outline-none md:h-11"
      >
        {t('cancel')}
      </button>
      <p className="text-caption text-fg-tertiary">{t('popupBlocked')}</p>
    </div>
  );
}
