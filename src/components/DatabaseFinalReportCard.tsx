import { memo, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Search,
  Users,
} from 'lucide-react';
import { EC_LOGO_PATH } from '../config/constants';
import {
  fetchSingleAreaGenderStat,
  getCachedDatabaseReport,
  getCachedDatabaseReportById,
  loadDatabaseReport,
} from '../services/sqliteEngine';
import type {
  ActiveDatabaseInfo,
  AreaVoterStat,
  CreatorProfileConfig,
  DatabaseReport,
} from '../types/voter';
import { copyToClipboard, toBnDigits } from '../utils/bengali';

interface DatabaseFinalReportCardProps {
  activeDb: ActiveDatabaseInfo;
  creator: CreatorProfileConfig;
  superSpeedMode?: boolean;
  enabled?: boolean;
  switchingDb?: boolean;
  discoveringDbs?: boolean;
  fallbackDbId?: string;
  fallbackDbLabel?: string;
  selectedAreaFilter?: string;
  onSelectArea?: (area: AreaVoterStat) => void;
  onOpenDatabaseHub?: () => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
  testId?: string;
  className?: string;
}

export const DatabaseFinalReportCard = memo(function DatabaseFinalReportCard({
  activeDb,
  creator,
  enabled = true,
  switchingDb = false,
  discoveringDbs = false,
  fallbackDbId = '',
  fallbackDbLabel = '',
  selectedAreaFilter = '',
  onSelectArea,
  onOpenDatabaseHub,
  onNotify,
  testId = 'database-final-report-card',
  className = '',
}: DatabaseFinalReportCardProps) {
  const effectiveDbId = activeDb.sourceType !== 'none' ? activeDb.id : fallbackDbId;
  const effectiveDbLabel =
    activeDb.sourceType !== 'none' ? activeDb.label : fallbackDbLabel || fallbackDbId;

  const [report, setReport] = useState<DatabaseReport | null>(() =>
    effectiveDbId ? getCachedDatabaseReportById(effectiveDbId) : null,
  );
  const [loadingReport, setLoadingReport] = useState(false);
  const [scanningGender, setScanningGender] = useState(false);
  const [loadingAreaId, setLoadingAreaId] = useState<string | null>(null);
  const [areaSearch, setAreaSearch] = useState('');

  useEffect(() => {
    setAreaSearch('');
    if (!enabled) {
      setReport(null);
      setLoadingReport(false);
      return;
    }

    // Before live SQLite finishes mounting on reload, immediately show permanently cached final report
    if (activeDb.sourceType === 'none') {
      const cachedOffline = fallbackDbId ? getCachedDatabaseReportById(fallbackDbId) : null;
      setReport(cachedOffline);
      setLoadingReport(false);
      return;
    }

    // Check permanent cache first: once computed per DB, never rescans across page reloads
    const instantCached = getCachedDatabaseReport(activeDb);
    if (instantCached) {
      setReport(instantCached);
      setLoadingReport(false);
      return;
    }

    // Compute full Final Report automatically ONCE for a newly connected database
    let alive = true;
    setLoadingReport(true);
    loadDatabaseReport(activeDb, true)
      .then((rep) => {
        if (alive) setReport(rep);
      })
      .catch(() => {
        if (alive) setReport(null);
      })
      .finally(() => {
        if (alive) setLoadingReport(false);
      });

    return () => {
      alive = false;
    };
  }, [enabled, activeDb, fallbackDbId]);

  useEffect(() => {
    if (!enabled || !effectiveDbId) return;

    const handleUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ dbId?: string }>).detail;
      if (!detail?.dbId || detail.dbId === effectiveDbId) {
        const cached = getCachedDatabaseReportById(effectiveDbId);
        if (cached) setReport(cached);
      }
    };

    const handleCleared = (ev: Event) => {
      const detail = (ev as CustomEvent<{ dbId?: string | null }>).detail;
      if (!detail?.dbId || detail.dbId === effectiveDbId) {
        setReport(null);
      }
    };

    window.addEventListener('vk:db-report-updated', handleUpdated);
    window.addEventListener('vk:db-report-cleared', handleCleared);
    return () => {
      window.removeEventListener('vk:db-report-updated', handleUpdated);
      window.removeEventListener('vk:db-report-cleared', handleCleared);
    };
  }, [enabled, effectiveDbId]);

  const handleComputeFullGenderReport = async () => {
    if (activeDb.sourceType === 'none' || scanningGender) return;
    setScanningGender(true);
    try {
      const full = await loadDatabaseReport(activeDb, true);
      if (full) setReport(full);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'সম্পূর্ণ রিপোর্ট গণনা করা যায়নি।',
        'error',
      );
    } finally {
      setScanningGender(false);
    }
  };

  const handleFetchSingleAreaGender = async (areaId: string) => {
    if (!areaId || loadingAreaId || activeDb.sourceType === 'none') return;
    setLoadingAreaId(areaId);
    try {
      const stat = await fetchSingleAreaGenderStat(areaId);
      if (stat) {
        setReport((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            areas: prev.areas.map((a) =>
              a.id === areaId ? { ...a, total: stat.total, male: stat.male, female: stat.female } : a,
            ),
          };
        });
      }
    } finally {
      setLoadingAreaId(null);
    }
  };

  const isAreaSelected = (area: AreaVoterStat): boolean => {
    if (!selectedAreaFilter) return false;
    return (
      selectedAreaFilter === `__area_id__:${area.id}` ||
      selectedAreaFilter === area.id ||
      selectedAreaFilter === area.name
    );
  };

  const showReportBody = activeDb.sourceType !== 'none' || Boolean(report);

  return (
    <section
      data-testid={testId}
      aria-label="ডাটাবেজ চূড়ান্ত রিপোর্ট"
      className={`relative overflow-hidden bg-white rounded-[26px] border border-[#DCE8E4] p-4 sm:p-5 text-slate-900 shadow-sm space-y-4 ${className}`}
    >
      {/* Centered NID Portal Logo Watermark */}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-0 flex items-center justify-center pointer-events-none select-none"
      >
        <img
          src={EC_LOGO_PATH}
          alt=""
          className="w-60 h-60 sm:w-72 sm:h-72 object-contain opacity-[0.10]"
        />
      </div>

      {/* Report Header */}
      <div className="relative z-10 flex items-start gap-3">
        <div className="w-11 h-11 rounded-full bg-[#EFF5F4]/90 border border-[#DCE6E4] flex items-center justify-center shrink-0 text-[#115E46]">
          <Users className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-slate-900">ডাটাবেজ চূড়ান্ত রিপোর্ট</h2>
          <p className="text-xs text-slate-500 truncate mt-0.5">
            {showReportBody
              ? `${effectiveDbLabel} · সংরক্ষিত চূড়ান্ত হিসাব (স্থায়ীভাবে প্রদর্শিত)`
              : switchingDb || discoveringDbs
                ? 'সক্রিয় ডাটাবেজ সংযোগ হচ্ছে...'
                : 'সক্রিয় ডাটাবেজ নির্বাচন করলে চূড়ান্ত হিসাব এখানে দেখা যাবে'}
          </p>
        </div>
      </div>

      {!showReportBody ? (
        <div className="relative z-10 py-4 px-3 rounded-2xl bg-[#F2F6F5]/95 border border-[#DCE6E4] text-center space-y-2.5">
          {switchingDb || discoveringDbs ? (
            <div className="flex flex-col items-center gap-2 py-2">
              <Loader2 className="w-5 h-5 animate-spin text-[#0A6274]" />
              <p className="text-xs text-slate-600 font-medium">
                ডাটাবেজ যুক্ত হচ্ছে, অনুগ্রহ করে অপেক্ষা করুন...
              </p>
            </div>
          ) : (
            <>
              <p className="text-xs text-slate-600 leading-relaxed">
                বর্তমানে কোনো ডাটাবেজ চালু নেই। ডাটাবেজ ড্যাশবোর্ড থেকে একটি ফাইল চালু করলে সর্বমোট, পুরুষ, মহিলা ও এলাকাভিত্তিক চূড়ান্ত রিপোর্ট স্থায়ীভাবে প্রদর্শিত হবে।
              </p>
              {onOpenDatabaseHub && (
                <button
                  type="button"
                  onClick={onOpenDatabaseHub}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#0A6274] hover:bg-[#084D5D] text-white text-xs font-bold inline-flex items-center gap-2"
                >
                  <Database className="w-3.5 h-3.5" />
                  ডাটাবেজ ড্যাশবোর্ড খুলুন
                </button>
              )}
            </>
          )}
        </div>
      ) : (
        <>
          <div className="relative z-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#ECFDF5]/95 border border-[#A7F3D0] text-[#047857] text-xs font-bold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>
              {activeDb.sourceType !== 'none'
                ? 'সক্রিয় ডাটাবেজ: ON (স্থায়ী রিপোর্ট)'
                : switchingDb || discoveringDbs
                  ? 'সংরক্ষিত চূড়ান্ত রিপোর্ট · সংযোগ হচ্ছে...'
                  : 'সংরক্ষিত চূড়ান্ত রিপোর্ট'}
            </span>
          </div>

          {loadingReport && !report ? (
            <div className="relative z-10 py-6 text-center space-y-2">
              <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#0A6274]" />
              <p className="text-xs text-slate-500">
                সম্পূর্ণ চূড়ান্ত পরিসংখ্যান (পুরুষ, মহিলা ও সর্বমোট) একবারের জন্য স্থায়ীভাবে লোড হচ্ছে...
              </p>
            </div>
          ) : !report ? (
            <div className="relative z-10 py-4 px-3 rounded-2xl bg-[#F2F6F5] border border-[#DCE6E4] text-center space-y-2.5">
              <p className="text-xs text-slate-700 leading-relaxed">
                ডাটাবেজ চূড়ান্ত রিপোর্ট প্রস্তুত করা যায়নি। পুনরায় চেষ্টা করুন।
              </p>
              <button
                type="button"
                disabled={scanningGender || activeDb.sourceType === 'none'}
                onClick={handleComputeFullGenderReport}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#0A6274] hover:bg-[#084D5D] text-white text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60"
              >
                {scanningGender && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {scanningGender ? 'হিসাব হচ্ছে...' : 'চূড়ান্ত রিপোর্ট লোড করুন'}
              </button>
            </div>
          ) : (
            <>
              {/* 3 Stacked Real Stat Cards (Total, Male, Female) */}
              <div className="relative z-10 space-y-2.5">
                <div className="rounded-2xl bg-[#1E4B3B]/92 text-white px-5 py-4 shadow-xs">
                  <p className="text-xs text-emerald-100/90 font-medium">সর্বমোট ভোটার সংখ্যা</p>
                  <p className="text-2xl sm:text-[26px] font-extrabold tracking-tight mt-1 tabular-nums">
                    {toBnDigits(report.totalVoters.toLocaleString('en-US'))}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#F0F7FF]/82 border border-[#BAE6FD] px-5 py-4">
                  <p className="text-xs text-[#0369A1] font-semibold">পুরুষ ভোটার সংখ্যা</p>
                  {report.maleVoters !== null ? (
                    <p className="text-2xl sm:text-[26px] font-extrabold text-slate-900 tracking-tight mt-1 tabular-nums">
                      {toBnDigits(report.maleVoters.toLocaleString('en-US'))}
                    </p>
                  ) : (
                    <button
                      type="button"
                      disabled={scanningGender || activeDb.sourceType === 'none'}
                      onClick={handleComputeFullGenderReport}
                      className="mt-2 min-h-[34px] px-3 py-1 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      {scanningGender && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      {scanningGender ? 'হিসাব হচ্ছে...' : 'সম্পূর্ণ পুরুষ/মহিলা হিসাব গণনা করুন'}
                    </button>
                  )}
                </div>

                <div className="rounded-2xl bg-[#FFF1F2]/82 border border-[#FECDD3] px-5 py-4">
                  <p className="text-xs text-[#BE123C] font-semibold">মহিলা ভোটার সংখ্যা</p>
                  <p className="text-2xl sm:text-[26px] font-extrabold text-slate-900 tracking-tight mt-1 tabular-nums">
                    {report.femaleVoters !== null
                      ? toBnDigits(report.femaleVoters.toLocaleString('en-US'))
                      : '—'}
                  </p>
                </div>
              </div>

              {/* Area-wise Voter Count Table (Click any area to view its full voter list on the right) */}
              {report.areas.length > 0 && (
                <div className="relative z-10 pt-2 space-y-2.5">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-900">
                      <MapPin className="w-4 h-4 text-[#115E46] shrink-0" />
                      <span className="tabular-nums">
                        এলাকাভিত্তিক ভোটার সংখ্যা ({toBnDigits(report.areas.length)}টি এলাকা)
                      </span>
                    </div>
                    {onSelectArea && (
                      <p className="text-[11px] text-[#0A6274] font-medium pl-6">
                        এলাকায় ক্লিক করলে ডান পাশে সম্পূর্ণ ভোটার তালিকা দেখা যাবে
                      </p>
                    )}
                  </div>

                  <div className="h-10 rounded-full bg-[#F2F6F5]/90 border border-[#DCE6E4] flex items-center px-3.5 gap-2">
                    <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <input
                      type="text"
                      value={areaSearch}
                      onChange={(e) => setAreaSearch(e.target.value)}
                      placeholder="এলাকা খুঁজুন..."
                      className="flex-1 bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none min-w-0"
                    />
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white/75 overflow-hidden">
                    <div className="grid grid-cols-12 bg-[#F8FAFB]/90 px-3.5 py-2.5 text-[11px] font-bold border-b border-slate-200">
                      <span className="col-span-6 text-slate-700">এলাকার নাম</span>
                      <span className="col-span-2 text-right text-slate-900">মোট</span>
                      <span className="col-span-2 text-right text-[#0284C7]">পুরুষ</span>
                      <span className="col-span-2 text-right text-[#E11D48]">মহিলা</span>
                    </div>

                    <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                      {report.areas
                        .filter((a) => {
                          const q = areaSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            a.name.toLowerCase().includes(q) ||
                            a.code.toLowerCase().includes(q) ||
                            toBnDigits(a.code).includes(q)
                          );
                        })
                        .map((area) => {
                          const selected = isAreaSelected(area);
                          return (
                            <button
                              key={area.id || area.name}
                              type="button"
                              onClick={() => {
                                if (onSelectArea) {
                                  onSelectArea(area);
                                }
                                if (area.male === null && area.id) {
                                  void handleFetchSingleAreaGender(area.id);
                                }
                              }}
                              aria-pressed={selected}
                              className={`w-full text-left grid grid-cols-12 items-center px-3.5 py-2.5 text-xs transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-emerald-50 ring-1 ring-inset ring-emerald-300'
                                  : 'hover:bg-slate-50/90'
                              }`}
                            >
                              <div className="col-span-6 pr-2 min-w-0">
                                <span
                                  className={`font-bold ${
                                    selected ? 'text-emerald-900' : 'text-slate-900'
                                  }`}
                                >
                                  {area.name}
                                </span>
                                {area.code && (
                                  <span className="text-[11px] text-slate-500 ml-1 tabular-nums">
                                    ({toBnDigits(area.code)})
                                  </span>
                                )}
                              </div>
                              <span className="col-span-2 text-right font-bold text-slate-900 tabular-nums">
                                {toBnDigits(area.total.toLocaleString('en-US'))}
                              </span>
                              <span className="col-span-2 text-right font-bold text-[#0284C7] tabular-nums">
                                {loadingAreaId === area.id
                                  ? '...'
                                  : area.male !== null
                                    ? toBnDigits(area.male.toLocaleString('en-US'))
                                    : '·'}
                              </span>
                              <span className="col-span-2 text-right font-bold text-[#E11D48] tabular-nums">
                                {loadingAreaId === area.id
                                  ? '...'
                                  : area.female !== null
                                    ? toBnDigits(area.female.toLocaleString('en-US'))
                                    : '·'}
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* Application Creator Footer Line below Database Final Report */}
      <div className="relative z-10 pt-3 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px] bg-white/75 rounded-xl px-3 py-2">
        <div className="space-y-0.5">
          <span className="font-bold text-slate-900 block">
            এপ্লিকেশন প্রস্তুতকারক: {creator.name || 'তরিক হোসেন বাপ্পি'}
          </span>
          {creator.message?.trim() && (
            <span className="text-[10px] text-slate-600 block">{creator.message.trim()}</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {creator.phone && (
            <button
              type="button"
              onClick={async () => {
                if (await copyToClipboard(creator.phone)) {
                  onNotify(`ফোন নম্বর কপি হয়েছে: ${creator.phone}`, 'success');
                }
              }}
              className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-blue-700 tabular-nums"
            >
              <Phone className="w-3 h-3" />
              {creator.phone}
            </button>
          )}
          {creator.email && (
            <button
              type="button"
              onClick={async () => {
                if (await copyToClipboard(creator.email)) {
                  onNotify(`ইমেইল কপি হয়েছে: ${creator.email}`, 'success');
                }
              }}
              className="inline-flex items-center gap-1 font-semibold text-[#0B7A4B] hover:underline"
            >
              <Mail className="w-3 h-3" />
              {creator.email}
            </button>
          )}
        </div>
      </div>
    </section>
  );
});
