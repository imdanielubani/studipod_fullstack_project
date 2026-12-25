import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { notify } from '@/components/ui/toast';
import { useSessionStore } from '@/features/authentication/session/session-store';
import { ApiError } from '@/services/http/api-error';

import type * as AccountApiModule from '../api';
import type { AccountApi } from '../api';
import { buildProfile, renderWithQueries } from '@tests/support/account/test-utils';
import { checkPhotoFile, ProfilePhoto } from './profile-photo';

const api = {
  uploadPhoto: vi.fn<AccountApi['uploadPhoto']>(),
  removePhoto: vi.fn<AccountApi['removePhoto']>(),
};
vi.mock('../api', async (importOriginal) => ({
  ...(await importOriginal<typeof AccountApiModule>()),
  loadAccountApi: () => Promise.resolve(api),
}));
vi.mock('@/components/ui/toast', () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() },
}));

const PHOTO_URL = 'https://media.studipod.test/admins/adm_1/photo-1.webp';

function photoFile(type = 'image/jpeg', size = 2048, name = 'me.jpg'): File {
  return new File([new Uint8Array(size)], name, { type });
}

function choose(file: File) {
  fireEvent.change(screen.getByLabelText('Profile photo file'), { target: { files: [file] } });
}

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  vi.mocked(notify.success).mockReset();
  vi.mocked(notify.error).mockReset();
  useSessionStore.setState({
    status: 'authenticated',
    administrator: {
      id: 'adm_1',
      email: 'daniel.ubani@studipod.com',
      firstName: 'Daniel',
      lastName: 'Ubani',
      photoUrl: null,
      roles: ['super-admin'],
      permissions: ['*'],
    },
  });
});

describe('checkPhotoFile', () => {
  it('accepts JPG, PNG and WebP up to 5 MB', () => {
    expect(checkPhotoFile(photoFile('image/jpeg'))).toBeNull();
    expect(checkPhotoFile(photoFile('image/png', 5 * 1024 * 1024))).toBeNull();
    expect(checkPhotoFile(photoFile('image/webp'))).toBeNull();
  });

  it('refuses other types and larger files', () => {
    expect(checkPhotoFile(photoFile('image/gif'))).toBe('Use a JPG, PNG or WebP image.');
    expect(checkPhotoFile(photoFile('image/svg+xml'))).toBe('Use a JPG, PNG or WebP image.');
    expect(checkPhotoFile(photoFile('image/png', 5 * 1024 * 1024 + 1))).toBe(
      'Choose a photo of 5 MB or less.',
    );
  });
});

describe('ProfilePhoto', () => {
  it('shows initials and an "Add photo" action when there is no photo', () => {
    renderWithQueries(<ProfilePhoto profile={buildProfile({ photoUrl: null })} />);
    expect(screen.getByText('DU')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add photo' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Remove photo' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Profile photo file')).toHaveAttribute(
      'accept',
      'image/jpeg,image/png,image/webp',
    );
  });

  it('uploads a chosen photo and shows it in the session for the sidebar and menu', async () => {
    api.uploadPhoto.mockResolvedValue(buildProfile({ photoUrl: PHOTO_URL }));
    renderWithQueries(<ProfilePhoto profile={buildProfile({ photoUrl: null })} />);

    const file = photoFile();
    choose(file);

    await waitFor(() => expect(api.uploadPhoto).toHaveBeenCalledWith(file));
    await waitFor(() =>
      expect(notify.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Photo updated' }),
      ),
    );
    expect(useSessionStore.getState().administrator?.photoUrl).toBe(PHOTO_URL);
  });

  it('refuses an unsupported file without uploading it', () => {
    renderWithQueries(<ProfilePhoto profile={buildProfile()} />);
    choose(photoFile('image/gif', 100, 'cat.gif'));
    expect(api.uploadPhoto).not.toHaveBeenCalled();
    expect(notify.error).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Use a JPG, PNG or WebP image.' }),
    );
  });

  it.each([
    [
      new ApiError({
        status: 422,
        code: 'PHOTO_INVALID',
        message: 'x',
        meta: { reason: 'TOO_SMALL', minDimension: 128 },
      }),
      'Choose a photo at least 128 × 128 pixels.',
    ],
    [
      new ApiError({
        status: 422,
        code: 'PHOTO_INVALID',
        message: 'x',
        meta: { reason: 'NOT_AN_IMAGE' },
      }),
      'This file isn’t an image we can read. Try another photo.',
    ],
    [
      new ApiError({
        status: 413,
        code: 'PHOTO_TOO_LARGE',
        message: 'x',
        meta: { maxBytes: 5242880 },
      }),
      'Choose a photo of 5 MB or less.',
    ],
    [
      new ApiError({ status: 503, code: 'SERVICE_UNAVAILABLE', message: 'x' }),
      'Photo uploads aren’t available right now. Please try again later.',
    ],
  ])('explains a rejected upload (%#)', async (error, description) => {
    api.uploadPhoto.mockRejectedValue(error);
    renderWithQueries(<ProfilePhoto profile={buildProfile()} />);
    choose(photoFile());
    await waitFor(() =>
      expect(notify.error).toHaveBeenCalledWith(expect.objectContaining({ description })),
    );
    expect(useSessionStore.getState().administrator?.photoUrl).toBeNull();
  });

  it('removes the photo', async () => {
    useSessionStore.setState((state) => ({
      administrator: state.administrator ? { ...state.administrator, photoUrl: PHOTO_URL } : null,
    }));
    api.removePhoto.mockResolvedValue(undefined);
    renderWithQueries(<ProfilePhoto profile={buildProfile({ photoUrl: PHOTO_URL })} />);

    expect(screen.getByRole('button', { name: 'Change photo' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }));

    await waitFor(() => expect(api.removePhoto).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(notify.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Photo removed' }),
      ),
    );
    expect(useSessionStore.getState().administrator?.photoUrl).toBeNull();
  });
});
