import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Messages');
  return { title: t('metaTitle') };
}

/** The list and the newest conversation are drawn by the Messages layout. */
export default function MessagesPage() {
  return null;
}
