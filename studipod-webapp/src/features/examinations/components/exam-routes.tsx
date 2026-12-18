'use client';

import { useRouteSearchParams } from '@/hooks/use-route-search-params';

import { parseParam, parseQuery } from '../lib/directory-filters';
import { parseDetailTab } from '../lib/exam-detail-tabs';
import { ExamDirectory } from './directory/exam-directory';
import { MyExamPage } from './exam-detail';

/** `/exams?q=&category=&country=`, read in the browser so the page is static. */
export function ExamDirectoryRoute() {
  const { q, category, country } = useRouteSearchParams();
  const params = {
    query: parseQuery(q),
    category: parseParam(category),
    country: parseParam(country),
  };
  return (
    // Keyed so a navigation to other filters starts afresh. Typing and choosing filters only
    // replace the address in place, which keeps the page as it is.
    <ExamDirectory
      key={`${params.query}|${params.category ?? ''}|${params.country ?? ''}`}
      params={params}
    />
  );
}

/** `/my-exams/:id?tab=`: the tab is read in the browser. */
export function MyExamRoute({ examId }: { examId: string }) {
  const { tab } = useRouteSearchParams();
  return <MyExamPage examId={examId} initialTab={parseDetailTab(tab)} />;
}
