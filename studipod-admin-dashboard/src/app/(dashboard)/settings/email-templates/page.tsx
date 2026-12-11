import type { Metadata } from 'next';
import { Suspense } from 'react';

import { EmailTemplatesPage } from '@/features/email-settings/components/templates-page';

export const metadata: Metadata = { title: 'Email templates' };

export default function EmailTemplatesRoute() {
  // The audience tab lives in the address (?audience=staff), read on the client.
  return (
    <Suspense>
      <EmailTemplatesPage />
    </Suspense>
  );
}
