import { createDbWorker, type WorkerHttpvfs } from 'sql.js-httpvfs';
import {
  clearAllVaultEntries,
  findCachedVaultEntryByName,
  loadBufferFromVault,
  saveToVault,
} from './localVault';
import type {
  ActiveDatabaseInfo,
  AreaOption,
  AreaVoterStat,
  DatabaseReport,
  SearchFilters,
  VoterRecord,
} from '../types/voter';
import { toEnDigits } from '../utils/bengali';
import {
  buildVoterWhereClause,
  safeSqlIdent,
  type ColumnTypeMap,
  type VoterColumnMapping,
} from '../utils/searchQueryBuilder';

type ColumnMapping = VoterColumnMapping;

interface LookupMaps {
  areaMap: Map<string, AreaOption>;
  areaOptions: AreaOption[];
  genderMap: Map<string, string>;
  genderReverseMap: Map<'পুরুষ' | 'মহিলা' | 'হিজড়া', string[]>;
}

interface CoalescedSearchSlot {
  sql: string;
  params: Array<string | number | null>;
  resolve: (rows: Array<Record<string, unknown>> | null) => void;
  reject: (err: Error) => void;
}

class LocalWorkerClient {
  private worker: Worker;
  private reqId = 1;
  private pending = new Map<
    number,
    { resolve: (data: unknown) => void; reject: (err: Error) => void }
  >();
  private searchInFlight = false;
  private nextSearchSlot: CoalescedSearchSlot | null = null;

  constructor() {
    this.worker = new Worker(new URL('../workers/localSqlite.worker.ts', import.meta.url), {
      type: 'module',
    });
    this.worker.onmessage = (event: MessageEvent<{ id: number; ok: boolean; data?: unknown; error?: string }>) => {
      const { id, ok, data, error } = event.data;
      const entry = this.pending.get(id);
      if (!entry) return;
      this.pending.delete(id);
      if (ok) entry.resolve(data);
      else entry.reject(new Error(error || 'Local SQLite worker error'));
    };
    this.worker.onerror = (err) => {
      for (const entry of this.pending.values()) {
        entry.reject(new Error(err.message || 'Local SQLite worker crashed'));
      }
      this.pending.clear();
      if (this.nextSearchSlot) {
        this.nextSearchSlot.reject(new Error(err.message || 'Local SQLite worker crashed'));
        this.nextSearchSlot = null;
      }
      this.searchInFlight = false;
    };
  }

  private call<T>(payload: Record<string, unknown>, transfer: Transferable[] = []): Promise<T> {
    const id = this.reqId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (data: unknown) => void,
        reject,
      });
      this.worker.postMessage({ id, ...payload }, transfer);
    });
  }

  open(buffer: ArrayBuffer): Promise<boolean> {
    return this.call<boolean>({ type: 'open', buffer }, [buffer]);
  }

  exec(sql: string): Promise<Array<{ columns: string[]; values: unknown[][] }>> {
    return this.call({ type: 'exec', sql });
  }

  query(sql: string, params: Array<string | number | null> = []): Promise<Array<Record<string, unknown>>> {
    return this.call({ type: 'query', sql, params });
  }

  /**
   * Coalesces overlapping search queries so rapid typing never queues up obsolete scans in the worker.
   * Superseded queued queries resolve immediately with `null` without touching SQLite.
   */
  queryLatestSearch(
    sql: string,
    params: Array<string | number | null> = [],
  ): Promise<Array<Record<string, unknown>> | null> {
    if (!this.searchInFlight) {
      this.searchInFlight = true;
      return this.query(sql, params).finally(() => {
        this.drainNextSearchSlot();
      });
    }

    if (this.nextSearchSlot) {
      this.nextSearchSlot.resolve(null);
      this.nextSearchSlot = null;
    }

    return new Promise<Array<Record<string, unknown>> | null>((resolve, reject) => {
      this.nextSearchSlot = { sql, params, resolve, reject };
    });
  }

  private drainNextSearchSlot(): void {
    const slot = this.nextSearchSlot;
    this.nextSearchSlot = null;
    if (!slot) {
      this.searchInFlight = false;
      return;
    }
    this.query(slot.sql, slot.params)
      .then(slot.resolve, slot.reject)
      .finally(() => {
        this.drainNextSearchSlot();
      });
  }

  async close(): Promise<void> {
    if (this.nextSearchSlot) {
      this.nextSearchSlot.resolve(null);
      this.nextSearchSlot = null;
    }
    this.searchInFlight = false;
    try {
      await this.call({ type: 'close' });
    } catch {
      // ignore close errors
    } finally {
      this.pending.clear();
      this.worker.terminate();
    }
  }
}

type EngineHandle =
  | { kind: 'none' }
  | {
      kind: 'remote';
      worker: WorkerHttpvfs;
      tableName: string;
      colMap: ColumnMapping;
      colTypes: ColumnTypeMap;
      lookups: LookupMaps;
    }
  | {
      kind: 'local';
      worker: LocalWorkerClient;
      tableName: string;
      colMap: ColumnMapping;
      colTypes: ColumnTypeMap;
      lookups: LookupMaps;
    };

