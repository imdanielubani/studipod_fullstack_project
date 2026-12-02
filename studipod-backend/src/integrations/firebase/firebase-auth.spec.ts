import type { ConfigType } from '@nestjs/config';
import type { pushConfig } from '../../config/push.config';
import { FirebaseAuthVerifier, isFirebaseConfigured } from './firebase-auth';
import { namesFrom } from '../../gateway/candidate-auth/candidate-sso.service';

type Settings = ConfigType<typeof pushConfig>;

const SETTINGS: Settings = {
  vapidPublicKey: '',
  vapidPrivateKey: '',
  vapidSubject: '',
  firebaseProjectId: 'studipod-test',
  firebaseClientEmail: 'auth@studipod-test.iam.gserviceaccount.com',
  firebasePrivateKey: 'not-a-real-key',
};

describe('isFirebaseConfigured', () => {
  it('needs the project, client email and private key', () => {
    expect(isFirebaseConfigured(SETTINGS)).toBe(true);
    for (const field of [
      'firebaseProjectId',
      'firebaseClientEmail',
      'firebasePrivateKey',
    ] as const) {
      expect(isFirebaseConfigured({ ...SETTINGS, [field]: '' })).toBe(false);
    }
  });
});

describe('FirebaseAuthVerifier', () => {
  it('refuses a token it cannot verify instead of throwing', async () => {
    const verifier = new FirebaseAuthVerifier(SETTINGS);
    await expect(verifier.verify('not-a-token')).resolves.toEqual({
      ok: false,
      reason: 'INVALID_TOKEN',
    });
    await verifier.onModuleDestroy();
  });
});

describe('namesFrom', () => {
  it('splits the provider name, or falls back to the email', () => {
    expect(namesFrom('Amara Ngozi Okafor', 'a@b.c')).toEqual({
      first: 'Amara',
      last: 'Ngozi Okafor',
    });
    expect(namesFrom('  Amara  ', 'a@b.c')).toEqual({ first: 'Amara', last: '' });
    expect(namesFrom(null, 'amara.okafor@example.com')).toEqual({
      first: 'amara.okafor',
      last: '',
    });
  });
});
