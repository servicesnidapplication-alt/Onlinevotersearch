import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVoterWhereClause,
  getEffectivePageSize,
  getSearchDebounceMs,
  shouldTriggerLiveSearch,
  type ColumnTypeMap,
  type VoterColumnMapping,
} from './searchQueryBuilder';
import type { SearchFilters } from '../types/voter';

const BASE_FILTERS: SearchFilters = {
  name: '',
  guard: '',
  mother: '',
  gender: 'All',
  dob: '',
  v_no: '',
  selectedArea: '',
};

const COL_MAP: VoterColumnMapping = {
  id: 'id',
  a_id: 'a_id',
  s_no: 's_no',
  st: 'st',
  g: 'g',
  name: 'name',
  v_no: 'v_no',
  rel: 'rel',
  guard: 'guard',
  mother: 'mother',
  occ_id: 'occ_id',
  dob: 'dob',
  addr: 'addr',
  pg: 'pg',
};

const COL_TYPES: ColumnTypeMap = new Map([
  ['id', 'INTEGER'],
  ['a_id', 'INTEGER'],
  ['g', 'INTEGER'],
  ['name', 'TEXT'],
  ['v_no', 'TEXT'],
  ['guard', 'TEXT'],
  ['mother', 'TEXT'],
  ['dob', 'TEXT'],
  ['addr', 'TEXT'],
]);

test('Super Speed Mode uses smaller page size and higher coalesce debounce', () => {
  assert.equal(getEffectivePageSize(true), 10);
  assert.equal(getEffectivePageSize(false), 20);
  assert.ok(getSearchDebounceMs(true) > getSearchDebounceMs(false));
});

test('shouldTriggerLiveSearch requires >=2 chars in Super Speed Mode for text inputs', () => {
  const singleBn = { ...BASE_FILTERS, name: 'আ' };
  assert.equal(shouldTriggerLiveSearch(singleBn, true).shouldTrigger, false);
  assert.equal(shouldTriggerLiveSearch(singleBn, false).shouldTrigger, true);

  const twoBn = { ...BASE_FILTERS, name: 'আম' };
  assert.equal(shouldTriggerLiveSearch(twoBn, true).shouldTrigger, true);

  const areaSelected = { ...BASE_FILTERS, selectedArea: '__area_id__:5' };
  assert.equal(shouldTriggerLiveSearch(areaSelected, true).shouldTrigger, true);

  const genderSelected = { ...BASE_FILTERS, gender: 'মহিলা' };
  assert.equal(shouldTriggerLiveSearch(genderSelected, true).shouldTrigger, true);
});

test('buildVoterWhereClause places equality clauses before LIKE and avoids CAST on TEXT columns', () => {
  const genderReverseMap = new Map<'পুরুষ' | 'মহিলা' | 'হিজড়া', string[]>([
    ['মহিলা', ['2']],
  ]);

  const { whereSql, params } = buildVoterWhereClause(
    {
      ...BASE_FILTERS,
      name: 'রহিমা',
      gender: 'মহিলা',
      selectedArea: '__area_id__:12',
    },
    COL_MAP,
    { genderReverseMap },
    COL_TYPES,
  );

  assert.equal(
    whereSql,
    'WHERE "a_id" = ? AND "g" IN (?) AND "name" LIKE ?',
  );
  assert.deepEqual(params, [12, 2, '%রহিমা%']);
});

test('buildVoterWhereClause expands Bengali and English digits for numeric and DOB queries', () => {
  const { whereSql, params } = buildVoterWhereClause(
    {
      ...BASE_FILTERS,
      name: '1992',
      dob: '15-08',
    },
    COL_MAP,
    { genderReverseMap: new Map() },
    COL_TYPES,
  );

  assert.match(whereSql, /"name" LIKE \? OR "v_no" LIKE \? OR "v_no" LIKE \?/);
  assert.ok(params.includes('%1992%'));
  assert.ok(params.includes('%১৯৯২%'));
  assert.ok(params.includes('%15/08%'));
  assert.ok(params.includes('%১৫-০৮%'));
});
