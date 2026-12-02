import { PageNotFound } from '@/features/app-shell/components/page-states';

/** Unknown candidate pages (and screens not built yet) show "Page not found" inside the shell. */
export default function CandidateNotFound() {
  return <PageNotFound />;
}