const REPORT_CACHE_PREFIX = 'vk_db_report_v2_';
const finalReportMemoryCache = new Map<string, DatabaseReport>();
const inFlightReportRequests = new Map<string, Promise<DatabaseReport | null>>();

function safeIdent(name: string): string {
  return safeSqlIdent(name);
}

function emptyLookups(): LookupMaps {
  return {
    areaMap: new Map(),
    areaOptions: [],
    genderMap: new Map(),
    genderReverseMap: new Map(),
  };
}

function resolveColumnMapping(columns: string[]): ColumnMapping {
  const lowerMap = new Map<string, string>();
  for (const col of columns) {
    lowerMap.set(col.toLowerCase(), col);
  }
  const pick = (...candidates: string[]): string | null => {
    for (const c of candidates) {
      const found = lowerMap.get(c.toLowerCase());
      if (found) return found;
    }
    return null;
  };

  return {
    id: pick('id', 'voter_id', 'rowid') ?? columns[0] ?? 'id',
    a_id: pick('a_id', 'area_id', 'area_code', 'ward_id'),
    s_no: pick('s_no', 'serial_no', 'sl_no', 'serial'),
    st: pick('st', 'status'),
    g: pick('g', 'gender', 'sex', 'gender_id', 'sex_id'),
    name: pick('name', 'voter_name', 'full_name') ?? columns[1] ?? columns[0] ?? 'name',
    v_no: pick('v_no', 'voter_no', 'nid', 'nid_no', 'voter_number'),
    rel: pick('rel', 'relation'),
    guard: pick('guard', 'father_name', 'guardian', 'father', 'husband_name', 'father_or_husband'),
    mother: pick('mother', 'mother_name'),
    occ_id: pick('occ_id', 'occupation_id', 'occupation'),
    dob: pick('dob', 'date_of_birth', 'birth_date'),
    addr: pick('addr', 'address', 'area', 'location', 'present_address'),
    pg: pick('pg', 'page', 'page_no'),
  };
}

function classifyGenderCategory(rawLabel: string): 'পুরুষ' | 'মহিলা' | 'হিজড়া' | null {
  const val = rawLabel.normalize('NFC').trim().toLowerCase();
  if (!val) return null;
  if (val === 'পুরুষ' || val === 'male' || val === 'm' || val.includes('পুরুষ')) {
    return 'পুরুষ';
  }
  if (val === 'মহিলা' || val === 'নারী' || val === 'female' || val === 'f' || val.includes('মহিলা')) {
    return 'মহিলা';
  }
  if (val === 'হিজড়া' || val === 'hijra' || val === 'third' || val === 'o' || val.includes('হিজ')) {
    return 'হিজড়া';
  }
  return null;
}

function coerceCellText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Uint8Array) {
    try {
      return new TextDecoder().decode(value);
    } catch {
      return null;
    }
  }
  return String(value);
}

function mapRawRow(
  row: Record<string, unknown>,
  map: ColumnMapping,
  lookups: LookupMaps,
  idx: number,
): VoterRecord {
  const getVal = (col: string | null): string | null => {
    if (!col) return null;
    return coerceCellText(row[col]);
  };
  const rawId = row[map.id];
  const safeId =
    typeof rawId === 'number' || typeof rawId === 'string'
      ? rawId
      : coerceCellText(rawId) ?? idx + 1;

  const rawAreaId = getVal(map.a_id);
  const resolvedArea = rawAreaId ? lookups.areaMap.get(rawAreaId) : undefined;
  const rawGender = getVal(map.g);
  const resolvedGender = rawGender ? lookups.genderMap.get(rawGender) ?? rawGender : null;

  return {
    id: safeId,
    a_id: rawAreaId,
    area_name: resolvedArea?.name ?? null,
    area_code: resolvedArea?.code ?? null,
    s_no: getVal(map.s_no),
    st: getVal(map.st),
    g: resolvedGender,
    name: getVal(map.name) ?? '',
    v_no: getVal(map.v_no) ?? '',
    rel: getVal(map.rel),
    guard: getVal(map.guard),
    mother: getVal(map.mother),
    occ_id: getVal(map.occ_id),
    dob: getVal(map.dob),
    addr: getVal(map.addr),
    pg: getVal(map.pg),
  };
}

let activeHandle: EngineHandle = { kind: 'none' };
let activeEpoch = 1;
const queryCache = new Map<string, { rows: VoterRecord[]; hasMore: boolean; totalEstimate: number | null }>();

export function getCurrentQueryEpoch(): number {
  return activeEpoch;
}

export function cancelInFlightQueries(): number {
  activeEpoch += 1;
  return activeEpoch;
}

export function clearInactiveCache(): void {
  queryCache.clear();
}

let remoteSearchInFlight = false;
let nextRemoteSearchSlot: {
  worker: WorkerHttpvfs;
  sql: string;
  params: Array<string | number | null>;
  resolve: (rows: Record<string, unknown>[] | null) => void;
  reject: (err: Error) => void;
} | null = null;

