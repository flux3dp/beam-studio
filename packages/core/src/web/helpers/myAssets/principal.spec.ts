import { getCurrentUser } from '@core/helpers/api/flux-id';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

import { SALT_STORAGE_KEY } from './constants';
import { canonicalEmail, createPrincipalGuard, getPrincipalBucket } from './principal';

// made-up accounts: no real identity belongs in a test
const ACCOUNT_A = { email: 'account-a@example.test' };
const ACCOUNT_B = { email: 'account-b@example.test' };

const setUser = (user: null | typeof ACCOUNT_A) => {
  (getCurrentUser as jest.Mock).mockReturnValue(user);
  eventEmitterFactory.createEventEmitter('flux-id').emit('update-user', user);
};

describe('My Assets account buckets', () => {
  beforeEach(() => {
    localStorage.clear();
    (getCurrentUser as jest.Mock).mockReturnValue(null);
  });

  test('a profile that never kept an online favorite has no salt and no bucket, and stores nothing', () => {
    expect(getPrincipalBucket(ACCOUNT_A)).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  test('derives a stable bucket per account from the profile salt, without storing the email', () => {
    const bucketA = getPrincipalBucket(ACCOUNT_A, { create: true })!;

    expect(bucketA).toMatch(/^[\da-f]{16}$/);
    expect(getPrincipalBucket({ email: ' Account-A@Example.test ' })).toBe(bucketA);
    expect(getPrincipalBucket(ACCOUNT_B)).not.toBe(bucketA);
    expect(getPrincipalBucket(null)).toBeNull();
    expect(JSON.stringify(localStorage)).not.toContain('example.test');
    expect(localStorage.getItem(SALT_STORAGE_KEY)).toMatch(/^[\da-f]{32}$/);
  });

  test('another profile (another salt) gets other buckets for the same account', () => {
    const first = getPrincipalBucket(ACCOUNT_A, { create: true });

    localStorage.clear();

    expect(getPrincipalBucket(ACCOUNT_A, { create: true })).not.toBe(first);
  });

  test('canonical email ignores case, spacing and composition', () => {
    expect(canonicalEmail(' Á@Example.TEST ')).toBe('á@example.test');
  });

  describe('the guard of a pending online insert', () => {
    beforeEach(() => {
      getPrincipalBucket(ACCOUNT_A, { create: true });
      setUser(ACCOUNT_A);
    });

    test('holds while the same account stays signed in, through a refresh of its info', () => {
      const guard = createPrincipalGuard();

      setUser({ ...ACCOUNT_A });

      expect(guard()).toBe(true);
    });

    test('fails after signing out', () => {
      const guard = createPrincipalGuard();

      setUser(null);

      expect(guard()).toBe(false);
    });

    test('fails after a direct switch to another account, even one that comes back', () => {
      const guard = createPrincipalGuard();

      setUser(ACCOUNT_B);
      setUser(ACCOUNT_A);

      expect(guard()).toBe(false);
    });

    test('never holds when nobody was signed in', () => {
      setUser(null);

      expect(createPrincipalGuard()()).toBe(false);
    });
  });
});
