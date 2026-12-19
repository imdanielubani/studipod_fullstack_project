import type { Metadata, Viewport } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { Inter } from 'next/font/google';
import type { ReactNode } from 'react';

import { AppProviders } from '@/providers/app-providers';

import './globals.css';

/** --color-brand-dark: the splash and the browser/OS chrome share it. */
const BRAND_DARK = '#172554';

/** Self-hosted at build time by next/font: no request to Google at runtime. */
const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Metadata');
  const applicationName = t('applicationName');

  return {
    applicationName,
    title: { default: applicationName, template: `%s · ${applicationName}` },
    description: t('description'),
    manifest: '/manifest.json',
    appleWebApp: { capable: true, title: applicationName, statusBarStyle: 'default' },
    formatDetection: { telephone: false },
    icons: {
      icon: [
        { url: '/favicon.ico', sizes: '48x48' },
        { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
      apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  // The on-screen keyboard covers the page instead of shrinking it (already what iOS and
  // Chrome do), so full-screen views such as stories keep their size and inputs that should
  // sit on the keyboard follow window.visualViewport.
  interactiveWidget: 'resizes-visual',
  themeColor: BRAND_DARK,
};

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const locale = await getLocale();

  return (
    <html lang={locale} className={inter.variable}>
      <body>
        <NextIntlClientProvider>
          <AppProviders>{children}</AppProviders>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
