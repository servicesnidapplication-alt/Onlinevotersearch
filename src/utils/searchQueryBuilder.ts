import type { SearchFilters } from '../types/voter';
import { getDigitSearchVariants } from './bengali';

export interface VoterColumnMapping {
  id: string;
  a_id: string | null;
  s_no: string | null;
  st: string | null;
  g: string | null;
  name: string;
  v_no: string | null;
  rel: string | null;
  guard: string | null;
  mother: string | null;
  occ_id: string | null;
  dob: string | null;
  addr: string | null;
  pg: string | null;
}

export interface VoterLookupMaps {
  genderReverseMap: Map<'পুরুষ' | 'মহিলা' | 'হিজড়া', string[]>;
}

export type ColumnTypeMap = Map<string, string>;

export const STANDARD_PAGE_SIZE = 20;
export const SUPER_SPEED_PAGE_SIZE = 10;
export const STANDARD_DEBOUNCE_MS = 180;
export const SUPER_SPEED_DEBOUNCE_MS = 280;

const VALID_IDENTIFIER = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export function safeSqlIdent(name: string): string {
  if (!VALID_IDENTIFIER.test(name)) {
    throw new Error(`Invalid SQLite identifier: ${name}`);
  }
  return `"${name}"`;
}

export function getEffectivePageSize(superSpeedMode: boolean): number {
  return superSpeedMode ? SUPER_SPEED_PAGE_SIZE : STANDARD_PAGE_SIZE;
}

export function getSearchDebounceMs(superSpeedMode: boolean): number {
  return superSpeedMode ? SUPER_SPEED_DEBOUNCE_MS : STANDARD_DEBOUNCE_MS;
}

export function shouldTriggerLiveSearch(
  filters: SearchFilters,
  superSpeedMode: boolean,
): { shouldTrigger: boolean; hasAnyValue: boolean } {
  const hasAnyValue = Object.entries(filters).some(([k, v]) =>
    k === 'gender' ? v !== 'All' : v.trim().length > 0,
  );

  const shouldTrigger = Object.entries(filters).some(([k, v]) => {
    if (k === 'gender') return v !== 'All';
    if (k === 'selectedArea') return v.trim().length > 0;
    const clean = v.trim();
    if (!clean) return false;
    if (superSpeedMode) {
      // In Super Speed Mode, wait for at least 2 characters before running automatic live queries
      // so single-character scans don't hammer the database while the user is still typing.
      return clean.length >= 2;
    }
    const hasBengali = /[\u0980-\u09FF]/.test(clean);
    return hasBengali ? clean.length >= 1 : clean.length >= 2;
  });

  return { shouldTrigger, hasAnyValue };
}

