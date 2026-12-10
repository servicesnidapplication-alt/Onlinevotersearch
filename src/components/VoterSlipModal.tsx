import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Mail, Phone, Share2, User, X } from 'lucide-react';
import { EC_LOGO_PATH, NID_CLAIM_URL } from '../config/constants';
import { DEFAULT_APP_CONFIG, safeAvatarUrl } from '../services/accessService';
import type { CreatorProfileConfig, VoterRecord, VoterSlipVisibility } from '../types/voter';
import {
  copyToClipboard,
  formatDobDdMmYyyyEn,
  formatGenderLabel,
  formatOccupationLabel,
  formatVoterSlipText,
  toEnDigits,
} from '../utils/bengali';

interface VoterSlipModalProps {
  voter: VoterRecord | null;
  dbLabel: string;
  creatorProfile?: CreatorProfileConfig;
  onClose: () => void;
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

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function renderSmartCardPng(
  voter: VoterRecord,
  qrDataUrl: string,
  creator: CreatorProfileConfig,
): Promise<string> {
  const showCreator = creator.show_on_voter_slip !== false;
  const width = 960;
  const height = showCreator ? 1040 : 920;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const enVoterNo = toEnDigits(voter.v_no);
  const enDob = formatDobDdMmYyyyEn(voter.dob) || toEnDigits(voter.dob);
  const serialEn = toEnDigits(voter.s_no || voter.id);
  const genderLabel = formatGenderLabel(voter.g);
  const occLabel = toEnDigits(formatOccupationLabel(voter.occ_id));
  const areaCodeEn = toEnDigits(voter.area_code || voter.a_id);
  const addrEn = toEnDigits(voter.addr);
  const fullAddrLine =
    voter.area_name && areaCodeEn
      ? `${toEnDigits(voter.area_name)} (কোড: ${areaCodeEn}) · ${addrEn || '—'}`
      : addrEn || '—';

  let ecLogoImg: HTMLImageElement | null = null;
  try {
    ecLogoImg = await loadImage(EC_LOGO_PATH);
  } catch {
    ecLogoImg = null;
  }

  // Outer soft background
  ctx.fillStyle = '#F3F7F6';
  ctx.fillRect(0, 0, width, height);

  // Main White Card
  drawRoundedRect(ctx, 28, 28, width - 56, height - 56, 34);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#BFD8CE';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Large Centered Black Watermark inside Smart Voter Card
  if (ecLogoImg) {
    try {
      const wmSize = 460;
      const off = document.createElement('canvas');
      off.width = wmSize;
      off.height = wmSize;
      const octx = off.getContext('2d');
      if (octx) {
        octx.drawImage(ecLogoImg, 0, 0, wmSize, wmSize);
        octx.globalCompositeOperation = 'source-in';
        octx.fillStyle = '#000000';
        octx.fillRect(0, 0, wmSize, wmSize);
        ctx.save();
        ctx.globalAlpha = 0.095;
        ctx.drawImage(off, (width - wmSize) / 2, (height - wmSize) / 2, wmSize, wmSize);
        ctx.restore();
      }
    } catch {
      // ignore watermark rendering failure
    }
  }

  // Top Header Logo + Title
  if (ecLogoImg) {
    ctx.drawImage(ecLogoImg, 54, 46, 52, 52);
  }
  ctx.fillStyle = '#115E46';
  ctx.font = 'bold 24px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
  ctx.fillText('স্মার্ট ভোটার কার্ড · বাংলাদেশ নির্বাচন কমিশন', ecLogoImg ? 118 : 58, 82);

  // Serial pill (English digits only)
  drawRoundedRect(ctx, width - 250, 54, 190, 44, 22);
  ctx.fillStyle = 'rgba(232, 245, 239, 0.9)';
  ctx.fill();
  ctx.strokeStyle = '#BFE3D2';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#115E46';
  ctx.font = 'bold 20px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
  ctx.fillText(`# ক্রমিক: ${serialEn}`, width - 230, 83);

  // Row 1: Name + Voter No (English digits only)
  drawRoundedRect(ctx, 56, 120, 460, 108, 22);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#64748B';
  ctx.font = '600 18px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
  ctx.fillText('ভোটারের নাম', 78, 154);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 26px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
  ctx.fillText(toEnDigits(voter.name).slice(0, 26), 78, 198);

  drawRoundedRect(ctx, 534, 120, 370, 108, 22);
  ctx.fillStyle = 'rgba(236, 248, 242, 0.82)';
  ctx.fill();
  ctx.strokeStyle = '#BCE5D1';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#136F50';
  ctx.font = '600 18px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
  ctx.fillText('ভোটার নম্বর', 556, 154);
  ctx.fillStyle = '#D92D20';
  ctx.font = 'bold 25px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
  ctx.fillText(enVoterNo || '—', 556, 198);

  // Row 2: Father & Mother
  drawRoundedRect(ctx, 56, 246, width - 112, 108, 22);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(width / 2, 260);
  ctx.lineTo(width / 2, 340);
  ctx.stroke();

  ctx.fillStyle = '#64748B';
  ctx.font = '600 18px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
  ctx.fillText(voter.rel === 'স্বামী' ? 'স্বামীর নাম:' : 'পিতা/স্বামীর নাম:', 78, 282);
  ctx.fillText('মাতার নাম', width / 2 + 24, 282);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 22px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
  ctx.fillText((toEnDigits(voter.guard) || '—').slice(0, 24), 78, 322);
  ctx.fillText((toEnDigits(voter.mother) || '—').slice(0, 24), width / 2 + 24, 322);

  // Row 3: DOB (English digits), Gender, Occupation
  drawRoundedRect(ctx, 56, 372, width - 112, 108, 22);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();
  const colW = (width - 112) / 3;
  for (let i = 1; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(56 + colW * i, 388);
    ctx.lineTo(56 + colW * i, 466);
    ctx.stroke();
  }
  ctx.fillStyle = '#64748B';
  ctx.font = '600 18px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
  ctx.fillText('জন্ম তারিখ', 78, 408);
  ctx.fillText('লিঙ্গ', 78 + colW, 408);
  ctx.fillText('পেশা', 78 + colW * 2, 408);

  ctx.fillStyle = '#D92D20';
  ctx.font = 'bold 23px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
  ctx.fillText(enDob || '—', 78, 448);
  ctx.fillStyle = '#0F172A';
  ctx.fillText(genderLabel, 78 + colW, 448);
  ctx.fillText(occLabel, 78 + colW * 2, 448);

  // Row 4: Address & Area/Code (English digits)
  drawRoundedRect(ctx, 56, 498, width - 112, 102, 22);
  ctx.fillStyle = 'rgba(244, 250, 247, 0.82)';
  ctx.fill();
  ctx.strokeStyle = '#DCE8E4';
  ctx.stroke();
  ctx.fillStyle = '#64748B';
  ctx.font = '600 18px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
  ctx.fillText('ঠিকানা ও ভোটার এলাকা', 78, 532);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 21px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
  ctx.fillText(fullAddrLine.slice(0, 58), 78, 572);

  // Row 5: NID Portal info (Bengali label + EC logo) + QR
  drawRoundedRect(ctx, 56, 618, 530, 250, 24);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  if (ecLogoImg) {
    ctx.drawImage(ecLogoImg, 82, 644, 62, 62);
  }
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 24px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
  ctx.fillText('এনআইডি পোর্টাল', ecLogoImg ? 158 : 84, 672);
  ctx.fillStyle = '#64748B';
  ctx.font = '500 18px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
  ctx.fillText('বাংলাদেশ নির্বাচন কমিশন', ecLogoImg ? 158 : 84, 702);

  ctx.fillStyle = '#1E293B';
  ctx.font = '600 18px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
  ctx.fillText('"বাংলাদেশ নির্বাচন কমিশন জাতীয় পরিচয়পত্র ও', 84, 766);
  ctx.fillText('ভোটার তালিকা ডাটাবেজ থেকে সংরক্ষিত ও', 84, 796);
  ctx.fillText('যাচাইকৃত ডিজিটাল স্মার্ট ভোটার কার্ড"', 84, 826);

  drawRoundedRect(ctx, 604, 618, 300, 250, 24);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  if (qrDataUrl) {
    try {
      const qrImg = await loadImage(qrDataUrl);
      ctx.drawImage(qrImg, 646, 636, 214, 214);
    } catch {
      // ignore qr image load failure
    }
  }

  // Row 6: Credit strip (only if enabled by Admin)
  if (showCreator) {
    drawRoundedRect(ctx, 56, 886, width - 112, 96, 22);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.stroke();

    const creatorAvatar = safeAvatarUrl(creator.photo_url);
    let textLeft = 84;
    if (creatorAvatar) {
      try {
        const avImg = await loadImage(creatorAvatar);
        ctx.save();
        drawRoundedRect(ctx, 74, 902, 64, 64, 14);
        ctx.clip();
        ctx.drawImage(avImg, 74, 902, 64, 64);
        ctx.restore();
        textLeft = 154;
      } catch {
        textLeft = 84;
      }
    }

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 20px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
    ctx.fillText(
      `এপ্লিকেশন প্রস্তুতকারক: ${creator.name || 'তরিক হোসেন বাপ্পি'}   |   ${creator.phone || '+8809696-222961'}`,
      textLeft,
      926,
    );
    ctx.fillStyle = '#0B7A4B';
    ctx.font = '600 18px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
    const secondLine = creator.message?.trim()
      ? `${creator.email || ''}  ·  ${creator.message.trim()}`
      : creator.email || '';
    ctx.fillText(secondLine.slice(0, 68), textLeft, 956);
  }

  return canvas.toDataURL('image/png');
}

export function VoterSlipModal({
  voter,
  dbLabel,
  creatorProfile,
  onClose,
  onNidPortalClick,
  onNotify,
}: VoterSlipModalProps) {
  const creator = creatorProfile ?? DEFAULT_APP_CONFIG.creator_profile;
  const creatorPhotoSrc = safeAvatarUrl(creator.photo_url);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [exporting, setExporting] = useState(false);

  const enVoterNo = voter ? toEnDigits(voter.v_no) : '';
  const enDob = voter ? formatDobDdMmYyyyEn(voter.dob) || toEnDigits(voter.dob) : '';

  useEffect(() => {
    if (!voter) {
      setQrDataUrl('');
      return;
    }
    const payload = [
      `NID:${enVoterNo}`,
      `NAME:${toEnDigits(voter.name)}`,
      `FATHER:${toEnDigits(voter.guard)}`,
      `MOTHER:${toEnDigits(voter.mother)}`,
      `DOB:${enDob}`,
      `ADDR:${toEnDigits(voter.addr)}`,
    ].join('\n');

    QRCode.toDataURL(payload, {
      width: 240,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [voter, enVoterNo, enDob]);

  if (!voter) return null;

  const serialEn = toEnDigits(voter.s_no || voter.id);
  const genderLabel = formatGenderLabel(voter.g);
  const occupationLabel = toEnDigits(formatOccupationLabel(voter.occ_id));
  const areaCodeEn = toEnDigits(voter.area_code || voter.a_id);
  const pageNoEn = toEnDigits(voter.pg);
  const addrEn = toEnDigits(voter.addr);

  const handleCopy = async (label: string, text: string) => {
    if (!text) return;
    const ok = await copyToClipboard(text);
    if (ok) onNotify(`${label} কপি হয়েছে: ${text}`, 'success');
  };

  const handlePortalClick = async () => {
    if (enVoterNo) {
      await copyToClipboard(enVoterNo);
      onNotify(`ভোটার নম্বর (ইংরেজি) কপি হয়েছে: ${enVoterNo}`, 'success');
    }
    onNidPortalClick?.(voter);
  };

  const handleDownloadPhoto = async () => {
    setExporting(true);
    try {
      const dataUrl = await renderSmartCardPng(voter, qrDataUrl, creator);
      if (!dataUrl) {
        onNotify('ছবি তৈরি করা যায়নি।', 'error');
        return;
      }
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `smart-voter-card-${enVoterNo || serialEn}.png`;
      a.click();
      onNotify('স্মার্ট ভোটার কার্ড ফটো ডাউনলোড হয়েছে', 'success');
    } finally {
      setExporting(false);
    }
  };

  const handleSocialShare = async () => {
    const shareText = formatVoterSlipText(voter, FULL_VISIBILITY, dbLabel);
    try {
      if (navigator.share) {
        const dataUrl = await renderSmartCardPng(voter, qrDataUrl, creator);
        if (dataUrl && navigator.canShare) {
          const blob = await (await fetch(dataUrl)).blob();
          const file = new File([blob], `voter-card-${enVoterNo || serialEn}.png`, {
            type: 'image/png',
          });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: `স্মার্ট ভোটার কার্ড — ${voter.name}`,
              text: shareText,
              files: [file],
            });
            return;
          }
        }
        await navigator.share({
          title: `স্মার্ট ভোটার কার্ড — ${voter.name}`,
          text: shareText,
        });
        return;
      }
    } catch {
      // User cancelled or file share unsupported; fall back to clipboard copy below
    }
    const ok = await copyToClipboard(shareText);
    if (ok) onNotify('শেয়ারের জন্য ভোটার কার্ডের তথ্য কপি হয়েছে', 'success');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg my-auto flex flex-col items-center space-y-3">
        {/* Top Floating Election Commission Seal */}
        <div className="relative -mb-8 z-20 w-16 h-16 rounded-full bg-white border-2 border-emerald-700/30 shadow-lg flex items-center justify-center p-1.5">
          <img
            src={EC_LOGO_PATH}
            alt="বাংলাদেশ নির্বাচন কমিশন লোগো"
            className="w-full h-full object-contain"
          />
        </div>

        {/* Main Smart Voter Card (Bengali Text + English Digits Only + Center Black Watermark) */}
        <div
          id="voter-slip-printable"
          className="relative w-full bg-white rounded-[26px] border-2 border-[#0F7A5D]/35 shadow-2xl pt-8 pb-4 px-4 sm:px-5 space-y-2.5 overflow-hidden"
        >
          {/* Large Centered Black Watermark */}
          <div
            aria-hidden="true"
            className="absolute inset-0 z-0 flex items-center justify-center pointer-events-none select-none"
          >
            <img
              src={EC_LOGO_PATH}
              alt=""
              className="w-64 h-64 sm:w-72 sm:h-72 object-contain brightness-0 opacity-[0.11]"
            />
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="ভোটার কার্ড বন্ধ করুন"
            className="absolute top-2.5 right-2.5 z-20 w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Header Row */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pr-6">
            <h2 className="text-xs sm:text-sm font-bold text-[#115E46]">
              স্মার্ট ভোটার কার্ড · বাংলাদেশ নির্বাচন কমিশন
            </h2>
            <span className="px-2.5 py-1 rounded-full bg-[#E8F5EF]/90 border border-[#BFE3D2] text-[#115E46] text-[11px] font-bold tabular-nums">
              # ক্রমিক: {serialEn}
            </span>
          </div>

          {/* Row 1: Voter Name + Voter Number (English digits) */}
          <div className="relative z-10 grid grid-cols-12 gap-2.5">
            <div className="col-span-7 rounded-2xl border border-slate-200 bg-white/75 px-3 py-2.5">
              <p className="text-[11px] font-medium text-slate-500">ভোটারের নাম</p>
              <p className="text-sm sm:text-base font-bold text-slate-900 mt-0.5 leading-snug">
                {toEnDigits(voter.name)}
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleCopy('ভোটার নম্বর', enVoterNo)}
              title="ভোটার নম্বর কপি করুন"
              className="col-span-5 text-left rounded-2xl border border-[#BCE5D1] bg-[#ECF8F2]/80 hover:bg-[#E2F4EB] px-3 py-2.5 transition-colors"
            >
              <p className="text-[11px] font-semibold text-[#136F50]">ভোটার নম্বর</p>
              <p className="text-xs sm:text-sm font-bold text-[#D92D20] font-mono tabular-nums mt-0.5 break-all">
                {enVoterNo || '—'}
              </p>
            </button>
          </div>

          {/* Row 2: Father & Mother */}
          <div className="relative z-10 rounded-2xl border border-slate-200 bg-white/75 grid grid-cols-2 divide-x divide-slate-200">
            <div className="px-3 py-2.5 min-w-0">
              <p className="text-[11px] text-slate-500">
                {voter.rel === 'স্বামী' ? 'স্বামীর নাম:' : 'পিতা/স্বামীর নাম:'}
              </p>
              <p className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5 leading-snug">
                {toEnDigits(voter.guard) || '—'}
              </p>
            </div>
            <div className="px-3 py-2.5 min-w-0">
              <p className="text-[11px] text-slate-500">মাতার নাম</p>
              <p className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5 leading-snug">
                {toEnDigits(voter.mother) || '—'}
              </p>
            </div>
          </div>

          {/* Row 3: DOB (English digits), Gender, Occupation */}
          <div className="relative z-10 rounded-2xl border border-slate-200 bg-white/75 grid grid-cols-3 divide-x divide-slate-200">
            <button
              type="button"
              onClick={() => handleCopy('জন্ম তারিখ', enDob)}
              title="জন্ম তারিখ কপি করুন"
              className="px-3 py-2.5 text-left hover:bg-slate-50/80 rounded-l-2xl transition-colors"
            >
              <p className="text-[11px] text-slate-500">জন্ম তারিখ</p>
              <p className="text-xs sm:text-sm font-bold text-[#D92D20] font-mono tabular-nums mt-0.5">
                {enDob || '—'}
              </p>
            </button>
            <div className="px-3 py-2.5">
              <p className="text-[11px] text-slate-500">লিঙ্গ</p>
              <p className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5">{genderLabel}</p>
            </div>
            <div className="px-3 py-2.5">
              <p className="text-[11px] text-slate-500">পেশা</p>
              <p className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5 truncate">
                {occupationLabel}
              </p>
            </div>
          </div>

          {/* Row 4: Address, Area Code & Page No (English digits) */}
          <div className="relative z-10 rounded-2xl border border-[#DCE8E4] bg-[#F4FAF7]/80 px-3 py-2.5 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-500">ঠিকানা ও ভোটার এলাকা</p>
              {(areaCodeEn || pageNoEn) && (
                <p className="text-[11px] font-semibold text-[#115E46] tabular-nums">
                  {voter.area_name ? `${toEnDigits(voter.area_name)} ` : ''}
                  {areaCodeEn ? `(কোড: ${areaCodeEn})` : ''}
                  {pageNoEn ? ` · পৃষ্ঠা: ${pageNoEn}` : ''}
                </p>
              )}
            </div>
            <p className="text-xs sm:text-sm font-bold text-slate-900 leading-snug tabular-nums">
              {addrEn || '—'}
            </p>
          </div>

          {/* Row 5: NID Portal Link + Scannable QR Code */}
          <div className="relative z-10 grid grid-cols-12 gap-2.5 items-stretch">
            <a
              href={NID_CLAIM_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handlePortalClick}
              className="col-span-7 rounded-2xl border border-slate-200 bg-white/75 hover:bg-white/95 p-3 flex flex-col justify-between gap-2.5 transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full border border-emerald-700/30 bg-emerald-50 flex items-center justify-center shrink-0 p-1">
                  <img
                    src={EC_LOGO_PATH}
                    alt="এনআইডি পোর্টাল"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-slate-900">এনআইডি পোর্টাল</p>
                  <p className="text-[10px] sm:text-[11px] text-slate-500 truncate">
                    বাংলাদেশ নির্বাচন কমিশন
                  </p>
                </div>
              </div>

              <p className="text-[10px] sm:text-[11px] text-slate-700 leading-relaxed font-medium">
                &ldquo;বাংলাদেশ নির্বাচন কমিশন জাতীয় পরিচয়পত্র ও ভোটার তালিকা ডাটাবেজ থেকে সংরক্ষিত ও যাচাইকৃত ডিজিটাল স্মার্ট ভোটার কার্ড&rdquo;
              </p>
            </a>

            <div className="col-span-5 rounded-2xl border border-slate-200 bg-white/85 p-2 flex items-center justify-center">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`কিউআর কোড — ${voter.name}`}
                  className="w-full max-w-[132px] aspect-square object-contain rounded-lg"
                />
              ) : (
                <div className="w-28 h-28 bg-slate-100 rounded-lg animate-pulse" />
              )}
            </div>
          </div>

          {/* Row 6: Developer / Issuer Credit Strip */}
          {creator.show_on_voter_slip !== false && (
            <div className="relative z-10 rounded-2xl border border-slate-200 bg-white/85 px-3 py-2.5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-50 to-amber-50 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
                {creatorPhotoSrc ? (
                  <img
                    src={creatorPhotoSrc}
                    alt={creator.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-5 h-5 text-emerald-800" />
                )}
              </div>
              <div className="min-w-0 flex-1 text-[11px] space-y-0.5">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <span className="font-bold text-slate-900">
                    এপ্লিকেশন প্রস্তুতকারক: {creator.name || 'তরিক হোসেন বাপ্পি'}
                  </span>
                  {creator.phone && (
                    <button
                      type="button"
                      onClick={() => handleCopy('ফোন নম্বর', creator.phone)}
                      className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-blue-700 tabular-nums"
                    >
                      <Phone className="w-3 h-3" />
                      {creator.phone}
                    </button>
                  )}
                </div>
                {creator.email && (
                  <button
                    type="button"
                    onClick={() => handleCopy('ইমেইল', creator.email)}
                    className="inline-flex items-center gap-1 font-semibold text-[#0B7A4B] hover:underline"
                  >
                    <Mail className="w-3 h-3" />
                    {creator.email}
                  </button>
                )}
                {creator.message?.trim() && (
                  <p className="text-[10px] text-slate-600 leading-snug">{creator.message.trim()}</p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Action Buttons */}
        <div className="w-full flex items-center gap-2.5">
          <button
            type="button"
            disabled={exporting}
            onClick={handleDownloadPhoto}
            className="flex-[1.3] h-12 px-4 rounded-2xl bg-[#0F7A5D] hover:bg-[#0C644C] text-white text-sm font-bold shadow-lg active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Download className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>{exporting ? 'ডাউনলোড হচ্ছে...' : 'ফটো ডাউনলোড'}</span>
          </button>

          <button
            type="button"
            onClick={handleSocialShare}
            className="flex-1 h-12 px-4 rounded-2xl bg-[#0B7BE5] hover:bg-[#0967C2] text-white text-sm font-bold shadow-lg active:scale-[0.99] transition-all flex items-center justify-center gap-2"
          >
            <Share2 className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>সোশ্যাল শেয়ার</span>
          </button>
        </div>
      </div>
    </div>
  );
}
