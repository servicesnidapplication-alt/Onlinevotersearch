import type { SearchFilters, VoterRecord } from '../types/voter';

export const LAST_SEARCH_CACHE_KEY = 'vk_last_search_v1';
export const MAX_CACHED_RESULTS = 120;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LastSearchSnapshot {
  version: 1;
  dbId: string;
  dbLabel: string;
  filters: SearchFilters;
  hasSearched: boolean;
  results: VoterRecord[];
  offset: number;
  hasMore: boolean;
  savedAt: number;
}

export const EMPTY_SEARCH_FILTERS: SearchFilters = {
  name: '',
  guard: '',
  mother: '',
  gender: 'All',
  dob: '',
  v_no: '',
  selectedArea: '',
};

const VALID_GENDERS = new Set(['All', 'পুরুষ', 'মহিলা', 'হিজড়া']);

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore storage access errors
  }
  return null;
}

export function sanitizeSearchFilters(raw: unknown): SearchFilters {
  if (!raw || typeof raw !== 'object') {
    return { ...EMPTY_SEARCH_FILTERS };
  }
  const obj = raw as Record<string, unknown>;
  const genderRaw = typeof obj.gender === 'string' ? obj.gender : 'All';
  return {
    name: typeof obj.name === 'string' ? obj.name : '',
    guard: typeof obj.guard === 'string' ? obj.guard : '',
    mother: typeof obj.mother === 'string' ? obj.mother : '',
    gender: VALID_GENDERS.has(genderRaw) ? (genderRaw as SearchFilters['gender']) : 'All',
    dob: typeof obj.dob === 'string' ? obj.dob : '',
    v_no: typeof obj.v_no === 'string' ? obj.v_no : '',
    selectedArea: typeof obj.selectedArea === 'string' ? obj.selectedArea : '',
  };
}

export function hasAnySearchFilterValue(filters: SearchFilters): boolean {
  return (
    filters.name.trim().length > 0 ||
    filters.guard.trim().length > 0 ||
    filters.mother.trim().length > 0 ||
    filters.gender !== 'All' ||
    filters.dob.trim().length > 0 ||
    filters.v_no.trim().length > 0 ||
    filters.selectedArea.trim().length > 0
  );
}

export function areSearchFiltersEqual(a: SearchFilters, b: SearchFilters): boolean {
  return (
    a.name === b.name &&
    a.guard === b.guard &&
    a.mother === b.mother &&
    a.gender === b.gender &&
    a.dob === b.dob &&
    a.v_no === b.v_no &&
    a.selectedArea === b.selectedArea
  );
}

function asNullableTextOrNum(val: unknown): string | number | null {
  if (typeof val === 'string' || typeof val === 'number') return val;
  return null;
}

function asNullableText(val: unknown): string | null {
  return typeof val === 'string' ? val : null;
}

function sanitizeVoterRecord(raw: unknown): VoterRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.name !== 'string') return null;
  return {
    id: typeof r.id === 'number' || typeof r.id === 'string' ? r.id : 0,
    a_id: asNullableTextOrNum(r.a_id),
    area_name: asNullableText(r.area_name),
    area_code: asNullableText(r.area_code),
    s_no: asNullableTextOrNum(r.s_no),
    st: asNullableText(r.st),
    g: asNullableText(r.g),
    name: r.name,
    v_no: typeof r.v_no === 'string' ? r.v_no : '',
    rel: asNullableText(r.rel),
    guard: asNullableText(r.guard),
    mother: asNullableText(r.mother),
    occ_id: asNullableTextOrNum(r.occ_id),
    dob: asNullableText(r.dob),
    addr: asNullableText(r.addr),
    pg: asNullableTextOrNum(r.pg),
  };
}

