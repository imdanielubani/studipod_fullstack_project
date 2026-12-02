import { notFound } from 'next/navigation';

/**
 * Any other address renders the in-shell "Page not found", so links to screens that are not
 * built yet (Sessions, Calendar, Settings…) keep the navigation around them.
 */
export default function MissingPage() {
  notFound();
}