function drainRemoteSearchSlot(): void {
  const slot = nextRemoteSearchSlot;
  nextRemoteSearchSlot = null;
  if (!slot) {
    remoteSearchInFlight = false;
    return;
  }
  (slot.worker.db.query(slot.sql, slot.params) as Promise<Record<string, unknown>[]>)
    .then(slot.resolve, (err: unknown) =>
      slot.reject(err instanceof Error ? err : new Error(String(err))),
    )
    .finally(() => {
      drainRemoteSearchSlot();
    });
}

function runCoalescedRemoteSearch(
  worker: WorkerHttpvfs,
  sql: string,
  params: Array<string | number | null>,
): Promise<Record<string, unknown>[] | null> {
  if (!remoteSearchInFlight) {
    remoteSearchInFlight = true;
    return (worker.db.query(sql, params) as Promise<Record<string, unknown>[]>).finally(() => {
      drainRemoteSearchSlot();
    });
  }

  if (nextRemoteSearchSlot) {
    nextRemoteSearchSlot.resolve(null);
    nextRemoteSearchSlot = null;
  }

  return new Promise<Record<string, unknown>[] | null>((resolve, reject) => {
    nextRemoteSearchSlot = { worker, sql, params, resolve, reject };
  });
}

export async function unloadActiveSqliteMemoryOnly(): Promise<void> {
  cancelInFlightQueries();
  clearInactiveCache();
  if (nextRemoteSearchSlot) {
    nextRemoteSearchSlot.resolve(null);
    nextRemoteSearchSlot = null;
  }
  remoteSearchInFlight = false;

  const handle = activeHandle;
  activeHandle = { kind: 'none' };

  try {
    if (handle.kind === 'remote') {
      await handle.worker.db.close();
    } else if (handle.kind === 'local') {
      await handle.worker.close();
    }
  } catch {
    // Ignore close errors during forced teardown
  }
}

export function getEmptyDatabaseInfo(): ActiveDatabaseInfo {
  return {
    id: '',
    label: 'ডাটাবেজ নির্বাচিত নেই',
    sourceType: 'none',
    tableName: '',
    totalRows: null,
    columns: [],
    areaSuggestions: [],
    areaOptions: [],
    connectedAt: 0,
  };
}

interface RemoteProbeResult {
  originalUrl: string;
  resolvedUrl: string;
  httpStatus: number;
  sizeBytes?: number;
  pageSize: number;
}

async function probeRemoteSqliteUrl(url: string): Promise<RemoteProbeResult> {
  let resolvedUrl = url;
  let headStatus = 0;
  let sizeBytes: number | undefined;

  try {
    const headRes = await fetch(url, {
      method: 'HEAD',
      mode: 'cors',
      redirect: 'follow',
    });
    headStatus = headRes.status;
    if (headRes.url) resolvedUrl = headRes.url;

    if (!headRes.ok && headRes.status !== 405) {
      const msg = `URL check failed (HTTP ${headRes.status}) for ${url}`;
      console.error('[SQLite Probe]', msg, { resolvedUrl, headStatus });
      throw new Error(msg);
    }

    const cl = headRes.headers.get('content-length');
    if (cl && /^\d+$/.test(cl)) {
      sizeBytes = Number(cl);
    }
  } catch (err) {
    if (headStatus >= 400) throw err;
    console.warn('[SQLite Probe] HEAD fallback to Range GET for:', url, err);
  }

  const rangeRes = await fetch(resolvedUrl, {
    method: 'GET',
    mode: 'cors',
    redirect: 'follow',
    headers: { Range: 'bytes=0-63' },
  });

  if (rangeRes.url) resolvedUrl = rangeRes.url;

  if (!rangeRes.ok) {
    const msg = `Range request failed (HTTP ${rangeRes.status}) for ${resolvedUrl}`;
    console.error('[SQLite Probe]', msg, { originalUrl: url, status: rangeRes.status });
    throw new Error(msg);
  }

  const contentRange = rangeRes.headers.get('content-range');
  if (contentRange) {
    const match = /\/(\d+)$/.exec(contentRange);
    if (match?.[1]) sizeBytes = Number(match[1]);
  } else if (!sizeBytes) {
    const cl = rangeRes.headers.get('content-length');
    if (cl && /^\d+$/.test(cl)) sizeBytes = Number(cl);
  }

  const buf = new Uint8Array(await rangeRes.arrayBuffer());
  if (buf.length < 20) {
    throw new Error(`Invalid SQLite response (${buf.length} bytes) from ${resolvedUrl}`);
  }

  const magic = new TextDecoder().decode(buf.subarray(0, 15));
  if (magic !== 'SQLite format 3') {
    throw new Error(`File at ${resolvedUrl} is not a valid SQLite 3 database.`);
  }

  const rawPageSize = (buf[16] << 8) | buf[17];
  const parsedPageSize = rawPageSize === 1 ? 65536 : rawPageSize;
  const pageSize =
    parsedPageSize >= 512 && parsedPageSize <= 65536 && (parsedPageSize & (parsedPageSize - 1)) === 0
      ? parsedPageSize
      : 4096;

  return {
    originalUrl: url,
    resolvedUrl,
    httpStatus: rangeRes.status,
    sizeBytes,
    pageSize,
  };
}

