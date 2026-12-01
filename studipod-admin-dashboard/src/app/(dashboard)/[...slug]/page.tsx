import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { catchAllAddresses, findNavPageByHref } from '@/config/navigation';
import { NavDestinationPage } from '@/features/authentication/components/console-pages';

/**
 * Every sidebar destination that has no dedicated screen yet.
 * The addresses are fixed and generated at build time; any other address is a
 * real 404 (dynamicParams = false). When a dedicated page is added, mark its
 * navigation entry with hasDedicatedPage so this route stops generating it.
 */
export const dynamicParams = false;

export function generateStaticParams(): Array<{ slug: string[] }> {
  return catchAllAddresses().map((href) => ({ slug: href.slice(1).split('/') }));
}

type Destination = { title: string; groupLabel: string; groupHref: string; permission: string };

function resolve(slug: ReadonlyArray<string>): Destination | null {
  const location = findNavPageByHref(`/${slug.join('/')}`);
  if (!location) return null;
  return {
    title: location.page.label,
    groupLabel: location.group.label,
    groupHref: location.group.pages[0]?.href ?? location.page.href,
    permission: location.page.permission,
  };
}

export async function generateMetadata({ params }: PageProps<'/[...slug]'>): Promise<Metadata> {
  const { slug } = await params;
  const destination = resolve(slug);
  return { title: destination?.title ?? 'Page not found' };
}

export default async function ConsoleDestinationPage({ params }: PageProps<'/[...slug]'>) {
  const { slug } = await params;
  const destination = resolve(slug);
  if (!destination) notFound();

  return (
    <NavDestinationPage
      title={destination.title}
      groupLabel={destination.groupLabel}
      groupHref={destination.groupHref}
      permission={destination.permission}
    />
  );
}
