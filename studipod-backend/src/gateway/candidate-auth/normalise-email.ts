/**
 * The one form an email is stored and compared in. Kept in its own file so services that
 * only need this (and sign in itself) don't import each other in a cycle.
 */
export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}
