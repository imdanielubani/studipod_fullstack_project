'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';

import { formatDay } from '../../lib/sample-settings';
import { Note } from '../settings-ui';

type RecoveryCodesPanelProps = {
  codes: readonly string[];
  generatedAt: string;
  email: string;
  onDone: () => void;
};

/** Copies text; false where the browser has no clipboard (or refuses). */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (!navigator.clipboard) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Saves a plain-text file in the browser (nothing is uploaded). */
function downloadText(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/**
 * The recovery codes, shown once (the API keeps only a hash of each): copy them, download them
 * as a .txt file, and say they are saved before Done works.
 */
export function RecoveryCodesPanel({ codes, generatedAt, email, onDone }: RecoveryCodesPanelProps) {
  const t = useTranslations('Settings.Security.RecoveryCodes');
  const listId = useId();
  const [isSaved, setIsSaved] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const date = formatDay(new Date(generatedAt), { withYear: true, withWeekday: false });
  const fileText = [t('fileHeading', { email }), t('fileNote', { date }), '', ...codes, ''].join(
    '\n',
  );

  return (
    <div className="flex animate-enter flex-col gap-4 md:gap-5">
      <Note tone="warning" icon="alert">
        {t('body')}
      </Note>
      <p id={listId} className="sr-only">
        {t('listLabel')}
      </p>
      <ul
        aria-labelledby={listId}
        className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl bg-subtle p-4 font-mono text-body-md text-fg"
      >
        {codes.map((code) => (
          <li key={code} className="tracking-wide">
            {code}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="md"
          className="gap-1.5"
          onClick={() => void copyText(codes.join('\n')).then(setIsCopied)}
        >
          <ShellIcon name={isCopied ? 'check' : 'file'} size={16} />
          {isCopied ? t('copied') : t('copy')}
        </Button>
        <Button
          variant="secondary"
          size="md"
          className="gap-1.5"
          onClick={() => downloadText(t('fileName'), fileText)}
        >
          <ShellIcon name="download" size={16} />
          {t('download')}
        </Button>
      </div>
      {isCopied ? (
        <span role="status" className="sr-only">
          {t('copied')}
        </span>
      ) : null}
      <Checkbox
        label={t('saved')}
        checked={isSaved}
        onChange={(event) => setIsSaved(event.target.checked)}
      />
      <div className="flex justify-end">
        <Button size="md" disabled={!isSaved} onClick={onDone} className="max-md:h-11">
          {t('done')}
        </Button>
      </div>
    </div>
  );
}
