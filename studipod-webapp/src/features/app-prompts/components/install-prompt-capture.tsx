'use client';

import { useEffect } from 'react';

import { captureInstallPrompt } from '../lib/install-state';

// Listen as soon as this client code loads: the browser may offer the prompt before React
// finishes hydrating, and the event is not sent again.
captureInstallPrompt();

/**
 * Mounted once at the app root (AppProviders): keeps the browser's install prompt for the
 * Install banner, and notes when StudiPod gets installed. Renders nothing.
 */
export function InstallPromptCapture() {
  useEffect(() => {
    captureInstallPrompt();
  }, []);
  return null;
}