function buildLookupMapsFromRows(
  areaRows: Array<Record<string, unknown>>,
  genderRows: Array<Record<string, unknown>>,
): LookupMaps {
  const areaMap = new Map<string, AreaOption>();
  const areaOptions: AreaOption[] = [];

  for (const row of areaRows) {
    const keys = Object.keys(row);
    const idCol = keys.find((k) => k.toLowerCase() === 'id') ?? keys[0];
    const nameCol =
      keys.find((k) => /name|area/i.test(k) && !/code|id/i.test(k)) ??
      keys.find((k) => /voter_area_name/i.test(k)) ??
      keys[1];
    const codeCol = keys.find((k) => /code/i.test(k)) ?? keys[2];

    const id = coerceCellText(idCol ? row[idCol] : null) ?? '';
    const name = coerceCellText(nameCol ? row[nameCol] : null) ?? '';
    const code = coerceCellText(codeCol ? row[codeCol] : null) ?? '';
    if (!id || !name) continue;
    const option: AreaOption = { id, name, code };
    areaMap.set(id, option);
    areaOptions.push(option);
  }

  const genderMap = new Map<string, string>();
  const genderReverseMap = new Map<'পুরুষ' | 'মহিলা' | 'হিজড়া', string[]>();

  for (const row of genderRows) {
    const keys = Object.keys(row);
    const idCol = keys.find((k) => k.toLowerCase() === 'id') ?? keys[0];
    const labelCol = keys.find((k) => /gender|sex|name|label/i.test(k)) ?? keys[1];

    const id = coerceCellText(idCol ? row[idCol] : null) ?? '';
    const label = coerceCellText(labelCol ? row[labelCol] : null) ?? '';
    if (!id || !label) continue;
    genderMap.set(id, label);
    const category = classifyGenderCategory(label);
    if (category) {
      const existing = genderReverseMap.get(category) ?? [];
      if (!existing.includes(id)) existing.push(id);
      genderReverseMap.set(category, existing);
    }
  }

  return { areaMap, areaOptions, genderMap, genderReverseMap };
}

async function inspectSchemaWithRunner(
  runQuery: (sql: string, params?: Array<string | number | null>) => Promise<Array<Record<string, unknown>>>,
  isRemote: boolean,
): Promise<{
  tableName: string;
  columns: string[];
  colTypes: ColumnTypeMap;
  totalRows: number | null;
  areaSuggestions: string[];
  areaOptions: AreaOption[];
  lookups: LookupMaps;
}> {
  const tables = (await runQuery(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
  )) as Array<{ name: string }>;

  const candidate =
    tables.find((t) => t.name.toLowerCase() === 'voters')?.name ??
    tables.find((t) => /voter|nid|citizen/i.test(t.name))?.name ??
    tables[0]?.name;

  if (!candidate) {
    throw new Error('No readable data tables found inside this SQLite database.');
  }

  const info = (await runQuery(`PRAGMA table_info(${safeIdent(candidate)})`)) as Array<{
    name: string;
    type?: string;
  }>;
  const columns = info.map((c) => c.name);
  const colTypes: ColumnTypeMap = new Map(
    info.map((c) => [c.name.toLowerCase(), String(c.type || '')]),
  );
  const colMap = resolveColumnMapping(columns);

  const areaTable = tables.find(
    (t) => t.name !== candidate && /areas?_lookup|^areas?$/i.test(t.name),
  )?.name;
  const genderTable = tables.find(
    (t) => t.name !== candidate && /genders?_lookup|^genders?$/i.test(t.name),
  )?.name;

  let areaRows: Array<Record<string, unknown>> = [];
  let genderRows: Array<Record<string, unknown>> = [];

  if (areaTable) {
    try {
      areaRows = await runQuery(`SELECT * FROM ${safeIdent(areaTable)} ORDER BY 1 ASC LIMIT 2000`);
    } catch {
      areaRows = [];
    }
  }

  if (genderTable) {
    try {
      genderRows = await runQuery(`SELECT * FROM ${safeIdent(genderTable)} LIMIT 50`);
    } catch {
      genderRows = [];
    }
  }

  const lookups = buildLookupMapsFromRows(areaRows, genderRows);

  let totalRows: number | null = null;
  try {
    const hasStat = (await runQuery(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='sqlite_stat1'",
    )) as Array<{ name: string }>;
    if (hasStat.length > 0) {
      const statRows = (await runQuery(
        'SELECT stat FROM sqlite_stat1 WHERE tbl = ? LIMIT 1',
        [candidate],
      )) as Array<{ stat?: string }>;
      const firstNum = String(statRows[0]?.stat ?? '').trim().split(/\s+/)[0];
      if (firstNum && /^\d+$/.test(firstNum)) {
        totalRows = Number(firstNum);
      }
    }
  } catch {
    totalRows = null;
  }

  if (totalRows === null) {
    try {
      if (isRemote) {
        // O(log N) B-tree lookup on remote HTTP-VFS — never run a full-table COUNT(*) on connect
        const maxRes = (await runQuery(
          `SELECT MAX(rowid) as cnt FROM ${safeIdent(candidate)}`,
        )) as Array<{ cnt: number | string | null }>;
        totalRows = maxRes[0]?.cnt ? Number(maxRes[0].cnt) : null;
      } else {
        const countRes = (await runQuery(`SELECT COUNT(*) as cnt FROM ${safeIdent(candidate)}`)) as Array<{
          cnt: number | string;
        }>;
        totalRows = Number(countRes[0]?.cnt ?? 0);
      }
    } catch {
      totalRows = null;
    }
  }

  let areaSuggestions: string[] = [];
  if (lookups.areaOptions.length > 0) {
    areaSuggestions = lookups.areaOptions.map((a) =>
      a.code ? `${a.name} (${a.code})` : a.name,
    );
  } else if (colMap.addr) {
    try {
      const addrIdent = safeIdent(colMap.addr);
      const addrQuery = isRemote
        ? `SELECT DISTINCT CAST(${addrIdent} AS TEXT) as addr FROM (SELECT ${addrIdent} FROM ${safeIdent(
            candidate,
          )} WHERE ${addrIdent} IS NOT NULL LIMIT 400) WHERE CAST(${addrIdent} AS TEXT) != '' LIMIT 80`
        : `SELECT DISTINCT CAST(${addrIdent} AS TEXT) as addr FROM ${safeIdent(
            candidate,
          )} WHERE ${addrIdent} IS NOT NULL AND CAST(${addrIdent} AS TEXT) != '' LIMIT 100`;
      const addrRows = (await runQuery(addrQuery)) as Array<{ addr: string }>;
      areaSuggestions = addrRows.map((r) => String(r.addr)).filter(Boolean);
    } catch {
      areaSuggestions = [];
    }
  }

  return {
    tableName: candidate,
    columns,
    colTypes,
    totalRows,
    areaSuggestions,
    areaOptions: lookups.areaOptions,
    lookups,
  };
}

