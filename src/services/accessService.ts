import { DEVICE_UID_STORAGE_KEY, USER_PROFILE_CACHE_KEY } from '../config/constants';
import type {
  AdminSettings,
  AppControlConfig,
  AuditLogEntry,
  SplashImageItem,
  UserProfile,
  UserStatus,
} from '../types/voter';
import {
  getDeviceFingerprint,
  getOrCreateDeviceUid,
  regenerateDeviceUid,
} from '../utils/deviceFingerprint';
import { DEFAULT_LOGIN_SETTINGS, sanitizeLoginSettings } from '../utils/loginSettings';
import { supabase } from './supabaseClient';

const SYSTEM_LOCKS_UID = '__SYSTEM_DB_LOCKS__';
const SYSTEM_APP_CONFIG_UID = '__SYSTEM_APP_CONFIG__';
const APP_CONFIG_CACHE_KEY = 'vk_app_config_v1';
const DEVICE_KILLED_STORAGE_KEY = 'vk_device_killed_fp_v1';
const META_PREFIX = 'VK_META:';

export const DEFAULT_NID_ACTIVE_MESSAGE =
  'নিরাপদ এনক্রিপ্টেড গেটওয়ে সেশনের মাধ্যমে বাংলাদেশ নির্বাচন কমিশন (EC) এনআইডি সার্ভারে সংযোগ স্থাপন করা হচ্ছে। অনুগ্রহ করে কয়েক মুহূর্ত অপেক্ষা করুন...';

export const DEFAULT_APP_CONFIG: AppControlConfig = {
  android_version: '13.7',
  android_apk_url: '',
  android_update_notes: '',
  android_update_enabled: true,
  splash_enabled: true,
  splash_speed_ms: 400,
  splash_images: [],
  nid_active_message: DEFAULT_NID_ACTIVE_MESSAGE,
  creator_profile: {
    photo_url: '',
    name: 'তরিক হোসেন বাপ্পি',
    phone: '+8809696-222961',
    email: 'itexpertssquad@gmail.com',
    message: '',
    show_on_voter_slip: true,
  },
  login_settings: DEFAULT_LOGIN_SETTINGS,
};

const DEFAULT_SETTINGS: AdminSettings = {
  id: 1,
  db_delivery_enabled: true,
  global_kill_switch: false,
  kill_switch_message: 'System maintenance is currently in progress. Please contact the administrator.',
  announcement_active: false,
  announcement_title: '',
  announcement_body: '',
};

interface ProfileMetaEnvelope {
  note?: string;
  avatar_url?: string;
  pin_hash?: string;
  logged_out?: boolean;
  disabled_dbs?: string[];
}

export interface SyncStateResult {
  profile: UserProfile;
  settings: AdminSettings;
  appConfig: AppControlConfig;
  supabaseLatencyMs: number;
  globalDisabledDbs: string[];
  isDeviceKilled: boolean;
  schemaReady: boolean;
  schemaError?: string;
}

export function safeAvatarUrl(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function safeExternalHttpUrl(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function safeSplashImageUrl(raw?: string | null): string {
  const dataImg = safeAvatarUrl(raw);
  if (dataImg) return dataImg;
  return safeExternalHttpUrl(raw);
}

function isSystemUid(uid: unknown): boolean {
  const s = String(uid ?? '');
  return s === SYSTEM_LOCKS_UID || s === SYSTEM_APP_CONFIG_UID;
}

function sanitizeAppConfig(raw: unknown): AppControlConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_APP_CONFIG;
  const obj = raw as Record<string, unknown>;
  const rawSplashImages = Array.isArray(obj.splash_images) ? obj.splash_images : [];
  const splash_images: SplashImageItem[] = [];
  for (const item of rawSplashImages) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const url = safeSplashImageUrl(typeof rec.url === 'string' ? rec.url : '');
    if (!url) continue;
    splash_images.push({
      id: typeof rec.id === 'string' && rec.id ? rec.id : `sp_${splash_images.length + 1}`,
      url,
      sizeLabel: typeof rec.sizeLabel === 'string' ? rec.sizeLabel : undefined,
    });
  }

  const rawCreator =
    obj.creator_profile && typeof obj.creator_profile === 'object'
      ? (obj.creator_profile as Record<string, unknown>)
      : {};

  const speedRaw = Number(obj.splash_speed_ms);
  const splash_speed_ms =
    Number.isFinite(speedRaw) && speedRaw >= 80 && speedRaw <= 3000 ? Math.round(speedRaw) : 400;

  return {
    android_version:
      typeof obj.android_version === 'string' && obj.android_version.trim()
        ? obj.android_version.trim()
        : DEFAULT_APP_CONFIG.android_version,
    android_apk_url: safeExternalHttpUrl(
      typeof obj.android_apk_url === 'string' ? obj.android_apk_url : '',
    ),
    android_update_notes:
      typeof obj.android_update_notes === 'string' ? obj.android_update_notes : '',
    android_update_enabled:
      typeof obj.android_update_enabled === 'boolean' ? obj.android_update_enabled : true,
    splash_enabled: typeof obj.splash_enabled === 'boolean' ? obj.splash_enabled : true,
    splash_speed_ms,
    splash_images,
    nid_active_message:
      typeof obj.nid_active_message === 'string'
        ? obj.nid_active_message
        : DEFAULT_NID_ACTIVE_MESSAGE,
    creator_profile: {
      photo_url: safeAvatarUrl(typeof rawCreator.photo_url === 'string' ? rawCreator.photo_url : ''),
      name:
        typeof rawCreator.name === 'string' && rawCreator.name.trim()
          ? rawCreator.name.trim()
          : DEFAULT_APP_CONFIG.creator_profile.name,
      phone:
        typeof rawCreator.phone === 'string' && rawCreator.phone.trim()
          ? rawCreator.phone.trim()
          : DEFAULT_APP_CONFIG.creator_profile.phone,
      email:
        typeof rawCreator.email === 'string' && rawCreator.email.trim()
          ? rawCreator.email.trim()
          : DEFAULT_APP_CONFIG.creator_profile.email,
      message: typeof rawCreator.message === 'string' ? rawCreator.message : '',
      show_on_voter_slip:
        typeof rawCreator.show_on_voter_slip === 'boolean' ? rawCreator.show_on_voter_slip : true,
    },
    login_settings: sanitizeLoginSettings(obj.login_settings),
  };
}

