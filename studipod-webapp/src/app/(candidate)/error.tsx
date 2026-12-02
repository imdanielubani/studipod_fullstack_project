'use client';

import { PageError } from '@/features/app-shell/components/page-states';

type ErrorProps = { error: Error & { digest?: string }; reset: () => void };

/** A page failed inside the shell: the message replaces only the content. Shows the digest only. */
export default function CandidateError({ error, reset }: ErrorProps) {
  return <PageError onRetry={reset} reference={error.digest} />;
}