export function expandDobTokenVariants(token: string): string[] {
  const baseVariants = getDigitSearchVariants(token);
  const out = new Set<string>();
  for (const v of baseVariants) {
    out.add(v);
    if (v.includes('-')) out.add(v.replace(/-/g, '/'));
    if (v.includes('/')) out.add(v.replace(/\//g, '-'));
  }
  return Array.from(out);
}

function isTextColumn(col: string, colTypes?: ColumnTypeMap): boolean {
  if (!colTypes) return false;
  const declared = (colTypes.get(col.toLowerCase()) || '').toUpperCase();
  return declared.includes('TEXT') || declared.includes('CHAR') || declared.includes('CLOB');
}

function isIntegerColumn(col: string, colTypes?: ColumnTypeMap): boolean {
  if (!colTypes) return false;
  const declared = (colTypes.get(col.toLowerCase()) || '').toUpperCase();
  return declared.includes('INT');
}

function makeTextExpr(col: string, colTypes?: ColumnTypeMap): string {
  const ident = safeSqlIdent(col);
  // Avoid wrapping TEXT columns in CAST(...) so SQLite can utilize B-tree indexes
  return isTextColumn(col, colTypes) ? ident : `CAST(${ident} AS TEXT)`;
}

/**
 * Optimized WHERE clause builder:
 * 1. Places selective equality clauses (Area ID, Gender) BEFORE expensive LIKE '%...%' scans
 *    so SQLite short-circuits early on matching rows.
 * 2. Skips redundant CAST(... AS TEXT) on TEXT columns and binds native integers on INT columns
 *    to preserve existing B-tree indexes.
 */
export function buildVoterWhereClause(
  filters: SearchFilters,
  colMap: VoterColumnMapping,
  lookups: VoterLookupMaps,
  colTypes?: ColumnTypeMap,
): { whereSql: string; params: Array<string | number> } {
  const clauses: string[] = [];
  const params: Array<string | number> = [];

  const tokenize = (raw: string): string[] =>
    raw
      .normalize('NFC')
      .trim()
      .split(/\s+/)
      .filter(Boolean);

  // 1. Selective exact equality filters FIRST (Area ID & Gender)
  const areaSel = filters.selectedArea.normalize('NFC').trim();
  let areaAddrFallback: string | null = null;
  if (areaSel) {
    if (areaSel.startsWith('__area_id__:') && colMap.a_id) {
      const targetId = areaSel.slice('__area_id__:'.length);
      if (isIntegerColumn(colMap.a_id, colTypes) && /^\d+$/.test(targetId)) {
        clauses.push(`${safeSqlIdent(colMap.a_id)} = ?`);
        params.push(Number(targetId));
      } else {
        clauses.push(`${makeTextExpr(colMap.a_id, colTypes)} = ?`);
        params.push(targetId);
      }
    } else {
      areaAddrFallback = areaSel;
    }
  }

  if (colMap.g && filters.gender && filters.gender !== 'All') {
    const gCol = colMap.g;
    const gIdent = safeSqlIdent(gCol);
    const gExpr = makeTextExpr(gCol, colTypes);
    const val = filters.gender.normalize('NFC').trim() as 'পুরুষ' | 'মহিলা' | 'হিজড়া';
    const lookupIds = lookups.genderReverseMap.get(val);

    if (lookupIds && lookupIds.length > 0) {
      if (isIntegerColumn(gCol, colTypes) && lookupIds.every((id) => /^\d+$/.test(id))) {
        clauses.push(`${gIdent} IN (${lookupIds.map(() => '?').join(', ')})`);
        for (const gid of lookupIds) params.push(Number(gid));
      } else {
        clauses.push(`${gExpr} IN (${lookupIds.map(() => '?').join(', ')})`);
        for (const gid of lookupIds) params.push(gid);
      }
    } else if (val === 'পুরুষ') {
      clauses.push(`(${gExpr} = ? OR LOWER(${gExpr}) IN ('m', 'male', '1'))`);
      params.push('পুরুষ');
    } else if (val === 'মহিলা') {
      clauses.push(`(${gExpr} = ? OR LOWER(${gExpr}) IN ('f', 'female', '2'))`);
      params.push('মহিলা');
    } else if (val === 'হিজড়া') {
      clauses.push(`(${gExpr} LIKE ? OR LOWER(${gExpr}) IN ('o', 'hijra', 'third', '3'))`);
      params.push('%হিজড়া%');
    } else {
      clauses.push(`${gExpr} = ?`);
      params.push(val);
    }
  }

  // 2. Partial substring / digit token filters
  const addPartialTokens = (
    col: string | null,
    rawValue: string,
    mode: 'text' | 'digits' | 'dob' = 'text',
  ) => {
    const tokens = tokenize(rawValue);
    if (!col || tokens.length === 0) return;
    const colExpr = makeTextExpr(col, colTypes);

    for (const token of tokens) {
      if (mode === 'digits') {
        const variants = getDigitSearchVariants(token);
        if (variants.length > 1) {
          clauses.push(`(${variants.map(() => `${colExpr} LIKE ?`).join(' OR ')})`);
          for (const v of variants) params.push(`%${v}%`);
          continue;
        }
      } else if (mode === 'dob') {
        const variants = expandDobTokenVariants(token);
        if (variants.length > 1) {
          clauses.push(`(${variants.map(() => `${colExpr} LIKE ?`).join(' OR ')})`);
          for (const v of variants) params.push(`%${v}%`);
          continue;
        }
      }
      clauses.push(`${colExpr} LIKE ?`);
      params.push(`%${token}%`);
    }
  };

  // Direct voter number filter (can short-circuit on exact integer match if numeric & >= 6 digits)
  if (filters.v_no.trim() && colMap.v_no) {
    addPartialTokens(colMap.v_no, filters.v_no, 'digits');
  }

  // Name supports multi-word mid-string partial tokens OR numeric Voter/NID match
  const nameTokens = tokenize(filters.name);
  if (nameTokens.length > 0) {
    const fullNormalized = nameTokens.join(' ');
    const isNumericQuery =
      /^[0-9০-৯]+$/.test(fullNormalized) && !filters.v_no.trim() && colMap.v_no;
    if (isNumericQuery && colMap.v_no) {
      const variants = getDigitSearchVariants(fullNormalized);
      const nameExpr = makeTextExpr(colMap.name, colTypes);
      const vnoExpr = makeTextExpr(colMap.v_no, colTypes);
      clauses.push(
        `(${nameExpr} LIKE ? OR ${variants.map(() => `${vnoExpr} LIKE ?`).join(' OR ')})`,
      );
      params.push(`%${fullNormalized}%`);
      for (const v of variants) params.push(`%${v}%`);
    } else {
      addPartialTokens(colMap.name, filters.name, 'text');
    }
  }

  addPartialTokens(colMap.guard, filters.guard, 'text');
  addPartialTokens(colMap.mother, filters.mother, 'text');
  addPartialTokens(colMap.dob, filters.dob, 'dob');

  if (areaAddrFallback) {
    addPartialTokens(colMap.addr, areaAddrFallback, 'text');
  }

  return {
    whereSql: clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '',
    params,
  };
}
