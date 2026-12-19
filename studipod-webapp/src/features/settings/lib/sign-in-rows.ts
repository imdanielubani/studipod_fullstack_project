import type { SsoProvider } from '@/features/authentication/api/contract';

/** Row order in Connected accounts › Log-in methods. */
const ORDER: readonly SsoProvider[] = ['apple', 'google'];

/**
 * Which Google and Apple rows Connected accounts shows (the API's `providers`). Nothing
 * connected (an email and password account): both, each with Connect. Once one is
 * connected, only that one: someone who logs in with Google never sees Apple, and the
 * other way round. When both are connected (accounts from before this rule), both stay so
 * one can be disconnected.
 */
export function visibleSignInProviders(
  linked: readonly { readonly provider: SsoProvider }[],
): SsoProvider[] {
  if (linked.length === 0) return [...ORDER];
  return ORDER.filter((provider) => linked.some((entry) => entry.provider === provider));
}