export async function connectRemoteDatabase(
  url: string,
  label: string,
  id: string,
  sizeBytes?: number,
): Promise<ActiveDatabaseInfo> {
  // Check if this .db file is already cached locally in OPFS / IndexedDB for millisecond searches
  const expectedFilename = decodeURIComponent(url.split('/').pop() || `${id}.db`);
  const cachedVault = await findCachedVaultEntryByName(expectedFilename);
  if (cachedVault) {
    const loaded = await loadBufferFromVault(cachedVault.id);
    if (loaded) {
      return connectLocalBufferDatabase(loaded.buffer, label, id, 'local-vault');
    }
  }

  await unloadActiveSqliteMemoryOnly();
  const epochAtStart = activeEpoch;

  const probe = await probeRemoteSqliteUrl(url);
  if (epochAtStart !== activeEpoch) {
    throw new Error('Database switch superseded by a newer request.');
  }

  const safeVirtualFilename =
    (id || 'voter_db').replace(/[^a-zA-Z0-9._-]/g, '_') + '.db';

  // Match the SQLite database pageSize so sql.js-httpvfs B-tree hops stay minimal with zero chunk warnings
  const requestChunkSize = probe.pageSize;

  const worker = await createDbWorker(
    [
      {
        from: 'inline',
        config: {
          serverMode: 'full',
          requestChunkSize,
          url: probe.resolvedUrl,
        },
        virtualFilename: safeVirtualFilename,
      },
    ],
    '/sqlite/sqlite.worker.js',
    '/sqlite/sql-wasm.wasm',
  );

  if (epochAtStart !== activeEpoch) {
    try {
      await worker.db.close();
    } catch {
      // ignore
    }
    throw new Error('Database switch superseded by a newer request.');
  }

  try {
    const { tableName, columns, colTypes, totalRows, areaSuggestions, areaOptions, lookups } =
      await inspectSchemaWithRunner(
        (sql, params) =>
          (params && params.length > 0
            ? worker.db.query(sql, params)
            : worker.db.query(sql)) as Promise<Array<Record<string, unknown>>>,
        true,
      );
    const colMap = resolveColumnMapping(columns);
    activeHandle = { kind: 'remote', worker, tableName, colMap, colTypes, lookups };

    return {
      id,
      label,
      sourceType: 'remote-httpvfs',
      url,
      tableName,
      totalRows,
      sizeBytes: sizeBytes ?? probe.sizeBytes,
      columns,
      areaSuggestions,
      areaOptions,
      connectedAt: Date.now(),
    };
  } catch (err) {
    try {
      await worker.db.close();
    } catch {
      // ignore
    }
    console.error('[SQLite Remote Open Failed]', {
      url,
      resolvedUrl: probe.resolvedUrl,
      httpStatus: probe.httpStatus,
      err,
    });
    const detail = err instanceof Error ? err.message : 'Unable to open remote SQLite database.';
    throw new Error(`${detail} [URL: ${url}, HTTP ${probe.httpStatus}]`);
  }
}

