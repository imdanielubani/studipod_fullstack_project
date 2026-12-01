import { expect, test } from '@playwright/test';

import { MOCK, signInAsAdmin } from './support/auth';

test.describe('My profile', () => {
  test('edits personal details and confirms the save', async ({ page }) => {
    await signInAsAdmin(page);
    await page.goto('/profile');

    await expect(page.getByRole('heading', { level: 1, name: 'My profile' })).toBeVisible();
    const summary = page.getByRole('complementary', { name: 'Your account' });
    await expect(summary.getByText('adm_01HV3QK9')).toBeVisible();
    await expect(summary.getByText('West Africa Time (UTC+1)')).toBeVisible();

    const displayName = page.getByLabel('Display name');
    await expect(displayName).toHaveValue('Daniel U.');
    await displayName.fill('D');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('We couldn’t save your profile')).toBeVisible();
    await expect(page.getByText('Use at least 2 characters.')).toBeVisible();

    await displayName.fill('Dan U.');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Profile updated')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Saved' })).toBeDisabled();
  });

  test('switches to Security with the tabs', async ({ page }) => {
    await signInAsAdmin(page);
    await page.goto('/profile');
    await page
      .getByRole('navigation', { name: 'Account' })
      .getByRole('link', { name: 'Security' })
      .click();
    await expect(page).toHaveURL(/\/profile\/security$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Security' })).toBeVisible();
  });
});

test.describe('Security', () => {
  test('changes the password and signs out the other sessions', async ({ page }) => {
    await signInAsAdmin(page);
    await page.goto('/profile/security');

    const devices = page.getByRole('list', { name: 'Signed-in devices' });
    await expect(devices.getByRole('listitem')).toHaveCount(3);

    await page.getByRole('button', { name: 'Change password' }).click();
    const dialog = page.getByRole('dialog', { name: 'Change password' });
    await dialog.getByLabel('Current password').fill('not-my-password');
    await dialog.getByLabel('New password', { exact: true }).fill('Calm river at dawn!');
    await dialog.getByLabel('Confirm new password').fill('Calm river at dawn!');
    await dialog.getByRole('button', { name: 'Update password' }).click();
    await expect(
      dialog.getByText('Current password is incorrect. 3 attempts left before a 15-minute lock.'),
    ).toBeVisible();

    await dialog.getByLabel('Current password').fill(MOCK.password);
    await dialog.getByRole('button', { name: 'Update password' }).click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByText('2 other sessions were signed out for your security.'),
    ).toBeVisible();
    await expect(devices.getByRole('listitem')).toHaveCount(1);
    await expect(
      page.getByText('Changed just now · your other sessions were signed out'),
    ).toBeVisible();
  });
});

test.describe('responsive account pages @mobile', () => {
  test('stacks My profile on a phone: tabs, summary, then the form', async ({ page }) => {
    await signInAsAdmin(page);
    await page.goto('/profile');
    await expect(page.getByLabel('Display name')).toHaveValue('Daniel U.');

    const tabs = await page.getByRole('navigation', { name: 'Account' }).boundingBox();
    const summary = await page.getByRole('complementary', { name: 'Your account' }).boundingBox();
    const form = await page.getByRole('heading', { name: 'Personal details' }).boundingBox();
    expect(tabs && summary && form).toBeTruthy();
    expect(tabs!.y).toBeLessThan(summary!.y);
    expect(summary!.y).toBeLessThan(form!.y);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
  });

  test('puts the summary last on Security and opens Change password as a bottom sheet', async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await page.goto('/profile/security');
    await expect(page.getByRole('list', { name: 'Sign-in activity' })).toBeVisible();

    const activity = await page.getByRole('list', { name: 'Sign-in activity' }).boundingBox();
    const summary = await page.getByRole('complementary', { name: 'Your account' }).boundingBox();
    expect(activity!.y).toBeLessThan(summary!.y);

    await page.getByRole('button', { name: 'Change password' }).click();
    // Measure once the opening animation has finished.
    await page.waitForFunction(() => document.getAnimations().length === 0);
    const sheet = await page.getByRole('dialog', { name: 'Change password' }).boundingBox();
    const viewport = page.viewportSize()!;
    expect(Math.round(sheet!.width)).toBe(viewport.width);
    expect(Math.round(sheet!.y + sheet!.height)).toBe(viewport.height);
  });
});

test.describe('responsive account pages on a tablet', () => {
  test.use({ viewport: { width: 834, height: 1194 } });

  test('uses one column with the collapsed sidebar', async ({ page }) => {
    await signInAsAdmin(page);
    await page.goto('/profile');
    await expect(page.getByLabel('Display name')).toHaveValue('Daniel U.');

    await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible();
    const summary = await page.getByRole('complementary', { name: 'Your account' }).boundingBox();
    const form = await page.getByRole('heading', { name: 'Personal details' }).boundingBox();
    expect(summary!.y).toBeLessThan(form!.y);
    // Two fields per row from 640px, as in the tablet design.
    const first = await page.getByLabel('First name').boundingBox();
    const last = await page.getByLabel('Last name').boundingBox();
    expect(Math.round(first!.y)).toBe(Math.round(last!.y));
  });
});
