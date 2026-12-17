import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { PostPage } from '@/features/feed/components/post/post-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Feed.Viewer');
  return { title: t('pageTitle') };
}

type PostRouteProps = { params: Promise<{ postId: string }> };

/** A single post (design 20B section 7), where links copied from Share open. */
export default async function PostRoute({ params }: PostRouteProps) {
  const { postId } = await params;
  return (
    <PageTransition>
      <PostPage key={postId} postId={decodeURIComponent(postId)} />
    </PageTransition>
  );
}
