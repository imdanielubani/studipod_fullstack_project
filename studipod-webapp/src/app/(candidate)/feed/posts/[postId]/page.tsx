import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { PostPage } from '@/features/feed/components/post/post-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Feed.Viewer');
  return { title: t('pageTitle') };
}

type PostRouteProps = {
  params: Promise<{ postId: string }>;
  searchParams: Promise<{ comment?: string | string[] }>;
};

/**
 * A single post (design 20B section 7), where links copied from Share open. Notifications
 * about a comment add `?comment=<id>`: the page scrolls to that comment and highlights it.
 */
export default async function PostRoute({ params, searchParams }: PostRouteProps) {
  const { postId } = await params;
  const { comment } = await searchParams;
  return (
    <PageTransition>
      <PostPage
        key={postId}
        postId={decodeURIComponent(postId)}
        focusCommentId={typeof comment === 'string' ? comment : undefined}
      />
    </PageTransition>
  );
}
