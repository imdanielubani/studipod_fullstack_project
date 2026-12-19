import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { TicketPage } from '@/features/settings/components/help/tickets/ticket-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Help.Tickets');
  return { title: t('metaTitle') };
}

type TicketRouteProps = { params: Promise<{ ticketId: string }> };

/**
 * A support ticket's conversation. The `support.reply` notification and the reply email
 * open it, so the path must stay `/help/contact/tickets/<ticketId>`.
 */
export default async function TicketRoute({ params }: TicketRouteProps) {
  const { ticketId } = await params;
  const id = decodeURIComponent(ticketId);
  return (
    <PageTransition>
      <TicketPage key={id} ticketId={id} />
    </PageTransition>
  );
}