export function parseLastSearchSnapshot(raw: string | null): LastSearchSnapshot | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || parsed.version !== 1 || parsed.hasSearched !== true) {
      return null;
    }
    const filters = sanitizeSearchFilters(parsed.filters);
    const rawResults = Array.isArray(parsed.results) ? parsed.results : [];
    const results: VoterRecord[] = [];
    for (const item of rawResults) {
      if (results.length >= MAX_CACHED_RESULTS) break;
      const clean = sanitizeVoterRecord(item);
      if (clean) results.push(clean);
    }

    if (!hasAnySearchFilterValue(filters) && results.length === 0) {
      return null;
    }

    const offsetNum =
      typeof parsed.offset === 'number' && Number.isFinite(parsed.offset) && parsed.offset >= 0
        ? Math.min(Math.floor(parsed.offset), results.length)
        : results.length;

    return {
      version: 1,
      dbId: typeof parsed.dbId === 'string' ? parsed.dbId : '',
      dbLabel: typeof parsed.dbLabel === 'string' ? parsed.dbLabel : '',
      filters,
      hasSearched: true,
      results,
      offset: offsetNum,
      hasMore: Boolean(parsed.hasMore),
      savedAt:
        typeof parsed.savedAt === 'number' && Number.isFinite(parsed.savedAt)
          ? parsed.savedAt
          : Date.now(),
    };
  } catch {
    return null;
  }
}

export function loadLastSearchSnapshot(
  storage: StorageLike | null = getDefaultStorage(),
): LastSearchSnapshot | null {
  if (!storage) return null;
  try {
    return parseLastSearchSnapshot(storage.getItem(LAST_SEARCH_CACHE_KEY));
  } catch {
    return null;
  }
}

export function saveLastSearchSnapshot(
  input: {
    dbId: string;
    dbLabel: string;
    filters: SearchFilters;
    hasSearched: boolean;
    results: VoterRecord[];
    offset: number;
    hasMore: boolean;
  },
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  if (!input.hasSearched) {
    clearLastSearchSnapshot(storage);
    return false;
  }

  const sanitizedFilters = sanitizeSearchFilters(input.filters);
  const capped = input.results.slice(0, MAX_CACHED_RESULTS);
  const attempts = [capped.length, Math.min(capped.length, 30), Math.min(capped.length, 15)];

  for (const limit of attempts) {
    const slice = capped.slice(0, limit);
    const snapshot: LastSearchSnapshot = {
      version: 1,
      dbId: input.dbId || '',
      dbLabel: input.dbLabel || '',
      filters: sanitizedFilters,
      hasSearched: true,
      results: slice,
      offset: Math.min(Math.max(0, input.offset), slice.length),
      hasMore: Boolean(input.hasMore || input.results.length > slice.length),
      savedAt: Date.now(),
    };
    try {
      storage.setItem(LAST_SEARCH_CACHE_KEY, JSON.stringify(snapshot));
      return true;
    } catch {
      // Retry with smaller slice if quota is tight
    }
  }
  return false;
}

export function clearLastSearchSnapshot(
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(LAST_SEARCH_CACHE_KEY);
  } catch {
    // ignore storage errors
  }
}

export const LAST_CONNECTED_DB_KEY = 'vk_last_connected_db_v1';

export interface LastConnectedDbMeta {
  id: string;
  label: string;
}

export function loadLastConnectedDb(
  storage: StorageLike | null = getDefaultStorage(),
): LastConnectedDbMeta | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(LAST_CONNECTED_DB_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed.id !== 'string' || !parsed.id.trim()) return null;
    return {
      id: parsed.id,
      label: typeof parsed.label === 'string' ? parsed.label : parsed.id,
    };
  } catch {
    return null;
  }
}

export function saveLastConnectedDb(
  meta: LastConnectedDbMeta,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage || !meta.id.trim()) return;
  try {
    storage.setItem(
      LAST_CONNECTED_DB_KEY,
      JSON.stringify({ id: meta.id, label: meta.label || meta.id }),
    );
  } catch {
    // ignore storage errors
  }
}

export function clearLastConnectedDb(
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(LAST_CONNECTED_DB_KEY);
  } catch {
    // ignore storage errors
  }
}

export function buildAreaFilterValue(
  areaId: string,
  areaName: string,
  hasAreaOptions: boolean,
): string {
  if (hasAreaOptions && areaId.trim()) {
    return `__area_id__:${areaId}`;
  }
  return areaId.trim() || areaName.trim();
}

