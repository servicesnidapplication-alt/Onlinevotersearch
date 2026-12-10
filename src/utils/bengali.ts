import type { VoterRecord, VoterSlipVisibility } from '../types/voter';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

/**
 * Convert English digits (0-9) to Bengali numerals (০-৯).
 */
export function toBnDigits(input: string | number | null | undefined): string {
  if (input === null || input === undefined) return '';
  return String(input).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

/**
 * Convert Bengali numerals (০-৯) to English digits (0-9) for easy copying & NID portal form filling.
 */
export function toEnDigits(input: string | number | null | undefined): string {
  if (input === null || input === undefined) return '';
  return String(input).replace(/[০-৯]/g, (ch) => {
    const idx = BN_DIGITS.indexOf(ch as (typeof BN_DIGITS)[number]);
    return idx >= 0 ? String(idx) : ch;
  });
}

/**
 * Build both English and Bengali digit variants of a numeric search query
 * so searching "1992" or "১৯৯২" matches regardless of database storage encoding.
 */
export function getDigitSearchVariants(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const en = toEnDigits(trimmed);
  const bn = toBnDigits(trimmed);
  if (en === bn) return [trimmed];
  return Array.from(new Set([trimmed, en, bn]));
}

export function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatGenderLabel(g?: string | null): string {
  if (!g) return 'অনির্ধারিত';
  const clean = g.trim().toLowerCase();
  if (clean === 'm' || clean === 'male' || clean === 'পুরুষ') return 'পুরুষ';
  if (clean === 'f' || clean === 'female' || clean === 'মহিলা') return 'মহিলা';
  if (clean === 'o' || clean === 'hijra' || clean === 'হিজড়া' || clean === 'third') return 'হিজড়া';
  return g;
}

const OCCUPATION_CODE_MAP: Record<string, string> = {
  '01': 'গৃহিণী',
  '1': 'গৃহিণী',
  '02': 'গৃহিণী',
  '2': 'গৃহিণী',
  '03': 'ছাত্র/ছাত্রী',
  '3': 'ছাত্র/ছাত্রী',
  '04': 'চাকরি',
  '4': 'চাকরি',
  '05': 'ব্যবসা',
  '5': 'ব্যবসা',
  '06': 'কৃষি',
  '6': 'কৃষি',
  '07': 'শ্রমিক',
  '7': 'শ্রমিক',
  '08': 'ব্যবসা',
  '8': 'ব্যবসা',
  '09': 'ছাত্র/ছাত্রী',
  '9': 'ছাত্র/ছাত্রী',
  '10': 'শিক্ষকতা',
  '11': 'প্রবাসী',
  '12': 'বেসরকারি চাকরি',
  '13': 'সরকারি চাকরি',
  '14': 'অবসরপ্রাপ্ত',
};

export function formatOccupationLabel(occ?: string | number | null): string {
  if (occ === null || occ === undefined) return 'সাধারণ';
  const raw = String(occ).trim();
  if (!raw) return 'সাধারণ';
  const en = toEnDigits(raw);
  return OCCUPATION_CODE_MAP[en] ?? raw;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function formatDobDdMmYyyyEn(rawDob?: string | null): string {
  if (!rawDob) return '';
  const en = toEnDigits(rawDob).trim();
  if (!en) return '';
  const parts = en.split(/[-/.]/).filter(Boolean);
  if (parts.length === 3) {
    // Handle YYYY-MM-DD -> DD-MM-YYYY
    if (parts[0].length === 4) {
      return `${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}-${parts[0]}`;
    }
    return `${parts[0].padStart(2, '0')}-${parts[1].padStart(2, '0')}-${parts[2]}`;
  }
  return en.replace(/[/.]/g, '-');
}

export function formatMandatoryNotificationText(
  voter: VoterRecord,
  adminInstruction?: string,
): { line1: string; line2: string; instruction: string; fullText: string } {
  const line1 = voter.name.trim();
  const enVoterNo = toEnDigits(voter.v_no).trim() || '—';
  const enDob = formatDobDdMmYyyyEn(voter.dob) || '—';
  const line2 = `ID : ${enVoterNo}   ${enDob}`;
  const instruction =
    (adminInstruction || '').trim() ||
    'অ্যাডমিন নির্দেশনা: ভোটার নম্বর ও জন্ম তারিখ সঠিকভাবে যাচাই করে পরবর্তী ধাপ সম্পন্ন করুন।';
  return {
    line1,
    line2,
    instruction,
    fullText: `${line1}\n${line2}\n${instruction}`,
  };
}

export function formatVoterSlipText(
  voter: VoterRecord,
  visibility: VoterSlipVisibility,
  _dbLabel?: string,
): string {
  const lines: string[] = [];
  lines.push('=== স্মার্ট ভোটার স্লিপ ===');
  lines.push(`নাম: ${toEnDigits(voter.name)}`);
  if (visibility.s_no && (voter.s_no || voter.id)) {
    lines.push(`ক্রমিক নং: ${toEnDigits(voter.s_no || voter.id)}`);
  }
  if (visibility.v_no && voter.v_no) lines.push(`ভোটার নং: ${toEnDigits(voter.v_no)}`);
  if (visibility.guard && voter.guard) lines.push(`পিতা/স্বামী: ${toEnDigits(voter.guard)}`);
  if (visibility.mother && voter.mother) lines.push(`মাতা: ${toEnDigits(voter.mother)}`);
  if (visibility.dob && voter.dob) {
    lines.push(`জন্ম তারিখ: ${formatDobDdMmYyyyEn(voter.dob) || toEnDigits(voter.dob)}`);
  }
  if (visibility.g && voter.g) lines.push(`লিঙ্গ: ${formatGenderLabel(voter.g)}`);
  if (visibility.addr && voter.addr) lines.push(`ঠিকানা: ${toEnDigits(voter.addr)}`);
  if (visibility.a_id && (voter.area_code || voter.a_id)) {
    lines.push(`এরিয়া কোড: ${toEnDigits(voter.area_code || voter.a_id)}`);
  }
  return lines.join('\n');
}
