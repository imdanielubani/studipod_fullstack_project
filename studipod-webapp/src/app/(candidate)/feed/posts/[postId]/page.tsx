import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { PostRoute } from '@/features/feed/components/feed-routes';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Feed.Viewer');
  return { title: t('pageTitle') };
}

type PostRouteProps = { params: Promise<{ postId: string }> };

/**
 * A single post (design 20B section 7), where links copied from Share open. Notifications
 * about a comment add `?comment=<id>`: the page scrolls to that comment and highlights it.
 */
export default async function PostPageRoute({ params }: PostRouteProps) {
  const { postId } = await params;
  return (
    <PageTransition>
      <Suspense>
        <PostRoute key={postId} postId={decodeURIComponent(postId)} />
      </Suspense>
    </PageTransition>
  );
}
