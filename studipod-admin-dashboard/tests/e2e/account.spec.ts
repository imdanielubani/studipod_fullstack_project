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