export function loadCachedAppConfig(): AppControlConfig {
  try {
    const raw = localStorage.getItem(APP_CONFIG_CACHE_KEY);
    if (raw) {
      return sanitizeAppConfig(JSON.parse(raw));
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_APP_CONFIG;
}

function saveCachedAppConfig(cfg: AppControlConfig): void {
  try {
    localStorage.setItem(APP_CONFIG_CACHE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage quota
  }
}

function decodeAppConfigFromRow(row?: Record<string, unknown> | null): AppControlConfig {
  if (!row || typeof row.request_note !== 'string') return loadCachedAppConfig();
  const raw = row.request_note;
  if (!raw.startsWith(META_PREFIX)) return loadCachedAppConfig();
  try {
    const parsed = JSON.parse(raw.slice(META_PREFIX.length)) as Record<string, unknown>;
    return sanitizeAppConfig(parsed);
  } catch {
    return loadCachedAppConfig();
  }
}

export async function hashUserPin(pin: string): Promise<string> {
  const normalized = `vk_pin_v1:${pin.trim()}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(normalized);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < normalized.length; i++) {
    h ^= normalized.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16)}`;
}

function decodeMeta(raw?: string | null): ProfileMetaEnvelope {
  if (!raw || typeof raw !== 'string') return {};
  if (!raw.startsWith(META_PREFIX)) {
    return { note: raw };
  }
  try {
    const parsed = JSON.parse(raw.slice(META_PREFIX.length)) as ProfileMetaEnvelope;
    return {
      note: typeof parsed.note === 'string' ? parsed.note : '',
      avatar_url: safeAvatarUrl(parsed.avatar_url),
      pin_hash: typeof parsed.pin_hash === 'string' ? parsed.pin_hash : '',
      logged_out: Boolean(parsed.logged_out),
      disabled_dbs: Array.isArray(parsed.disabled_dbs)
        ? parsed.disabled_dbs.filter((x): x is string => typeof x === 'string')
        : [],
    };
  } catch {
    return { note: '' };
  }
}

function encodeMeta(meta: ProfileMetaEnvelope): string {
  const payload: ProfileMetaEnvelope = {
    note: meta.note || '',
    avatar_url: safeAvatarUrl(meta.avatar_url),
    pin_hash: meta.pin_hash || '',
    logged_out: Boolean(meta.logged_out),
    disabled_dbs: Array.isArray(meta.disabled_dbs) ? meta.disabled_dbs : [],
  };
  return `${META_PREFIX}${JSON.stringify(payload)}`;
}

function hydrateProfileRow(row: Record<string, unknown>): UserProfile {
  const meta = decodeMeta(typeof row.request_note === 'string' ? row.request_note : '');
  return {
    id: typeof row.id === 'string' ? row.id : undefined,
    uid: String(row.uid ?? ''),
    device_fingerprint: String(row.device_fingerprint ?? ''),
    full_name: String(row.full_name ?? 'Guest Explorer'),
    phone: String(row.phone ?? ''),
    assigned_area: String(row.assigned_area ?? 'Unassigned'),
    status: (row.status as UserStatus) || 'DEMO',
    role: (row.role as 'user' | 'admin') || 'user',
    request_note: meta.note || '',
    avatar_url: safeAvatarUrl(meta.avatar_url),
    pin_hash: meta.pin_hash || '',
    logged_out: Boolean(meta.logged_out),
    disabled_dbs: meta.disabled_dbs ?? [],
    created_at: typeof row.created_at === 'string' ? row.created_at : undefined,
    last_seen: typeof row.last_seen === 'string' ? row.last_seen : undefined,
  };
}

function buildFreshUnregisteredProfile(uid?: string): UserProfile {
  return {
    uid: uid || getOrCreateDeviceUid(),
    device_fingerprint: getDeviceFingerprint(),
    full_name: 'Guest Explorer',
    phone: '',
    assigned_area: 'Unassigned',
    status: 'DEMO',
    role: 'user',
    request_note: '',
    avatar_url: '',
    pin_hash: '',
    logged_out: false,
    disabled_dbs: [],
  };
}

export function isDeviceKilledLocally(): boolean {
  try {
    return localStorage.getItem(DEVICE_KILLED_STORAGE_KEY) === getDeviceFingerprint();
  } catch {
    return false;
  }
}

function setDeviceKilledLocally(killed: boolean): void {
  try {
    if (killed) {
      localStorage.setItem(DEVICE_KILLED_STORAGE_KEY, getDeviceFingerprint());
    } else {
      localStorage.removeItem(DEVICE_KILLED_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadCachedProfile(): UserProfile {
  const uid = getOrCreateDeviceUid();
  const fp = getDeviceFingerprint();
  try {
    const raw = localStorage.getItem(USER_PROFILE_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as UserProfile;
      return {
        ...parsed,
        uid: parsed.uid || uid,
        device_fingerprint: fp,
        avatar_url: safeAvatarUrl(parsed.avatar_url),
        disabled_dbs: Array.isArray(parsed.disabled_dbs) ? parsed.disabled_dbs : [],
      };
    }
  } catch {
    // ignore cache error
  }
  return buildFreshUnregisteredProfile(uid);
}

function saveCachedProfile(profile: UserProfile): void {
  try {
    localStorage.setItem(USER_PROFILE_CACHE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota
  }
}

export async function syncDeviceAndSettings(): Promise<SyncStateResult> {
  const localProfile = loadCachedProfile();
  const localAppConfig = loadCachedAppConfig();
  const uid = localProfile.uid;
  const fp = getDeviceFingerprint();
  const t0 = performance.now();

  try {
    const [uidRes, fpRes, sysLockRes, sysConfigRes, settingsRes] = await Promise.all([
      supabase.from('voter_profiles').select('*').eq('uid', uid).maybeSingle(),
      supabase
        .from('voter_profiles')
        .select('*')
        .eq('device_fingerprint', fp)
        .order('created_at', { ascending: false })
        .limit(20),
      supabase.from('voter_profiles').select('*').eq('uid', SYSTEM_LOCKS_UID).maybeSingle(),
      supabase.from('voter_profiles').select('*').eq('uid', SYSTEM_APP_CONFIG_UID).maybeSingle(),
      supabase.from('admin_settings').select('*').eq('id', 1).maybeSingle(),
    ]);
    const latencyMs = Math.max(1, Math.round(performance.now() - t0));

    if (uidRes.error || fpRes.error || settingsRes.error) {
      const errMsg =
        uidRes.error?.message ||
        fpRes.error?.message ||
        settingsRes.error?.message ||
        'Supabase schema check failed';
      return {
        profile: localProfile,
        settings: DEFAULT_SETTINGS,
        appConfig: localAppConfig,
        supabaseLatencyMs: latencyMs,
        globalDisabledDbs: [],
        isDeviceKilled: localProfile.status === 'BLOCKED' || isDeviceKilledLocally(),
        schemaReady: false,
        schemaError: errMsg,
      };
    }

    const appConfig = sysConfigRes.data
      ? decodeAppConfigFromRow(sysConfigRes.data as Record<string, unknown>)
      : localAppConfig;
    if (sysConfigRes.data) {
      saveCachedAppConfig(appConfig);
    }

    const globalDisabledDbs = sysLockRes.data
      ? decodeMeta(String(sysLockRes.data.request_note ?? '')).disabled_dbs ?? []
      : [];

    const resolvedSettings = settingsRes.data
      ? ({ ...DEFAULT_SETTINGS, ...settingsRes.data } as AdminSettings)
      : DEFAULT_SETTINGS;

    const fpProfiles = ((fpRes.data as Array<Record<string, unknown>>) || [])
      .filter((r) => !isSystemUid(r.uid))
      .map(hydrateProfileRow);

    // 1. Strict Device Kill Enforcement: if ANY record on this phone fingerprint is BLOCKED, lock permanently!
    const killedRow = fpProfiles.find((p) => p.status === 'BLOCKED');
    if (killedRow) {
      setDeviceKilledLocally(true);
      saveCachedProfile(killedRow);
      return {
        profile: killedRow,
        settings: resolvedSettings,
        appConfig,
        supabaseLatencyMs: latencyMs,
        globalDisabledDbs,
        isDeviceKilled: true,
        schemaReady: true,
      };
    }

    // No BLOCKED record exists in cloud for this phone fingerprint -> clear stale kill marker (e.g., if account was deleted)
    setDeviceKilledLocally(false);

    // 2. If current UID row still exists in Supabase
    if (uidRes.data && !isSystemUid(uidRes.data.uid)) {
      const hydrated = hydrateProfileRow(uidRes.data as Record<string, unknown>);
      saveCachedProfile(hydrated);
      void supabase
        .from('voter_profiles')
        .update({ last_seen: new Date().toISOString(), device_fingerprint: fp })
        .eq('uid', uid);

      return {
        profile: hydrated,
        settings: resolvedSettings,
        appConfig,
        supabaseLatencyMs: latencyMs,
        globalDisabledDbs,
        isDeviceKilled: hydrated.status === 'BLOCKED',
        schemaReady: true,
      };
    }

    // 3. Current UID row was deleted or fresh browser storage: check if this phone already has an active application
    const existingActiveForPhone = fpProfiles.find(
      (p) => (p.status === 'APPROVED' || p.status === 'PENDING') && !p.logged_out,
    );
    if (existingActiveForPhone) {
      try {
        localStorage.setItem(DEVICE_UID_STORAGE_KEY, existingActiveForPhone.uid);
      } catch {
        // ignore
      }
      saveCachedProfile(existingActiveForPhone);
      return {
        profile: existingActiveForPhone,
        settings: resolvedSettings,
        appConfig,
        supabaseLatencyMs: latencyMs,
        globalDisabledDbs,
        isDeviceKilled: false,
        schemaReady: true,
      };
    }

    // Check if there is a logged-out account on this phone so user can either PIN-login or re-apply
    const loggedOutRow = fpProfiles.find((p) => p.logged_out && p.status === 'APPROVED');
    if (loggedOutRow && localProfile.logged_out) {
      saveCachedProfile(loggedOutRow);
      return {
        profile: loggedOutRow,
        settings: resolvedSettings,
        appConfig,
        supabaseLatencyMs: latencyMs,
        globalDisabledDbs,
        isDeviceKilled: false,
        schemaReady: true,
      };
    }

    // 4. Clean unregistered state (Account deleted by admin OR fresh phone)
    const fresh = buildFreshUnregisteredProfile(regenerateDeviceUid());
    saveCachedProfile(fresh);
    return {
      profile: fresh,
      settings: resolvedSettings,
      appConfig,
      supabaseLatencyMs: latencyMs,
      globalDisabledDbs,
      isDeviceKilled: false,
      schemaReady: true,
    };
  } catch (err) {
    return {
      profile: localProfile,
      settings: DEFAULT_SETTINGS,
      appConfig: localAppConfig,
      supabaseLatencyMs: Math.max(1, Math.round(performance.now() - t0)),
      globalDisabledDbs: [],
      isDeviceKilled: localProfile.status === 'BLOCKED' || isDeviceKilledLocally(),
      schemaReady: false,
      schemaError: err instanceof Error ? err.message : 'Unable to reach Supabase',
    };
  }
}

export async function submitMandatoryApplication(payload: {
  full_name: string;
  phone: string;
  pin: string;
  avatar_url: string;
  requested_area: string;
  note?: string;
}): Promise<{
  profile?: UserProfile;
  syncedToCloud: boolean;
  error?: string;
}> {
  const cleanName = payload.full_name.trim();
  const cleanPhone = payload.phone.replace(/[^0-9]/g, '');
  const cleanPin = payload.pin.replace(/[^0-9]/g, '');
  const cleanAvatar = safeAvatarUrl(payload.avatar_url);
  const cleanArea = payload.requested_area.trim() || 'All';

  if (!/^[A-Za-z][A-Za-z .'-]{1,59}$/.test(cleanName)) {
    return { syncedToCloud: false, error: 'অনুগ্রহ করে শুধুমাত্র ইংরেজি অক্ষরে নাম লিখুন।' };
  }
  if (cleanPhone.length < 10 || cleanPhone.length > 15) {
    return { syncedToCloud: false, error: 'সঠিক মোবাইল নম্বর দিন (ন্যূনতম ১০ সংখ্যা)।' };
  }
  if (cleanPin.length < 4 || cleanPin.length > 6) {
    return { syncedToCloud: false, error: '৪ থেকে ৬ সংখ্যার পিন কোড দিন।' };
  }
  if (!cleanAvatar) {
    return { syncedToCloud: false, error: 'আপনার ছবি আপলোড ও সেভ করুন।' };
  }

  const fp = getDeviceFingerprint();
  const pinHash = await hashUserPin(cleanPin);

  try {
    // Check existing records on this phone fingerprint
    const { data: fpRows, error: checkErr } = await supabase
      .from('voter_profiles')
      .select('*')
      .eq('device_fingerprint', fp);

    if (checkErr) {
      return { syncedToCloud: false, error: checkErr.message };
    }

    const existingList = ((fpRows as Array<Record<string, unknown>>) || [])
      .filter((r) => !isSystemUid(r.uid))
      .map(hydrateProfileRow);

    if (existingList.some((p) => p.status === 'BLOCKED')) {
      setDeviceKilledLocally(true);
      return {
        syncedToCloud: false,
        error: 'এই ফোনটি অ্যাডমিন কর্তৃক স্থায়ীভাবে কিল (বন্ধ) করা হয়েছে।',
      };
    }

    const activeOther = existingList.find(
      (p) => !p.logged_out && (p.status === 'PENDING' || p.status === 'APPROVED'),
    );
    if (activeOther) {
      saveCachedProfile(activeOther);
      return {
        profile: activeOther,
        syncedToCloud: true,
        error: 'একটি ফোন থেকে শুধুমাত্র একটি আবেদন করা যাবে।',
      };
    }

    // If previous rows were logged out, remove them so this phone strictly maintains 1 application
    for (const oldRow of existingList) {
      await supabase.from('voter_profiles').delete().eq('uid', oldRow.uid);
    }

    const freshUid = regenerateDeviceUid();
    const encodedNote = encodeMeta({
      note: (payload.note || '').trim(),
      avatar_url: cleanAvatar,
      pin_hash: pinHash,
      logged_out: false,
      disabled_dbs: [],
    });

    const newProfile: UserProfile = {
      uid: freshUid,
      device_fingerprint: fp,
      full_name: cleanName,
      phone: cleanPhone,
      assigned_area: cleanArea,
      status: 'PENDING',
      role: 'user',
      request_note: (payload.note || '').trim(),
      avatar_url: cleanAvatar,
      pin_hash: pinHash,
      logged_out: false,
      disabled_dbs: [],
    };

    const { data: inserted, error: insErr } = await supabase
      .from('voter_profiles')
      .upsert(
        {
          uid: freshUid,
          device_fingerprint: fp,
          full_name: cleanName,
          phone: cleanPhone,
          assigned_area: cleanArea,
          status: 'PENDING',
          role: 'user',
          request_note: encodedNote,
          last_seen: new Date().toISOString(),
        },
        { onConflict: 'uid' },
      )
      .select()
      .maybeSingle();

    if (insErr) {
      return { syncedToCloud: false, error: insErr.message };
    }

    await supabase.from('device_requests').insert({
      uid: freshUid,
      device_fingerprint: fp,
      full_name: cleanName,
      phone: cleanPhone,
      requested_area: cleanArea,
      note: (payload.note || '').trim(),
      status: 'PENDING',
    });

    await logAuditEvent(freshUid, 'MANDATORY_APPLICATION', `${cleanName} (${cleanPhone})`);

    const finalProfile = inserted
      ? hydrateProfileRow(inserted as Record<string, unknown>)
      : newProfile;
    saveCachedProfile(finalProfile);
    return { profile: finalProfile, syncedToCloud: true };
  } catch (err) {
    return {
      syncedToCloud: false,
      error: err instanceof Error ? err.message : 'আবেদন জমা দেওয়া যায়নি।',
    };
  }
}

export async function logoutCurrentUser(profile: UserProfile): Promise<UserProfile> {
  const updated: UserProfile = {
    ...profile,
    logged_out: true,
  };
  saveCachedProfile(updated);

  try {
    const encoded = encodeMeta({
      note: profile.request_note || '',
      avatar_url: profile.avatar_url || '',
      pin_hash: profile.pin_hash || '',
      logged_out: true,
      disabled_dbs: profile.disabled_dbs || [],
    });
    await supabase
      .from('voter_profiles')
      .update({ request_note: encoded, last_seen: new Date().toISOString() })
      .eq('uid', profile.uid);
    await logAuditEvent(profile.uid, 'USER_LOGOUT', profile.full_name);
  } catch {
    // Non-blocking cloud update
  }
  return updated;
}

export async function startNewApplicationAfterLogout(profile: UserProfile): Promise<UserProfile> {
  try {
    await supabase.from('voter_profiles').delete().eq('uid', profile.uid);
  } catch {
    // ignore
  }
  const fresh = buildFreshUnregisteredProfile(regenerateDeviceUid());
  saveCachedProfile(fresh);
  return fresh;
}

export async function loginWithDevicePin(pin: string): Promise<{
  ok: boolean;
  profile?: UserProfile;
  error?: string;
}> {
  const cleanPin = pin.replace(/[^0-9]/g, '');
  if (cleanPin.length < 4) {
    return { ok: false, error: 'সঠিক পিন কোড দিন।' };
  }

  const fp = getDeviceFingerprint();
  const candidateHash = await hashUserPin(cleanPin);

  try {
    const { data, error } = await supabase
      .from('voter_profiles')
      .select('*')
      .eq('device_fingerprint', fp);

    if (error) {
      return { ok: false, error: error.message };
    }

    const list = ((data as Array<Record<string, unknown>>) || [])
      .filter((r) => !isSystemUid(r.uid))
      .map(hydrateProfileRow);

    if (list.some((p) => p.status === 'BLOCKED')) {
      setDeviceKilledLocally(true);
      return {
        ok: false,
        error: 'এই ফোনটি অ্যাডমিন কর্তৃক স্থায়ীভাবে কিল (বন্ধ) করা হয়েছে।',
      };
    }

    const matched = list.find(
      (p) => p.pin_hash && p.pin_hash === candidateHash && p.status !== 'DEMO',
    );
    if (!matched) {
      return { ok: false, error: 'পিন কোড সঠিক নয়।' };
    }

    const encoded = encodeMeta({
      note: matched.request_note || '',
      avatar_url: matched.avatar_url || '',
      pin_hash: matched.pin_hash || '',
      logged_out: false,
      disabled_dbs: matched.disabled_dbs || [],
    });

    await supabase
      .from('voter_profiles')
      .update({ request_note: encoded, last_seen: new Date().toISOString() })
      .eq('uid', matched.uid);

    const unlocked: UserProfile = { ...matched, logged_out: false };
    try {
      localStorage.setItem(DEVICE_UID_STORAGE_KEY, unlocked.uid);
    } catch {
      // ignore
    }
    saveCachedProfile(unlocked);
    await logAuditEvent(unlocked.uid, 'USER_PIN_LOGIN', unlocked.full_name);
    return { ok: true, profile: unlocked };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'লগইন ব্যর্থ হয়েছে।' };
  }
}

export async function loginWithPortalCredentials(
  identifier: string,
  pin: string,
): Promise<{
  ok: boolean;
  profile?: UserProfile;
  error?: string;
}> {
  const cleanId = identifier.trim().toLowerCase();
  const cleanPin = pin.replace(/[^0-9]/g, '');
  if (!cleanId) {
    return { ok: false, error: 'জাতীয় পরিচয়পত্র নম্বর বা ইউজারনেম লিখুন।' };
  }
  if (cleanPin.length < 4) {
    return { ok: false, error: 'সঠিক ৪ থেকে ৬ সংখ্যার পিন / পাসওয়ার্ড দিন।' };
  }

  const fp = getDeviceFingerprint();
  const candidateHash = await hashUserPin(cleanPin);

  try {
    const { data, error } = await supabase
      .from('voter_profiles')
      .select('*')
      .order('last_seen', { ascending: false })
      .limit(120);

    if (error) {
      return { ok: false, error: error.message };
    }

    const list = ((data as Array<Record<string, unknown>>) || [])
      .filter((r) => !isSystemUid(r.uid))
      .map(hydrateProfileRow);

    if (list.some((p) => p.device_fingerprint === fp && p.status === 'BLOCKED')) {
      setDeviceKilledLocally(true);
      return {
        ok: false,
        error: 'এই ডিভাইসটি অ্যাডমিন কর্তৃক স্থায়ীভাবে বন্ধ করা হয়েছে।',
      };
    }

    const matched = list.find((p) => {
      if (p.status === 'DEMO' || p.status === 'BLOCKED') return false;
      const pinMatches = p.pin_hash ? p.pin_hash === candidateHash : false;
      if (!pinMatches) return false;
      return (
        p.phone.trim().toLowerCase() === cleanId ||
        p.uid.trim().toLowerCase() === cleanId ||
        p.full_name.trim().toLowerCase() === cleanId ||
        p.device_fingerprint === fp
      );
    });

    if (!matched) {
      return { ok: false, error: 'ইউজারনেম বা পাসওয়ার্ড সঠিক নয়।' };
    }

    const encoded = encodeMeta({
      note: matched.request_note || '',
      avatar_url: matched.avatar_url || '',
      pin_hash: matched.pin_hash || '',
      logged_out: false,
      disabled_dbs: matched.disabled_dbs || [],
    });

    await supabase
      .from('voter_profiles')
      .update({
        request_note: encoded,
        device_fingerprint: fp,
        last_seen: new Date().toISOString(),
      })
      .eq('uid', matched.uid);

    const unlocked: UserProfile = {
      ...matched,
      device_fingerprint: fp,
      logged_out: false,
    };
    try {
      localStorage.setItem(DEVICE_UID_STORAGE_KEY, unlocked.uid);
    } catch {
      // ignore
    }
    saveCachedProfile(unlocked);
    await logAuditEvent(unlocked.uid, 'PORTAL_DESKTOP_LOGIN', unlocked.full_name);
    return { ok: true, profile: unlocked };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'লগইন ব্যর্থ হয়েছে।' };
  }
}

// Keep legacy wrapper signature for DatabaseHubModal request button
export async function submitAccessRequest(payload: {
  full_name: string;
  phone: string;
  requested_area: string;
  note: string;
}): Promise<{ profile: UserProfile; syncedToCloud: boolean; error?: string }> {
  const current = loadCachedProfile();
  const fp = getDeviceFingerprint();

  const updated: UserProfile = {
    ...current,
    full_name: payload.full_name.trim(),
    phone: payload.phone.trim(),
    assigned_area: payload.requested_area.trim(),
    request_note: payload.note.trim(),
    status: current.status === 'APPROVED' ? 'APPROVED' : 'PENDING',
    device_fingerprint: fp,
  };
  saveCachedProfile(updated);

  try {
    const encoded = encodeMeta({
      note: updated.request_note,
      avatar_url: updated.avatar_url,
      pin_hash: updated.pin_hash,
      logged_out: updated.logged_out,
      disabled_dbs: updated.disabled_dbs,
    });
    const { error: profErr } = await supabase.from('voter_profiles').upsert(
      {
        uid: updated.uid,
        device_fingerprint: fp,
        full_name: updated.full_name,
        phone: updated.phone,
        assigned_area: updated.assigned_area,
        status: updated.status,
        request_note: encoded,
        last_seen: new Date().toISOString(),
      },
      { onConflict: 'uid' },
    );

    await supabase.from('device_requests').insert({
      uid: updated.uid,
      device_fingerprint: fp,
      full_name: updated.full_name,
      phone: updated.phone,
      requested_area: updated.assigned_area,
      note: updated.request_note,
      status: updated.status === 'APPROVED' ? 'APPROVED' : 'PENDING',
    });

    await logAuditEvent(updated.uid, 'ACCESS_REQUEST', `Area: ${updated.assigned_area}`);
    if (profErr) return { profile: updated, syncedToCloud: false, error: profErr.message };
    return { profile: updated, syncedToCloud: true };
  } catch (err) {
    return {
      profile: updated,
      syncedToCloud: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function logAuditEvent(uid: string, action: string, details: string): Promise<void> {
  try {
    await supabase.from('audit_logs').insert({
      uid,
      device_fingerprint: getDeviceFingerprint(),
      action,
      details,
    });
  } catch {
    // Non-blocking audit logging
  }
}

export async function fetchAdminQueue(): Promise<{
  profiles: UserProfile[];
  logs: AuditLogEntry[];
  settings: AdminSettings;
  appConfig: AppControlConfig;
  supabaseLatencyMs: number;
  globalDisabledDbs: string[];
  error?: string;
}> {
  const t0 = performance.now();
  try {
    const [pRes, lRes, sRes] = await Promise.all([
      supabase.from('voter_profiles').select('*').order('last_seen', { ascending: false }).limit(120),
      supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(60),
      supabase.from('admin_settings').select('*').eq('id', 1).maybeSingle(),
    ]);
    const latencyMs = Math.max(1, Math.round(performance.now() - t0));

    if (pRes.error) {
      return {
        profiles: [],
        logs: [],
        settings: DEFAULT_SETTINGS,
        appConfig: loadCachedAppConfig(),
        supabaseLatencyMs: latencyMs,
        globalDisabledDbs: [],
        error: pRes.error.message,
      };
    }

    const rawRows = (pRes.data as Array<Record<string, unknown>>) || [];
    const sysRow = rawRows.find((r) => String(r.uid) === SYSTEM_LOCKS_UID);
    const sysConfigRow = rawRows.find((r) => String(r.uid) === SYSTEM_APP_CONFIG_UID);

    const globalDisabledDbs = sysRow
      ? decodeMeta(String(sysRow.request_note ?? '')).disabled_dbs ?? []
      : [];

    const appConfig = sysConfigRow
      ? decodeAppConfigFromRow(sysConfigRow)
      : loadCachedAppConfig();
    if (sysConfigRow) {
      saveCachedAppConfig(appConfig);
    }

    const profiles = rawRows.filter((r) => !isSystemUid(r.uid)).map(hydrateProfileRow);

    return {
      profiles,
      logs: (lRes.data as AuditLogEntry[]) || [],
      settings: (sRes.data as AdminSettings) || DEFAULT_SETTINGS,
      appConfig,
      supabaseLatencyMs: latencyMs,
      globalDisabledDbs,
    };
  } catch (err) {
    return {
      profiles: [],
      logs: [],
      settings: DEFAULT_SETTINGS,
      appConfig: loadCachedAppConfig(),
      supabaseLatencyMs: Math.max(1, Math.round(performance.now() - t0)),
      globalDisabledDbs: [],
      error: err instanceof Error ? err.message : 'Failed to load admin data',
    };
  }
}

export async function updateDeviceStatus(
  uid: string,
  status: UserStatus,
  assignedArea?: string,
  role?: 'user' | 'admin',
): Promise<{ ok: boolean; error?: string }> {
  try {
    const patch: Record<string, unknown> = { status };
    if (assignedArea !== undefined) patch.assigned_area = assignedArea;
    if (role !== undefined) patch.role = role;

    const { error } = await supabase.from('voter_profiles').update(patch).eq('uid', uid);
    await supabase
      .from('device_requests')
      .update({ status: status === 'DEMO' ? 'PENDING' : status, updated_at: new Date().toISOString() })
      .eq('uid', uid);

    await logAuditEvent(loadCachedProfile().uid, `ADMIN_SET_${status}`, `Target UID: ${uid}`);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Update failed' };
  }
}

export async function toggleUserDatabaseLock(
  user: UserProfile,
  dbId: string,
  disable: boolean,
): Promise<{ ok: boolean; disabledDbs: string[]; error?: string }> {
  const current = new Set(user.disabled_dbs || []);
  if (disable) current.add(dbId);
  else current.delete(dbId);
  const nextDisabled = Array.from(current);

  try {
    const encoded = encodeMeta({
      note: user.request_note || '',
      avatar_url: user.avatar_url || '',
      pin_hash: user.pin_hash || '',
      logged_out: user.logged_out || false,
      disabled_dbs: nextDisabled,
    });
    const { error } = await supabase
      .from('voter_profiles')
      .update({ request_note: encoded })
      .eq('uid', user.uid);

    await logAuditEvent(
      loadCachedProfile().uid,
      disable ? 'ADMIN_DISABLE_USER_DB' : 'ADMIN_ENABLE_USER_DB',
      `${user.uid} -> ${dbId}`,
    );
    if (error) return { ok: false, disabledDbs: user.disabled_dbs || [], error: error.message };
    return { ok: true, disabledDbs: nextDisabled };
  } catch (err) {
    return {
      ok: false,
      disabledDbs: user.disabled_dbs || [],
      error: err instanceof Error ? err.message : 'Failed to update DB access',
    };
  }
}

export async function toggleGlobalDatabaseLock(
  dbId: string,
  disable: boolean,
  currentGlobalDisabled: string[],
): Promise<{ ok: boolean; globalDisabledDbs: string[]; error?: string }> {
  const nextSet = new Set(currentGlobalDisabled);
  if (disable) nextSet.add(dbId);
  else nextSet.delete(dbId);
  const nextList = Array.from(nextSet);

  try {
    const encoded = encodeMeta({ disabled_dbs: nextList });
    const { error } = await supabase.from('voter_profiles').upsert(
      {
        uid: SYSTEM_LOCKS_UID,
        device_fingerprint: 'SYSTEM',
        full_name: 'System DB Locks',
        phone: '',
        assigned_area: 'ALL',
        status: 'APPROVED',
        role: 'admin',
        request_note: encoded,
        last_seen: new Date().toISOString(),
      },
      { onConflict: 'uid' },
    );

    await logAuditEvent(
      loadCachedProfile().uid,
      disable ? 'ADMIN_GLOBAL_DB_STOP' : 'ADMIN_GLOBAL_DB_START',
      dbId,
    );
    if (error) return { ok: false, globalDisabledDbs: currentGlobalDisabled, error: error.message };
    return { ok: true, globalDisabledDbs: nextList };
  } catch (err) {
    return {
      ok: false,
      globalDisabledDbs: currentGlobalDisabled,
      error: err instanceof Error ? err.message : 'Failed to update global DB lock',
    };
  }
}

export async function deleteUserAccount(uid: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const { error } = await supabase.from('voter_profiles').delete().eq('uid', uid);
    await supabase.from('device_requests').delete().eq('uid', uid);
    await logAuditEvent(loadCachedProfile().uid, 'ADMIN_DELETE_ACCOUNT', `Deleted UID: ${uid}`);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Delete failed' };
  }
}

export async function updateAdminSettings(patch: Partial<AdminSettings>): Promise<{ ok: boolean; error?: string }> {
  try {
    const payload = {
      id: 1,
      ...patch,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from('admin_settings').upsert(payload, { onConflict: 'id' });
    await logAuditEvent(loadCachedProfile().uid, 'ADMIN_SETTINGS_UPDATE', JSON.stringify(patch));
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to update settings' };
  }
}

export async function updateAppControlConfig(
  next: AppControlConfig,
): Promise<{ ok: boolean; config: AppControlConfig; error?: string }> {
  const sanitized = sanitizeAppConfig(next);
  saveCachedAppConfig(sanitized);

  try {
    const payloadString = `${META_PREFIX}${JSON.stringify(sanitized)}`;
    const { error } = await supabase.from('voter_profiles').upsert(
      {
        uid: SYSTEM_APP_CONFIG_UID,
        device_fingerprint: 'SYSTEM',
        full_name: 'System App Config',
        phone: sanitized.android_version,
        assigned_area: 'ALL',
        status: 'APPROVED',
        role: 'admin',
        request_note: payloadString,
        last_seen: new Date().toISOString(),
      },
      { onConflict: 'uid' },
    );

    await logAuditEvent(
      loadCachedProfile().uid,
      'ADMIN_APP_CONFIG_UPDATE',
      `v${sanitized.android_version}, splash=${sanitized.splash_images.length} (${sanitized.splash_speed_ms}ms)`,
    );
    if (error) return { ok: false, config: sanitized, error: error.message };
    return { ok: true, config: sanitized };
  } catch (err) {
    return {
      ok: false,
      config: sanitized,
      error: err instanceof Error ? err.message : 'Failed to save app config',
    };
  }
}
