import { vi } from 'vitest';

/** Toast calls, so tests can check what the administrator was told. */
export const toasts = {
  success: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  dismiss: vi.fn(),
};
