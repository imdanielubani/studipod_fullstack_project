import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { CalendarPage } from '@/features/calendar/components/calendar-page';
import {
  initialDateFor,
  parseCalendarDate,
  parseCalendarPreview,
  parseCalendarView,
} from '@/features/calendar/lib/sample-calendar';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Calendar');
  return { title: t('metaTitle') };
}

type CalendarRouteProps = {
  searchParams: Promise<{
    preview?: string | string[];
    view?: string | string[];
    date?: string | string[];
  }>;
};

export default async function CalendarRoute({ searchParams }: CalendarRouteProps) {
  const { preview, view, date } = await searchParams;
  const state = parseCalendarPreview(preview);
  return (
    <PageTransition>
      {/* Keyed so a navigation to another ?preview= starts afresh. */}
      <CalendarPage
        key={state}
        preview={state}
        initialView={parseCalendarView(view)}
        initialDate={initialDateFor(state, parseCalendarDate(date))}
      />
    </PageTransition>
  );
}
