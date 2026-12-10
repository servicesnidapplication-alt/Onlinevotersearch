import {
  HF_DATASET_BASE,
  HF_TREE_API,
  type ConstituencyEntry,
} from '../config/constants';
import { findBdDistrict, getDivisionBnName } from '../data/bdLocations';

interface HfTreeNode {
  type: string;
  path: string;
  size?: number;
}

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

function toBnNums(val: string): string {
  return val.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

function inferMeta(path: string): {
  id: string;
  division: string;
  bnDivision: string;
  district: string;
  districtId: string;
  bnDistrict: string;
  label: string;
  bnLabel: string;
} {
  const filename = path.split('/').pop() || path;
  const stem = filename.replace(/\.(db|sqlite|sqlite3)$/i, '');
  const parts = stem.split(/[-_]/).filter(Boolean);

  // Check multi-segment district names first (e.g. coxs-bazar-1, chapai-nawabganj-2)
  let matched = parts.length >= 2 ? findBdDistrict(`${parts[0]}-${parts[1]}`) : undefined;
  let consumedParts = 2;
  if (!matched && parts.length >= 2) {
    matched = findBdDistrict(`${parts[0]}${parts[1]}`);
  }
  if (!matched && parts.length >= 1) {
    matched = findBdDistrict(parts[0]);
    consumedParts = 1;
  }

  // Fallback: inspect folder segments in path (e.g. dhaka/narayanganj/file.db)
  if (!matched) {
    const pathSegments = path.split('/').slice(0, -1);
    for (let i = pathSegments.length - 1; i >= 0; i--) {
      const segMatch = findBdDistrict(pathSegments[i]);
      if (segMatch) {
        matched = segMatch;
        consumedParts = 0;
        break;
      }
    }
  }

  const rawDistrict = matched
    ? matched.enName
    : parts[0]
      ? parts[0].charAt(0).toUpperCase() + parts[0].slice(1)
      : stem;
  const districtId = matched ? matched.id : (parts[0] || stem).toLowerCase();
  const bnDistrict = matched ? matched.bnName : rawDistrict;
  const division = matched ? matched.divisionId : 'Other';
  const bnDivision = getDivisionBnName(division);

  const suffix = consumedParts > 0 ? parts.slice(consumedParts).join('-') : stem;
  const label = suffix && consumedParts > 0 ? `${rawDistrict}-${suffix}` : matched ? rawDistrict : stem;
  const bnLabel =
    suffix && consumedParts > 0
      ? `${bnDistrict}-${toBnNums(suffix)}`
      : bnDistrict;

  return {
    id: stem,
    division,
    bnDivision,
    district: rawDistrict,
    districtId,
    bnDistrict,
    label,
    bnLabel,
  };
}

export async function discoverHuggingFaceConstituencies(
  signal?: AbortSignal,
): Promise<{ entries: ConstituencyEntry[]; fromLiveApi: boolean; error?: string }> {
  try {
    const res = await fetch(HF_TREE_API, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });

    if (!res.ok) {
      return {
        entries: [],
        fromLiveApi: false,
        error: `Hugging Face API HTTP ${res.status}`,
      };
    }

    const nodes = (await res.json()) as HfTreeNode[];
    if (!Array.isArray(nodes)) {
      return { entries: [], fromLiveApi: false, error: 'Invalid repository tree response.' };
    }

    const entries: ConstituencyEntry[] = [];
    for (const node of nodes) {
      if (node.type === 'file' && /\.(db|sqlite|sqlite3)$/i.test(node.path)) {
        const filename = node.path.split('/').pop() || node.path;
        const encodedPath = node.path
          .split('/')
          .map((seg) => encodeURIComponent(seg))
          .join('/');
        const meta = inferMeta(node.path);

        entries.push({
          id: meta.id,
          label: meta.label,
          bnLabel: meta.bnLabel,
          division: meta.division,
          bnDivision: meta.bnDivision,
          district: meta.district,
          districtId: meta.districtId,
          bnDistrict: meta.bnDistrict,
          filename,
          path: node.path,
          sizeBytes: node.size,
          url: `${HF_DATASET_BASE}/${encodedPath}`,
        });
      }
    }

    entries.sort((a, b) => a.filename.localeCompare(b.filename));
    return { entries, fromLiveApi: true };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { entries: [], fromLiveApi: false };
    }
    return {
      entries: [],
      fromLiveApi: false,
      error: err instanceof Error ? err.message : 'Unable to reach Hugging Face dataset API.',
    };
  }
}