export async function downloadRemoteDbToVault(
  url: string,
  filename: string,
  label: string,
  onProgress?: (loadedBytes: number, totalBytes: number | null) => void,
  options?: { singleFileOnly?: boolean; activeId?: string },
): Promise<ActiveDatabaseInfo> {
  const res = await fetch(url, { mode: 'cors', redirect: 'follow' });
  if (!res.ok) {
    throw new Error(`Download failed (HTTP ${res.status}) for ${url}`);
  }

  const totalHeader = res.headers.get('content-length');
  const totalBytes = totalHeader && /^\d+$/.test(totalHeader) ? Number(totalHeader) : null;

  let buffer: ArrayBuffer;
  if (res.body) {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        onProgress?.(loaded, totalBytes);
      }
    }

    const merged = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    buffer = merged.buffer;
  } else {
    buffer = await res.arrayBuffer();
    onProgress?.(buffer.byteLength, totalBytes ?? buffer.byteLength);
  }

  if (options?.singleFileOnly) {
    await clearAllVaultEntries();
  }

  const vaultEntry = await saveToVault(filename, buffer.slice(0));
  return connectLocalBufferDatabase(
    buffer,
    label || filename,
    options?.activeId || vaultEntry.id,
    'local-vault',
  );
}

export async function connectLocalBufferDatabase(
  buffer: ArrayBuffer,
  label: string,
  id: string,
  sourceType: 'local-file' | 'local-vault' = 'local-file',
): Promise<ActiveDatabaseInfo> {
  await unloadActiveSqliteMemoryOnly();
  const epochAtStart = activeEpoch;
  const byteLength = buffer.byteLength;

  const worker = new LocalWorkerClient();
  await worker.open(buffer);

  if (epochAtStart !== activeEpoch) {
    await worker.close();
    throw new Error('Database switch superseded by a newer request.');
  }

  try {
    const { tableName, columns, colTypes, totalRows, areaSuggestions, areaOptions, lookups } =
      await inspectSchemaWithRunner((sql, params) => worker.query(sql, params), false);
    const colMap = resolveColumnMapping(columns);
    activeHandle = { kind: 'local', worker, tableName, colMap, colTypes, lookups };

    return {
      id,
      label,
      sourceType,
      tableName,
      totalRows,
      sizeBytes: byteLength,
      columns,
      areaSuggestions,
      areaOptions,
      connectedAt: Date.now(),
    };
  } catch (err) {
    await worker.close();
    throw err;
  }
}

function cacheSearchResult(
  cacheKey: string,
  rows: VoterRecord[],
  hasMore: boolean,
  totalEstimate: number | null,
): void {
  if (queryCache.has(cacheKey)) {
    queryCache.delete(cacheKey);
  } else if (queryCache.size >= 80) {
    const oldestKey = queryCache.keys().next().value;
    if (oldestKey !== undefined) queryCache.delete(oldestKey);
  }
  queryCache.set(cacheKey, { rows, hasMore, totalEstimate });
}

export async function queryVotersPage(
  filters: SearchFilters,
  limit = 15,
  offset = 0,
  epochSnapshot = activeEpoch,
): Promise<{ rows: VoterRecord[]; hasMore: boolean; totalCount: number | null; canceled: boolean }> {
  if (epochSnapshot !== activeEpoch) {
    return { rows: [], hasMore: false, totalCount: null, canceled: true };
  }

  if (activeHandle.kind === 'none') {
    return { rows: [], hasMore: false, totalCount: 0, canceled: false };
  }

  const safeLimit = Math.max(1, Math.floor(Number(limit) || 15));
  const safeOffset = Math.max(0, Math.floor(Number(offset) || 0));

  const cacheKey = JSON.stringify({
    dbId: activeHandle.tableName,
    filters,
    limit: safeLimit,
    offset: safeOffset,
  });
  const cached = queryCache.get(cacheKey);
  if (cached) {
    // Refresh LRU recency
    queryCache.delete(cacheKey);
    queryCache.set(cacheKey, cached);
    return {
      rows: cached.rows,
      hasMore: cached.hasMore,
      totalCount: cached.totalEstimate,
      canceled: false,
    };
  }

  const { tableName, colMap, colTypes, lookups } = activeHandle;
  const { whereSql, params } = buildVoterWhereClause(filters, colMap, lookups, colTypes);
  const fetchLimit = safeLimit + 1;
  const sql = `SELECT * FROM ${safeIdent(tableName)} ${whereSql} LIMIT ? OFFSET ?`;

  if (activeHandle.kind === 'remote') {
    const rawRows = await runCoalescedRemoteSearch(activeHandle.worker, sql, [
      ...params,
      fetchLimit,
      safeOffset,
    ]);

    if (rawRows === null || epochSnapshot !== activeEpoch) {
      return { rows: [], hasMore: false, totalCount: null, canceled: true };
    }

    const hasMore = rawRows.length > safeLimit;
    const sliced = rawRows.slice(0, safeLimit);
    const totalCount = !hasMore ? safeOffset + sliced.length : null;
    const mapped = sliced.map((r, i) => mapRawRow(r, colMap, lookups, safeOffset + i));
    cacheSearchResult(cacheKey, mapped, hasMore, totalCount);
    return { rows: mapped, hasMore, totalCount, canceled: false };
  }

  // Local Web Worker SQLite: LIMIT+1 only (zero COUNT(*) full-table scan!) + coalesced query slot
  const rawRows = await activeHandle.worker.queryLatestSearch(sql, [
    ...params,
    fetchLimit,
    safeOffset,
  ]);

  if (rawRows === null || epochSnapshot !== activeEpoch) {
    return { rows: [], hasMore: false, totalCount: null, canceled: true };
  }

  const hasMore = rawRows.length > safeLimit;
  const sliced = rawRows.slice(0, safeLimit);
  const totalCount = !hasMore ? safeOffset + sliced.length : null;
  const mapped = sliced.map((r, i) => mapRawRow(r, colMap, lookups, safeOffset + i));
  cacheSearchResult(cacheKey, mapped, hasMore, totalCount);
  return { rows: mapped, hasMore, totalCount, canceled: false };
}

