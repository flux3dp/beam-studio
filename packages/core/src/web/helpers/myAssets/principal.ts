/**
 * Local account buckets for online favorites. A bucket is derived from a random per-profile salt
 * and the account's canonical email (the only identity `IUser` guarantees), so the library never
 * stores the email itself, and a changed email starts a separate bucket. The bucket separates
 * accounts in the interface only: anyone with this device profile can read its storage.
 */
import { getCurrentUser } from '@core/helpers/api/flux-id';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import type { IUser } from '@core/interfaces/IUser';

import { SALT_STORAGE_KEY } from './constants';
import { readOrCreateValue, readValue } from './libraryStorage';

const createSalt = (): string => {
  const bytes = new Uint8Array(16);

  crypto.getRandomValues(bytes);

  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
};

/** A 64-bit string hash (two independent 32-bit FNV-1a style lanes), as 16 hex digits */
export const hashString = (input: string): string => {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193 ^ input.length;

  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);

    h1 = Math.imul(h1 ^ code, 0x01000193);
    h2 = Math.imul(h2 ^ code, 0x5bd1e995);
    h2 ^= h2 >>> 15;
  }

  h1 = Math.imul(h1 ^ (h1 >>> 16), 0x85ebca6b);
  h2 = Math.imul(h2 ^ (h2 >>> 13), 0xc2b2ae35);

  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
};

export const canonicalEmail = (email: string): string => email.trim().normalize('NFC').toLowerCase();

/**
 * The bucket of `user` on this profile, or null when signed out. Without `create`, a profile that
 * never kept an online favorite has no salt yet and therefore no bucket: nothing of it is stored.
 */
export const getPrincipalBucket = (user: IUser | null = getCurrentUser(), { create = false } = {}): null | string => {
  if (!user?.email) return null;

  const salt = create ? readOrCreateValue(SALT_STORAGE_KEY, createSalt) : readValue(SALT_STORAGE_KEY);

  if (!salt) return null;

  return hashString(`${salt}\n${canonicalEmail(user.email)}`);
};

/** Bumped on every change of identity: signing out, signing in, or another email */
let generation = 0;
let lastEmail: null | string = null;
let listening = false;

const listen = (): void => {
  if (listening) return;

  listening = true;
  lastEmail = getCurrentUser()?.email ? canonicalEmail(getCurrentUser()!.email) : null;
  eventEmitterFactory.createEventEmitter('flux-id').on('update-user', (user: IUser | null) => {
    const email = user?.email ? canonicalEmail(user.email) : null;

    // a refresh of the same account's info (credits, subscription) is no change of identity
    if (email === lastEmail) return;

    lastEmail = email;
    generation += 1;
  });
};

/**
 * Captures the signed-in account now. The returned check fails once the user signed out or signed
 * in as someone else in between (even if they came back), so a slow online request that started
 * for one account never places its result for another.
 */
export const createPrincipalGuard = (): (() => boolean) => {
  listen();

  const startGeneration = generation;
  const startBucket = getPrincipalBucket();

  return () => startBucket !== null && generation === startGeneration && getPrincipalBucket() === startBucket;
};
