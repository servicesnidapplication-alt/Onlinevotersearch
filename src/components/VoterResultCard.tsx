import { memo } from 'react';
import {
  Briefcase,
  Calendar,
  Copy,
  Download,
  Eye,
  FileText,
  Hash,
  Home,
  MapPin,
  User,
  Users,
} from 'lucide-react';
import { EC_LOGO_PATH, NID_CLAIM_URL } from '../config/constants';
import type { VoterRecord, VoterSlipVisibility } from '../types/voter';
import {
  copyToClipboard,
  formatGenderLabel,
  formatOccupationLabel,
  formatVoterSlipText,
  toBnDigits,
  toEnDigits,
} from '../utils/bengali';

interface VoterResultCardProps {
  voter: VoterRecord;
  onOpenSlip: (voter: VoterRecord) => void;
  onNidPortalClick?: (voter: VoterRecord) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

const FULL_VISIBILITY: VoterSlipVisibility = {
  s_no: true,
  v_no: true,
  guard: true,
  mother: true,
  dob: true,
  g: true,
  addr: true,
  pg: true,
  a_id: true,
};

export const VoterResultCard = memo(function VoterResultCard({
  voter,
  onOpenSlip,
  onNidPortalClick,
  onNotify,
}: VoterResultCardProps) {
  const enVoterNo = toEnDigits(voter.v_no);
  const bnVoterNo = toBnDigits(voter.v_no);
  const enDob = toEnDigits(voter.dob);
  const bnDob = toBnDigits(voter.dob);
  const serialBn = toBnDigits(voter.s_no || voter.id);
  const genderLabel = formatGenderLabel(voter.g);
  const occupationLabel = formatOccupationLabel(voter.occ_id);
  const areaShort =
    voter.area_name || (voter.addr ? voter.addr.split(',')[0]?.trim() : 'নির্ধারিত এলাকা');
  const areaCodeDisplay = voter.area_code || voter.a_id;

  const handleCopy = async (label: string, text: string) => {
    if (!text) return;
    const ok = await copyToClipboard(text);
    if (ok) onNotify(`${label} কপি হয়েছে: ${text}`, 'success');
  };

  const handleCopyFullCard = async () => {
    const text = formatVoterSlipText(voter, FULL_VISIBILITY);
    const ok = await copyToClipboard(text);
    if (ok) onNotify(`${voter.name}-এর সম্পূর্ণ তথ্য কপি হয়েছে`, 'success');
  };

  const handleOpenNidPortal = async () => {
    if (enVoterNo) {
      await copyToClipboard(enVoterNo);
      onNotify(`ভোটার নম্বর (ইংরেজি) কপি হয়েছে: ${enVoterNo}`, 'success');
    }
    onNidPortalClick?.(voter);
  };

  const genderBadgeClasses =
    genderLabel === 'মহিলা'
      ? 'bg-rose-50 border-rose-200 text-rose-700'
      : genderLabel === 'পুরুষ'
        ? 'bg-sky-50 border-sky-200 text-sky-700'
        : 'bg-violet-50 border-violet-200 text-violet-700';

  return (
    <article className="voter-card-perf bg-white rounded-[26px] border border-[#DCE8E4] shadow-[0_4px_16px_rgba(15,23,42,0.05)] p-4 sm:p-5 space-y-3.5 transition-shadow hover:shadow-[0_8px_22px_rgba(15,23,42,0.08)]">
      {/* Top Row: Serial Tag + Name + Copy Button */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EAF4F0] text-[#115E46] text-xs font-bold tabular-nums">
            <Hash className="w-3 h-3" />
            <span>ক্রমিক নং: {serialBn}</span>
          </div>
          <h3 className="text-lg sm:text-xl font-bold text-slate-900 mt-1.5 leading-snug">
            {voter.name}
          </h3>
        </div>

        <button
          type="button"
          onClick={handleCopyFullCard}
          aria-label="Copy full voter details"
          title="সম্পূর্ণ তথ্য কপি করুন"
          className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 active:scale-95 flex items-center justify-center shrink-0 transition-all"
        >
          <Copy className="w-4 h-4" />
        </button>
      </div>

      {/* Voter Number Highlight Box */}
      <button
        type="button"
        onClick={() => handleCopy('ভোটার নম্বর (EN)', enVoterNo)}
        title="ইংরেজি ডিজিটে কপি করতে ট্যাপ করুন"
        className="w-full text-left rounded-2xl bg-[#EFF9F4] hover:bg-[#E5F6EE] border border-[#BCE5D1] px-3.5 py-3 flex items-center gap-3 transition-colors active:scale-[0.99]"
      >
        <FileText className="w-5 h-5 text-[#136F50] shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-[#136F50]">ভোটার নম্বর</p>
          <p className="text-base sm:text-lg font-bold text-[#D92D20] tabular-nums tracking-wide truncate">
            {bnVoterNo || '—'}
          </p>
        </div>
      </button>

      {/* Father / Guardian & Mother Box */}
      <div className="rounded-2xl bg-[#F8FAFB] border border-slate-200/90 divide-y divide-slate-200/80">
        <div className="px-3.5 py-2.5 flex items-start gap-3">
          <User className="w-4 h-4 text-slate-500 mt-1 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs text-slate-500">
              {voter.rel === 'স্বামী' ? 'স্বামীর নাম:' : 'পিতা/স্বামীর নাম:'}
            </p>
            <p className="text-sm font-bold text-slate-900 leading-snug">{voter.guard || '—'}</p>
          </div>
        </div>

        <div className="px-3.5 py-2.5 flex items-start gap-3">
          <Users className="w-4 h-4 text-slate-500 mt-1 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs text-slate-500">মাতার নাম</p>
            <p className="text-sm font-bold text-slate-900 leading-snug">{voter.mother || '—'}</p>
          </div>
        </div>
      </div>

      {/* DOB, Occupation + Gender, Area & Code */}
      <div className="space-y-2.5 px-1">
        <button
          type="button"
          onClick={() => handleCopy('জন্ম তারিখ (EN)', enDob)}
          title="ইংরেজি ডিজিটে জন্ম তারিখ কপি করুন"
          className="w-full text-left flex items-start gap-3 group"
        >
          <Calendar className="w-4 h-4 text-slate-500 mt-1 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs text-slate-500">জন্ম তারিখ</p>
            <p className="text-sm font-bold text-[#D92D20] tabular-nums group-hover:underline">
              {bnDob || '—'}
            </p>
          </div>
        </button>

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <Briefcase className="w-4 h-4 text-slate-500 mt-1 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs text-slate-500">পেশা</p>
              <p className="text-sm font-bold text-slate-900 truncate">{occupationLabel}</p>
            </div>
          </div>

          <span
            className={`px-3 py-1 rounded-full border text-xs font-bold shrink-0 ${genderBadgeClasses}`}
          >
            {genderLabel}
          </span>
        </div>

        <div className="flex items-start gap-3">
          <MapPin className="w-4 h-4 text-slate-500 mt-1 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs text-slate-500">ভোটার এলাকা ও কোড</p>
            <p className="text-sm font-bold text-slate-900 leading-snug">
              {areaShort}
              {areaCodeDisplay ? ` (কোড: ${toBnDigits(areaCodeDisplay)})` : ''}
            </p>
          </div>
        </div>
      </div>

      {/* Address Box */}
      <div className="rounded-2xl bg-[#F8FAFB] border border-slate-200/90 px-3.5 py-3 flex items-start gap-3">
        <Home className="w-4 h-4 text-slate-500 mt-1 shrink-0" />
        <div className="min-w-0">
          <p className="text-xs text-slate-500">ঠিকানা</p>
          <p className="text-sm font-bold text-slate-900 leading-snug">{voter.addr || '—'}</p>
        </div>
      </div>

      {/* Bottom 3 Action Controls */}
      <div className="flex items-center gap-2 pt-0.5">
        <a
          href={NID_CLAIM_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleOpenNidPortal}
          className="flex-1 h-11 px-3 rounded-2xl bg-white border-2 border-[#10B981] hover:bg-emerald-50 text-slate-900 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
        >
          <img
            src={EC_LOGO_PATH}
            alt="NID পোর্টাল"
            className="w-6 h-6 object-contain shrink-0"
          />
          <span>NID পোর্টাল</span>
        </a>

        <button
          type="button"
          onClick={() => onOpenSlip(voter)}
          className="flex-[1.2] h-11 px-3 rounded-2xl bg-[#164E3F] hover:bg-[#113D31] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs active:scale-[0.99] transition-all whitespace-nowrap"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>ভোটার স্লিপ ডাউনলোড</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenSlip(voter)}
          aria-label="Preview Voter Slip"
          title="ভোটার স্লিপ প্রিভিউ"
          className="w-11 h-11 rounded-2xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 flex items-center justify-center shrink-0 transition-colors"
        >
          <Eye className="w-4 h-4" />
        </button>
      </div>
    </article>
  );
});