function runRawQuery(
  sql: string,
  params: Array<string | number | null> = [],
): Promise<Array<Record<string, unknown>>> {
  if (activeHandle.kind === 'none') return Promise.resolve([]);
  if (activeHandle.kind === 'remote') {
    return (params.length > 0
      ? activeHandle.worker.db.query(sql, params)
      : activeHandle.worker.db.query(sql)) as Promise<Array<Record<string, unknown>>>;
  }
  return activeHandle.worker.query(sql, params);
}

export function clearDatabaseReportCache(dbId?: string): void {
  if (dbId) {
    finalReportMemoryCache.delete(dbId);
    try {
      localStorage.removeItem(`${REPORT_CACHE_PREFIX}${dbId}`);
    } catch {
      // ignore storage errors
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('vk:db-report-cleared', { detail: { dbId } }));
    }
    return;
  }
  finalReportMemoryCache.clear();
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(REPORT_CACHE_PREFIX)) keysToRemove.push(k);
    }
    for (const k of keysToRemove) localStorage.removeItem(k);
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('vk:db-report-cleared', { detail: { dbId: null } }));
  }
}

export function getCachedDatabaseReportById(dbId: string): DatabaseReport | null {
  if (!dbId) return null;
  const mem = finalReportMemoryCache.get(dbId);
  if (mem && mem.genderBreakdownLoaded) {
    return mem;
  }
  try {
    const raw = localStorage.getItem(`${REPORT_CACHE_PREFIX}${dbId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DatabaseReport;
    if (parsed && parsed.dbId === dbId && parsed.genderBreakdownLoaded) {
      finalReportMemoryCache.set(dbId, parsed);
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function getCachedDatabaseReport(dbInfo: ActiveDatabaseInfo): DatabaseReport | null {
  return getCachedDatabaseReportById(dbInfo.id);
}

function saveCachedDatabaseReport(report: DatabaseReport): void {
  finalReportMemoryCache.set(report.dbId, report);
  try {
    if (report.genderBreakdownLoaded) {
      localStorage.setItem(`${REPORT_CACHE_PREFIX}${report.dbId}`, JSON.stringify(report));
    }
  } catch {
    // ignore quota issues
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('vk:db-report-updated', { detail: { dbId: report.dbId } }));
  }
}

function resolveGenderBucket(rawGenderVal: string | null, lookups: LookupMaps): 'male' | 'female' | 'other' {
  if (!rawGenderVal) return 'other';
  const mapped = lookups.genderMap.get(rawGenderVal) ?? rawGenderVal;
  const cat = classifyGenderCategory(mapped);
  if (cat === 'পুরুষ') return 'male';
  if (cat === 'মহিলা') return 'female';
  return 'other';
}

export async function loadDatabaseReport(
  dbInfo: ActiveDatabaseInfo,
  includeFullGenderScan = true,
): Promise<DatabaseReport | null> {
  if (activeHandle.kind === 'none' || dbInfo.sourceType === 'none') return null;

  // Return permanently cached final report until user explicitly switches/turns off the DB switch
  const cached = getCachedDatabaseReport(dbInfo);
  if (cached) {
    return cached;
  }

  const existingInFlight = inFlightReportRequests.get(dbInfo.id);
  if (existingInFlight) {
    return existingInFlight;
  }

  const task = computeDatabaseReportOnce(dbInfo, includeFullGenderScan).finally(() => {
    inFlightReportRequests.delete(dbInfo.id);
  });
  inFlightReportRequests.set(dbInfo.id, task);
  return task;
}

async function computeDatabaseReportOnce(
  dbInfo: ActiveDatabaseInfo,
  includeFullGenderScan: boolean,
): Promise<DatabaseReport | null> {
  if (activeHandle.kind === 'none' || dbInfo.sourceType === 'none') return null;

  const { tableName, colMap, lookups } = activeHandle;
  const shouldScanGender = includeFullGenderScan || activeHandle.kind === 'local';

  if (shouldScanGender && colMap.g) {
    const areaExpr = colMap.a_id
      ? `COALESCE(CAST(${safeIdent(colMap.a_id)} AS TEXT), '')`
      : colMap.addr
        ? `COALESCE(CAST(${safeIdent(colMap.addr)} AS TEXT), '')`
        : `''`;
    const genderExpr = `COALESCE(CAST(${safeIdent(colMap.g)} AS TEXT), '')`;

    const rows = await runRawQuery(
      `SELECT ${areaExpr} AS area_key, ${genderExpr} AS g_key, COUNT(*) AS cnt FROM ${safeIdent(
        tableName,
      )} GROUP BY ${areaExpr}, ${genderExpr}`,
    );

    let totalVoters = 0;
    let maleVoters = 0;
    let femaleVoters = 0;
    const byArea = new Map<string, { total: number; male: number; female: number }>();

    for (const r of rows) {
      const areaKey = String(r.area_key ?? '');
      const gKey = String(r.g_key ?? '');
      const cnt = Number(r.cnt ?? 0);
      totalVoters += cnt;

      const bucket = resolveGenderBucket(gKey, lookups);
      if (bucket === 'male') maleVoters += cnt;
      else if (bucket === 'female') femaleVoters += cnt;

      const acc = byArea.get(areaKey) ?? { total: 0, male: 0, female: 0 };
      acc.total += cnt;
      if (bucket === 'male') acc.male += cnt;
      else if (bucket === 'female') acc.female += cnt;
      byArea.set(areaKey, acc);
    }

    const areas: AreaVoterStat[] = [];
    if (lookups.areaOptions.length > 0) {
      for (const opt of lookups.areaOptions) {
        const counts = byArea.get(opt.id) ?? { total: 0, male: 0, female: 0 };
        areas.push({
          id: opt.id,
          name: opt.name,
          code: opt.code,
          total: counts.total,
          male: counts.male,
          female: counts.female,
        });
      }
    } else {
      for (const [key, counts] of byArea.entries()) {
        areas.push({
          id: key,
          name: key || 'অনির্ধারিত এলাকা',
          code: '',
          total: counts.total,
          male: counts.male,
          female: counts.female,
        });
      }
    }

    const report: DatabaseReport = {
      dbId: dbInfo.id,
      totalVoters,
      maleVoters,
      femaleVoters,
      areas,
      genderBreakdownLoaded: true,
    };
    saveCachedDatabaseReport(report);
    return report;
  }

  if (colMap.a_id) {
    const areaExpr = `COALESCE(CAST(${safeIdent(colMap.a_id)} AS TEXT), '')`;
    const rows = await runRawQuery(
      `SELECT ${areaExpr} AS area_key, COUNT(*) AS cnt FROM ${safeIdent(
        tableName,
      )} GROUP BY ${areaExpr}`,
    );

    let totalVoters = 0;
    const totalsByArea = new Map<string, number>();
    for (const r of rows) {
      const key = String(r.area_key ?? '');
      const cnt = Number(r.cnt ?? 0);
      totalVoters += cnt;
      totalsByArea.set(key, cnt);
    }

    const areas: AreaVoterStat[] =
      lookups.areaOptions.length > 0
        ? lookups.areaOptions.map((opt) => ({
            id: opt.id,
            name: opt.name,
            code: opt.code,
            total: totalsByArea.get(opt.id) ?? 0,
            male: null,
            female: null,
          }))
        : Array.from(totalsByArea.entries()).map(([key, total]) => ({
            id: key,
            name: key || 'অনির্ধারিত এলাকা',
            code: '',
            total,
            male: null,
            female: null,
          }));

    return {
      dbId: dbInfo.id,
      totalVoters,
      maleVoters: null,
      femaleVoters: null,
      areas,
      genderBreakdownLoaded: false,
    };
  }

  return {
    dbId: dbInfo.id,
    totalVoters: dbInfo.totalRows ?? 0,
    maleVoters: null,
    femaleVoters: null,
    areas: [],
    genderBreakdownLoaded: false,
  };
}

export async function fetchSingleAreaGenderStat(
  areaId: string,
): Promise<{ total: number; male: number; female: number } | null> {
  if (activeHandle.kind === 'none') return null;
  const { tableName, colMap, lookups } = activeHandle;
  if (!colMap.a_id || !colMap.g) return null;

  const gExpr = `COALESCE(CAST(${safeIdent(colMap.g)} AS TEXT), '')`;
  const rows = await runRawQuery(
    `SELECT ${gExpr} AS g_key, COUNT(*) AS cnt FROM ${safeIdent(
      tableName,
    )} WHERE CAST(${safeIdent(colMap.a_id)} AS TEXT) = ? GROUP BY ${gExpr}`,
    [areaId],
  );

  let total = 0;
  let male = 0;
  let female = 0;
  for (const r of rows) {
    const cnt = Number(r.cnt ?? 0);
    total += cnt;
    const bucket = resolveGenderBucket(String(r.g_key ?? ''), lookups);
    if (bucket === 'male') male += cnt;
    else if (bucket === 'female') female += cnt;
  }
  return { total, male, female };
}

export function getNormalizedVoterNumber(vNo?: string | null): string {
  return toEnDigits(vNo);
}
