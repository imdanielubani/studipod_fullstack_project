import { getRequestConfig } from 'next-intl/server';

import { DEFAULT_LOCALE, DEFAULT_TIME_ZONE } from './config';
import { messages } from './messages';

export default getRequestConfig(() => {
  const locale = DEFAULT_LOCALE;

  return {
    locale,
    timeZone: DEFAULT_TIME_ZONE,
    messages,
  };
});
