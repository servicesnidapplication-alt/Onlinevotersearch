import { DEVICE_UID_STORAGE_KEY } from '../config/constants';

function hashString(str: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36).toUpperCase();
}

export function getDeviceFingerprint(): string {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const scr = typeof screen !== 'undefined' ? screen : null;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const raw = [
    nav?.userAgent ?? 'ua',
    nav?.language ?? 'en',
    nav?.hardwareConcurrency ?? 0,
    (nav as { deviceMemory?: number } | null)?.deviceMemory ?? 0,
    scr ? `${scr.width}x${scr.height}x${scr.colorDepth}` : '0x0',
    tz,
  ].join('|');

  return `FP-${hashString(raw)}`;
}

export function getOrCreateDeviceUid(): string {
  try {
    const existing = localStorage.getItem(DEVICE_UID_STORAGE_KEY);
    if (existing && existing.length >= 6) return existing;
    const fp = getDeviceFingerprint().replace('FP-', '');
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    const uid = `NID-${fp.slice(0, 6)}-${rand}`;
    localStorage.setItem(DEVICE_UID_STORAGE_KEY, uid);
    return uid;
  } catch {
    return `NID-${getDeviceFingerprint().replace('FP-', '').slice(0, 8)}`;
  }
}

export function regenerateDeviceUid(): string {
  const fp = getDeviceFingerprint().replace('FP-', '');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const uid = `NID-${fp.slice(0, 6)}-${rand}`;
  try {
    localStorage.setItem(DEVICE_UID_STORAGE_KEY, uid);
  } catch {
    // ignore storage errors
  }
  return uid;
}
