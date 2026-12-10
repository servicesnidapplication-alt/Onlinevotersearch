import { AlertCircle, X } from 'lucide-react';

interface NoResultsNoticeModalProps {
  open: boolean;
  onClose: () => void;
}

export function NoResultsNoticeModal({ open, onClose }: NoResultsNoticeModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="no-results-notice-title"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-[28px] bg-white border-2 border-[#0B8765] shadow-[0_24px_60px_rgba(15,23,42,0.28)] px-6 pt-8 pb-6 text-center"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="নোটিশ বন্ধ করুন"
          className="absolute top-3.5 right-3.5 w-10 h-10 rounded-full bg-white border border-slate-100 shadow-[0_4px_14px_rgba(15,23,42,0.12)] flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-xs font-bold">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>সার্চিং নোটিশ</span>
        </div>

        <h2
          id="no-results-notice-title"
          className="text-xl sm:text-[22px] font-extrabold text-slate-900 mt-4 tracking-tight"
        >
          কোনো ভোটার পাওয়া যায়নি
        </h2>

        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mt-3 px-1">
          প্রদত্ত তথ্যের সাথে মিল রয়েছে এমন কোনো ভোটার পাওয়া যায়নি। অনুগ্রহ করে সঠিক নাম, জন্ম তারিখ বা ভোটার এলাকা দিয়ে পুনরায় চেষ্টা করুন।
        </p>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full h-12 rounded-2xl bg-gradient-to-r from-[#0F5E4D] via-[#0E6D5F] to-[#0D7D72] hover:brightness-105 text-white text-sm font-bold shadow-[0_8px_22px_rgba(14,109,95,0.28)] active:scale-[0.99] transition-all"
        >
          ঠিক আছে / পুনরায় খুঁজুন
        </button>
      </div>
    </div>
  );
}
