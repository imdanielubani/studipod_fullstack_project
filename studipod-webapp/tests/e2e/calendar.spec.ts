import { expect, test, type Page } from '@playwright/test';

/**
 * Calendar, end to end: open it, move between views, open a session, cancel it, and connect
 * Google Calendar. Runs on desktop and on a phone (see playwright.config.ts).
 *
 * The app's pages sit behind sign-in, so this needs a server with the local mock sign-in
 * (NEXT_PUBLIC_AUTH_MOCK=true, development only) and its test account in E2E_EMAIL and
 * E2E_PASSWORD. Without them the spec is skipped. For example:
 *   PLAYWRIGHT_BASE_URL=http://localhost:3000 E2E_EMAIL=... E2E_PASSWORD=... pnpm test:e2e calendar
 */
const EMAIL = process.env.E2E_EMAIL;
const PASSWORD = process.env.E2E_PASSWORD;

/** The time the sample sessions were written for: Thursday 26 November 2026, 16:45. */
const SAMPLE_NOW = new Date(2026, 10, 26, 16, 45);

test.skip(!EMAIL || !PASSWORD, 'Set E2E_EMAIL and E2E_PASSWORD for a mock sign-in server.');
// A development server compiles each page on its first visit.
test.setTimeout(120_000);

async function signIn(page: Page) {
  await page.goto('/login');
  // Wait for React to take over the form, so the details never go out as a plain page request.
  await page.waitForFunction(() => {
    const form = document.querySelector('form');
    return Boolean(form && Object.keys(form).some((key) => key.startsWith('__react')));
  });
  await page.getByLabel('Email').fill(EMAIL ?? '');
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD ?? '');
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.waitForURL(/\/(home|onboarding)/);
}

/** The view switch is a radio group drawn as labels; click the label as a person would. */
async function chooseView(page: Page, view: 'Day' | 'Week' | 'Month') {
  await page
    .getByRole('radiogroup', { name: 'Calendar view' })
    .getByText(view, { exact: true })
    .click();
}

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await page.clock.install({ time: SAMPLE_NOW });
});

test('desktop: views, a session’s details, cancelling and connecting Google', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The phone layout has its own journey below.');
  await page.goto('/calendar');

  await expect(page.getByRole('heading', { level: 1, name: 'Calendar' })).toBeVisible();
  await expect(page.getByText('23 – 29 November 2026')).toBeVisible();

  await chooseView(page, 'Month');
  await expect(page).toHaveURL(/view=month/);
  await chooseView(page, 'Week');

  const session = page.getByRole('button', { name: /^Pharmacology practice with Sarah Kelly/ });
  await session.click();
  const details = page.getByRole('dialog', { name: 'Pharmacology practice' });
  await expect(details.getByText('Today, Thu 26 Nov · 7:00 PM–8:00 PM')).toBeVisible();
  await expect(details.getByRole('button', { name: /Join · opens at 6:50 PM/ })).toBeDisabled();

  await details.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Cancel session' }).click();
  await expect(page.getByText('Session cancelled')).toBeVisible();
  await expect(
    page.getByRole('button', { name: /^Pharmacology with Sarah Kelly.*Cancelled/ }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Connect Google Calendar' }).click();
  const connect = page.getByRole('dialog', { name: 'Connect Google Calendar' });
  await connect.getByRole('switch', { name: 'Use my busy times to block availability' }).click();
  await connect.getByRole('button', { name: 'Continue with Google' }).click();
  await expect(page.getByText('Google Calendar connected')).toBeVisible();
  await expect(
    page.getByRole('img', { name: 'Busy in Google Calendar, 8:00 AM–5:30 PM' }),
  ).toBeVisible();
});

test('desktop: a free slot opens New session on that day and time', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Free slots are picked on the week grid.');
  await page.goto('/calendar');
  // Week view: 07:00 at the top, 60px an hour, so 19:00 is 720px down Friday's column.
  await page.getByTestId('day-2026-11-27').click({ position: { x: 20, y: 12 * 60 + 5 } });
  await expect(page).toHaveURL(/\/sessions\/new\?date=2026-11-27&start=19%3A00/);
});

test('phone: month agenda, a session in a sheet, and the day view', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'The desktop layout has its own journey above.');
  await page.goto('/calendar');

  await expect(page.getByRole('radio', { name: 'Month' })).toBeChecked();
  await expect(page.getByRole('heading', { name: 'Thursday 26 November' })).toBeVisible();

  await page
    .getByRole('button', { name: /^Pharmacology practice/ })
    .first()
    .click();
  const sheet = page.getByRole('dialog', { name: 'Pharmacology practice' });
  await expect(sheet).toBeVisible();
  // Sheets close with Escape (or a tap outside), as elsewhere in the app.
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  await chooseView(page, 'Day');
  await expect(page.getByRole('button', { name: 'Thursday 26 November' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByText('Tap a session for details.')).toBeVisible();
});
