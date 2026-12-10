import test from 'node:test';
import assert from 'node:assert/strict';
import {
  areSearchFiltersEqual,
  buildAreaFilterValue,
  clearLastConnectedDb,
  clearLastSearchSnapshot,
  EMPTY_SEARCH_FILTERS,
  hasAnySearchFilterValue,
  LAST_SEARCH_CACHE_KEY,
  loadLastConnectedDb,
  loadLastSearchSnapshot,
  MAX_CACHED_RESULTS,
  parseLastSearchSnapshot,
  saveLastConnectedDb,
  saveLastSearchSnapshot,
  type StorageLike,
} from './lastSearchCache';
import type { VoterRecord } from '../types/voter';

function createMemoryStorage(maxBytes?: number): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      if (maxBytes !== undefined && value.length > maxBytes) {
        throw new Error('QuotaExceededError');
      }
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function makeVoter(i: number): VoterRecord {
  return {
    id: i,
    s_no: String(i).padStart(4, '0'),
    name: `ভোটার ${i}`,
    v_no: `67000000${i}`,
    guard: 'মোঃ করিম',
    mother: 'রহিমা বেগম',
    dob: '01/01/1990',
    addr: 'চাষাঢ়া, নারায়ণগঞ্জ',
    g: 'মহিলা',
    occ_id: 'গৃহিণী',
    area_name: 'চাষাঢ়া',
    area_code: '0011',
  };
}

test('roundtrips latest search filters and voter results cleanly', () => {
  const storage = createMemoryStorage();
  const rows = [makeVoter(1), makeVoter(2)];

  const saved = saveLastSearchSnapshot(
    {
      dbId: 'narayanganj-5',
      dbLabel: 'নারায়ণগঞ্জ-৫',
      filters: { ...EMPTY_SEARCH_FILTERS, name: 'সায়লা', gender: 'মহিলা' },
      hasSearched: true,
      results: rows,
      offset: 2,
      hasMore: true,
    },
    storage,
  );

  assert.equal(saved, true);
  const loaded = loadLastSearchSnapshot(storage);
  assert.ok(loaded);
  assert.equal(loaded.dbId, 'narayanganj-5');
  assert.equal(loaded.filters.name, 'সায়লা');
  assert.equal(loaded.filters.gender, 'মহিলা');
  assert.equal(loaded.results.length, 2);
  assert.equal(loaded.results[0].name, 'ভোটার 1');
  assert.equal(loaded.offset, 2);
  assert.equal(loaded.hasMore, true);
});

test('caps stored results and shrinks cleanly if storage quota is tight', () => {
  const fullStorage = createMemoryStorage();
  const manyRows = Array.from({ length: MAX_CACHED_RESULTS + 40 }, (_, i) => makeVoter(i + 1));

  saveLastSearchSnapshot(
    {
      dbId: 'narayanganj-5',
      dbLabel: 'নারায়ণগঞ্জ-৫',
      filters: { ...EMPTY_SEARCH_FILTERS, gender: 'পুরুষ' },
      hasSearched: true,
      results: manyRows,
      offset: manyRows.length,
      hasMore: false,
    },
    fullStorage,
  );

  const loadedFull = loadLastSearchSnapshot(fullStorage);
  assert.ok(loadedFull);
  assert.equal(loadedFull.results.length, MAX_CACHED_RESULTS);
  assert.equal(loadedFull.hasMore, true);

  const tightStorage = createMemoryStorage(12000);
  const okTight = saveLastSearchSnapshot(
    {
      dbId: 'narayanganj-5',
      dbLabel: 'নারায়ণগঞ্জ-৫',
      filters: { ...EMPTY_SEARCH_FILTERS, gender: 'পুরুষ' },
      hasSearched: true,
      results: manyRows,
      offset: manyRows.length,
      hasMore: false,
    },
    tightStorage,
  );
  assert.equal(okTight, true);
  const loadedTight = loadLastSearchSnapshot(tightStorage);
  assert.ok(loadedTight);
  assert.ok(loadedTight.results.length <= 30 && loadedTight.results.length >= 15);
});

test('rejects malformed payloads and resets via clearLastSearchSnapshot', () => {
  assert.equal(parseLastSearchSnapshot(null), null);
  assert.equal(parseLastSearchSnapshot('{bad json'), null);
  assert.equal(parseLastSearchSnapshot(JSON.stringify({ version: 2, hasSearched: true })), null);

  const storage = createMemoryStorage();
  storage.setItem(
    LAST_SEARCH_CACHE_KEY,
    JSON.stringify({
      version: 1,
      hasSearched: true,
      filters: { ...EMPTY_SEARCH_FILTERS, gender: 'INVALID' },
      results: [],
    }),
  );
  assert.equal(loadLastSearchSnapshot(storage), null);

  saveLastSearchSnapshot(
    {
      dbId: 'narayanganj-5',
      dbLabel: 'নারায়ণগঞ্জ-৫',
      filters: { ...EMPTY_SEARCH_FILTERS, name: 'করিম' },
      hasSearched: true,
      results: [makeVoter(1)],
      offset: 1,
      hasMore: false,
    },
    storage,
  );
  assert.ok(loadLastSearchSnapshot(storage));
  clearLastSearchSnapshot(storage);
  assert.equal(loadLastSearchSnapshot(storage), null);
});

test('filter equality, last connected DB, and area filter helpers work accurately', () => {
  const a = { ...EMPTY_SEARCH_FILTERS, name: 'করিম' };
  const b = { ...EMPTY_SEARCH_FILTERS, name: 'করিম' };
  const c = { ...EMPTY_SEARCH_FILTERS, name: 'রহিম' };
  assert.equal(areSearchFiltersEqual(a, b), true);
  assert.equal(areSearchFiltersEqual(a, c), false);
  assert.equal(hasAnySearchFilterValue(EMPTY_SEARCH_FILTERS), false);
  assert.equal(hasAnySearchFilterValue(a), true);

  const storage = createMemoryStorage();
  assert.equal(loadLastConnectedDb(storage), null);
  saveLastConnectedDb({ id: 'narayanganj-5', label: 'নারায়ণগঞ্জ-৫' }, storage);
  assert.deepEqual(loadLastConnectedDb(storage), { id: 'narayanganj-5', label: 'নারায়ণগঞ্জ-৫' });
  clearLastConnectedDb(storage);
  assert.equal(loadLastConnectedDb(storage), null);

  assert.equal(buildAreaFilterValue('778', 'কান্দাপাড়া', true), '__area_id__:778');
  assert.equal(buildAreaFilterValue('কান্দাপাড়া', 'কান্দাপাড়া', false), 'কান্দাপাড়া');
});
