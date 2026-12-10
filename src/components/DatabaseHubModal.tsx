import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Database,
  HardDriveDownload,
  Loader2,
  Lock,
  MapPin,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  ShieldCheck,
  Signal,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import { type ConstituencyEntry } from '../config/constants';
import { DEFAULT_APP_CONFIG, safeAvatarUrl, submitAccessRequest } from '../services/accessService';
import { discoverHuggingFaceConstituencies } from '../services/huggingfaceService';
import { clearAllVaultEntries, listVaultEntries } from '../services/localVault';
import {
  clearDatabaseReportCache,
  clearInactiveCache,
  connectRemoteDatabase,
  downloadRemoteDbToVault,
  getEmptyDatabaseInfo,
  unloadActiveSqliteMemoryOnly,
} from '../services/sqliteEngine';
import type {
  ActiveDatabaseInfo,
  AppControlConfig,
  LocalVaultEntry,
  UserProfile,
} from '../types/voter';
import { formatBytes, toBnDigits } from '../utils/bengali';
import { DatabaseFinalReportCard } from './DatabaseFinalReportCard';

interface DatabaseHubModalProps {
  open: boolean;
  activeDb: ActiveDatabaseInfo;
  profile: UserProfile;
  appConfig?: AppControlConfig;
  dbDeliveryEnabled: boolean;
  disabledDbIds?: string[];
  adminUnlocked?: boolean;
  superSpeedMode?: boolean;
  onClose: () => void;
  onDatabaseConnected: (info: ActiveDatabaseInfo) => void;
  onOpenProfile: () => void;
  onProfileSynced?: () => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

const ICON_PALETTES = [
  { bg: 'bg-amber-50', text: 'text-amber-600', border: 'border-amber-200/70' },
  { bg: 'bg-blue-50', text: 'text-blue-600', border: 'border-blue-200/70' },
  { bg: 'bg-emerald-50', text: 'text-emerald-600', border: 'border-emerald-200/70' },
  { bg: 'bg-violet-50', text: 'text-violet-600', border: 'border-violet-200/70' },
  { bg: 'bg-cyan-50', text: 'text-cyan-600', border: 'border-cyan-200/70' },
] as const;

export function DatabaseHubModal({
  open,
  activeDb,
  profile,
  appConfig,
  dbDeliveryEnabled,
  disabledDbIds = [],
  adminUnlocked = false,
  superSpeedMode = false,
  onClose,
  onDatabaseConnected,
  onOpenProfile,
  onProfileSynced,
  onNotify,
}: DatabaseHubModalProps) {
  const [expanded, setExpanded] = useState(false);
  const [constituencies, setConstituencies] = useState<ConstituencyEntry[]>([]);
  const [discovering, setDiscovering] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [topSearch, setTopSearch] = useState('');
  const [smartSearch, setSmartSearch] = useState('');
  const [division, setDivision] = useState('All');
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [requestingId, setRequestingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [failedEntry, setFailedEntry] = useState<ConstituencyEntry | null>(null);
  const [downloadingEntry, setDownloadingEntry] = useState<{
    id: string;
    loaded: number;
    total: number | null;
  } | null>(null);
  const [pendingOfflineReplace, setPendingOfflineReplace] = useState<{
    nextEntry: ConstituencyEntry;
    existingVault: LocalVaultEntry;
  } | null>(null);
  const [vaultEntries, setVaultEntries] = useState<LocalVaultEntry[]>([]);

  const creator = appConfig?.creator_profile ?? DEFAULT_APP_CONFIG.creator_profile;

  const loadSources = (signal?: AbortSignal) => {
    setDiscovering(true);
    setErrorMsg(null);
    setFailedEntry(null);
    setFetchError(null);
    discoverHuggingFaceConstituencies(signal)
      .then((res) => {
        setConstituencies(res.entries);
        if (!res.fromLiveApi && res.error) {
          setFetchError(res.error);
        } else if (res.fromLiveApi && res.entries.length === 0) {
          setFetchError('Hugging Face রিপোজিটরিতে কোনো .db ফাইল পাওয়া যায়নি।');
        }
      })
      .finally(() => setDiscovering(false));
    listVaultEntries().then(setVaultEntries);
  };

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    loadSources(controller.signal);
    return () => controller.abort();
  }, [open]);

  const divisions = useMemo(() => {
    const set = new Set<string>();
    for (const c of constituencies) set.add(c.division);
    return ['All', ...Array.from(set).sort()];
  }, [constituencies]);

  const isAdminBypass = adminUnlocked || profile.role === 'admin';

  const isStoppedByAdmin = (item: ConstituencyEntry): boolean => {
    if (isAdminBypass) return false;
    return disabledDbIds.includes(item.id);
  };

  const isEntryUnlocked = (item: ConstituencyEntry): boolean => {
    if (isAdminBypass) return true;
    if (profile.status === 'BLOCKED') return false;
    if (disabledDbIds.includes(item.id)) return false;
    if (profile.status === 'APPROVED') return true;
    const assigned = (profile.assigned_area || '').toLowerCase();
    if (
      assigned &&
      assigned !== 'unassigned' &&
      (item.id.toLowerCase().includes(assigned) || item.district.toLowerCase().includes(assigned))
    ) {
      return true;
    }
    return item.id.toLowerCase() === 'narayanganj-5';
  };

  const mergedQuery = (smartSearch || topSearch).trim().toLowerCase();

  const filteredConstituencies = useMemo(() => {
    return constituencies.filter((c) => {
      if (division !== 'All' && c.division !== division) return false;
      if (!mergedQuery) return true;
      return (
        c.label.toLowerCase().includes(mergedQuery) ||
        c.bnLabel.toLowerCase().includes(mergedQuery) ||
        c.district.toLowerCase().includes(mergedQuery) ||
        c.division.toLowerCase().includes(mergedQuery) ||
        c.id.toLowerCase().includes(mergedQuery) ||
        c.filename.toLowerCase().includes(mergedQuery)
      );
    });
  }, [constituencies, division, mergedQuery]);

  const approvedCount = useMemo(
    () => constituencies.filter((c) => isEntryUnlocked(c)).length + vaultEntries.length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [constituencies, vaultEntries, profile],
  );

  if (!open) return null;

  const handleClose = () => {
    clearInactiveCache();
    onClose();
  };

  const handleToggleDatabase = async (entry: ConstituencyEntry) => {
    const isCurrentlyActive = activeDb.id === entry.id;

    if (isCurrentlyActive) {
      setConnectingId(entry.id);
      await unloadActiveSqliteMemoryOnly();
      onDatabaseConnected(getEmptyDatabaseInfo());
      setConnectingId(null);
      onNotify(`${entry.bnLabel || entry.filename} বন্ধ করা হয়েছে (RAM পরিষ্কার)`, 'info');
      return;
    }

    if (isStoppedByAdmin(entry)) {
      setErrorMsg('অ্যাডমিন কর্তৃক এই ডাটাবেজ ব্যবহার বন্ধ করা হয়েছে।');
      return;
    }
    if (!dbDeliveryEnabled && !isAdminBypass) {
      setErrorMsg('অ্যাডমিন সাময়িকভাবে রিমোট ডাটাবেজ ডেলিভারি বন্ধ রেখেছেন। লোকাল ফাইল ব্যবহার করুন।');
      return;
    }
    if (profile.status === 'BLOCKED' && !isAdminBypass) {
      setErrorMsg('আপনার ডিভাইসটি ব্লক করা হয়েছে।');
      return;
    }

    setErrorMsg(null);
    setFailedEntry(null);
    setConnectingId(entry.id);
    try {
      const info = await connectRemoteDatabase(
        entry.url,
        entry.bnLabel || entry.filename,
        entry.id,
        entry.sizeBytes,
      );
      onDatabaseConnected(info);
      onNotify(`${entry.bnLabel || entry.filename} চালু হয়েছে (HTTP 206)`, 'success');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'রিমোট .db ফাইলটি স্ট্রিম করা যায়নি।';
      setFailedEntry(entry);
      setErrorMsg(
        `${msg} — অফলাইন বা ভল্টে ডাউনলোড করে সরাসরি খুলতে নিচের বাটন ব্যবহার করুন।`,
      );
    } finally {
      setConnectingId(null);
    }
  };

  const executeOfflineDownload = async (entry: ConstituencyEntry, replacingOld = false) => {
    setErrorMsg(null);
    setPendingOfflineReplace(null);
    setDownloadingEntry({ id: entry.id, loaded: 0, total: entry.sizeBytes ?? null });
    try {
      const info = await downloadRemoteDbToVault(
        entry.url,
        entry.filename,
        entry.bnLabel || entry.filename,
        (loaded, total) => setDownloadingEntry({ id: entry.id, loaded, total }),
        { singleFileOnly: true, activeId: entry.id },
      );
      setFailedEntry(null);
      const updatedVault = await listVaultEntries();
      setVaultEntries(updatedVault);
      onDatabaseConnected(info);
      onNotify(
        replacingOld
          ? `পুরনো ফাইল মুছে ${entry.bnLabel || entry.filename} অফলাইনে সেভ হয়েছে`
          : `${entry.bnLabel || entry.filename} অফলাইনের জন্য ডাউনলোড ও চালু হয়েছে`,
        'success',
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'অফলাইন ফাইল ডাউনলোড করে চালু করা যায়নি।',
      );
    } finally {
      setDownloadingEntry(null);
    }
  };

  const handleToggleOfflineSwitch = async (entry: ConstituencyEntry) => {
    if (downloadingEntry) {
      onNotify('একটি ফাইল ডাউনলোড হচ্ছে, অনুগ্রহ করে অপেক্ষা করুন।', 'warning');
      return;
    }

    if (isStoppedByAdmin(entry)) {
      setErrorMsg('অ্যাডমিন কর্তৃক এই ডাটাবেজ ব্যবহার বন্ধ করা হয়েছে।');
      return;
    }
    if (!isEntryUnlocked(entry)) {
      onNotify('এই ডাটাবেজের অনুমোদন নেওয়া প্রয়োজন।', 'warning');
      return;
    }

    const existingMatch = vaultEntries.find(
      (v) => v.name.trim().toLowerCase() === entry.filename.trim().toLowerCase(),
    );

    if (existingMatch) {
      // Turn OFF offline switch -> delete stored offline file
      await clearAllVaultEntries();
      setVaultEntries([]);
      if (activeDb.id === entry.id && activeDb.sourceType === 'local-vault') {
        clearDatabaseReportCache(entry.id);
        await unloadActiveSqliteMemoryOnly();
        onDatabaseConnected(getEmptyDatabaseInfo());
      }
      onNotify(`${entry.bnLabel || entry.filename} অফলাইন স্টোরেজ থেকে মুছে ফেলা হয়েছে`, 'info');
      return;
    }

    if (vaultEntries.length > 0) {
      // Another file is already saved offline -> warn before replacing
      setPendingOfflineReplace({
        nextEntry: entry,
        existingVault: vaultEntries[0],
      });
      return;
    }

    await executeOfflineDownload(entry, false);
  };

  const handleRequestUnlock = async (entry: ConstituencyEntry) => {
    if (profile.status === 'BLOCKED') {
      onNotify('আপনার ডিভাইসটি ব্লক অবস্থায় আছে।', 'error');
      return;
    }
    setRequestingId(entry.id);
    try {
      const res = await submitAccessRequest({
        full_name: profile.full_name === 'Guest Explorer' ? 'Voter App User' : profile.full_name,
        phone: profile.phone || '',
        requested_area: entry.label,
        note: `Requested access to ${entry.filename} from Database Dashboard`,
      });
      if (onProfileSynced) await onProfileSynced();
      if (res.syncedToCloud) {
        onNotify(`${entry.bnLabel} অনুমতির জন্য অ্যাডমিনের কাছে আবেদন পাঠানো হয়েছে`, 'success');
      } else {
        onNotify(`${entry.bnLabel} রিকোয়েস্ট সেভ হয়েছে — প্রোফাইল থেকে বিস্তারিত দেখুন`, 'warning');
      }
    } finally {
      setRequestingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-3 sm:p-4">
      <div
        className={`w-full ${
          expanded ? 'max-w-4xl' : 'max-w-xl'
        } bg-[#E7F1F0] rounded-[28px] shadow-2xl max-h-[90vh] flex flex-col overflow-hidden transition-all`}
      >
        {/* Top Teal Header Banner */}
        <div className="bg-gradient-to-r from-[#0A6778] via-[#0D7285] to-[#117D91] text-white px-4 sm:px-5 pt-4 pb-5 space-y-4 shrink-0">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => {
                handleClose();
                onOpenProfile();
              }}
              aria-label="Open User Profile"
              className="w-12 h-12 rounded-full bg-white/90 p-0.5 shrink-0 shadow-md overflow-hidden"
            >
              <span className="w-full h-full rounded-full bg-emerald-50 text-emerald-900 flex items-center justify-center overflow-hidden">
                {safeAvatarUrl(profile.avatar_url) ? (
                  <img
                    src={safeAvatarUrl(profile.avatar_url)}
                    alt={profile.full_name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-6 h-6" />
                )}
              </span>
            </button>

            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold tracking-tight truncate">ডাটাবেজ ড্যাশবোর্ড</h2>
              <p className="text-xs text-cyan-100/90 truncate">
                Hugging Face ও লোকাল SQLite ফাইলের তালিকা
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex-1 h-11 rounded-full bg-white flex items-center pl-4 pr-1.5 shadow-sm">
              <input
                type="text"
                value={topSearch}
                onChange={(e) => setTopSearch(e.target.value)}
                placeholder="ডাটাবেজ বা ফাইল খুঁজুন..."
                className="flex-1 bg-transparent text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none min-w-0"
              />
              <span className="w-8 h-8 rounded-full bg-[#094C59] text-white flex items-center justify-center shrink-0">
                <Search className="w-4 h-4" />
              </span>
            </div>

            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-label="Toggle Expand"
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center shrink-0 transition-colors"
            >
              {expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => loadSources()}
              aria-label="Refresh Catalog"
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center shrink-0 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${discovering ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleClose}
              aria-label="Close Dashboard"
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center shrink-0 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-3 sm:p-4 overflow-y-auto flex-1">
          <div className="bg-gradient-to-b from-[#0A6274] to-[#084D5D] rounded-[24px] p-4 sm:p-5 text-white space-y-4 shadow-inner">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-white/12 border border-white/20 flex items-center justify-center shrink-0">
                  <div className="w-7 h-8 rounded-md bg-amber-500 text-white flex flex-col items-center justify-center leading-none shadow-xs">
                    <Database className="w-3.5 h-3.5 mb-0.5" />
                    <span className="text-[8px] font-extrabold">SQL</span>
                  </div>
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold truncate">ভোটার ডাটাবেজ</h3>
                  <p className="text-xs text-cyan-100/90 flex items-center gap-1.5 truncate tabular-nums">
                    <Signal className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <span>{toBnDigits(constituencies.length)}টি রিমোট ফাইল</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{activeDb.label}</span>
                  </p>
                </div>
              </div>
              {vaultEntries.length > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-emerald-400/20 border border-emerald-300/35 text-[10px] font-bold text-emerald-100 flex items-center gap-1 shrink-0">
                  <HardDriveDownload className="w-3 h-3" />
                  অফলাইন: ১টি
                </span>
              )}
            </div>

            {/* 3 Summary Stat Tiles */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-[#073E4A]/85 border border-white/10 p-2.5 flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] text-cyan-100/80 truncate">মোট ফাইল</p>
                  <p className="text-xs sm:text-sm font-bold tabular-nums">{toBnDigits(constituencies.length)}টি</p>
                </div>
              </div>

              <div className="rounded-2xl bg-[#073E4A]/85 border border-white/10 p-2.5 flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-full bg-sky-500/20 text-sky-300 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] text-cyan-100/80 truncate">অনুমোদিত</p>
                  <p className="text-xs sm:text-sm font-bold tabular-nums">{toBnDigits(approvedCount)}টি</p>
                </div>
              </div>

              <div className="rounded-2xl bg-[#073E4A]/85 border border-white/10 p-2.5 flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-full bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] text-cyan-100/80 truncate">সক্রিয়</p>
                  <p className="text-xs font-bold truncate">
                    {activeDb.sourceType === 'none' ? 'নেই' : activeDb.label}
                  </p>
                </div>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3.5 rounded-2xl bg-rose-950/85 border border-rose-400/40 text-xs text-rose-100 space-y-2.5 leading-relaxed">
                <p className="break-all">{errorMsg}</p>
                {failedEntry && (
                  <button
                    type="button"
                    disabled={Boolean(downloadingEntry)}
                    onClick={() => void handleToggleOfflineSwitch(failedEntry)}
                    className="w-full min-h-[38px] px-3 py-2 rounded-xl bg-white text-slate-900 font-bold text-xs flex items-center justify-center gap-2 hover:bg-slate-100 disabled:opacity-70"
                  >
                    {downloadingEntry?.id === failedEntry.id ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
                        <span>
                          ডাউনলোড হচ্ছে: {formatBytes(downloadingEntry.loaded)}
                          {downloadingEntry.total
                            ? ` / ${formatBytes(downloadingEntry.total)}`
                            : ''}
                        </span>
                      </>
                    ) : (
                      <>
                        <HardDriveDownload className="w-4 h-4 text-emerald-700" />
                        <span>অফলাইন সুইচ অন করে ডাউনলোড করুন ({failedEntry.filename})</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1 h-11 rounded-full bg-white flex items-center px-4 gap-2.5 shadow-sm">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={smartSearch}
                  onChange={(e) => setSmartSearch(e.target.value)}
                  placeholder="ডাটাবেজ, জেলা বা কোড দিয়ে স্মার্ট সার্চ করুন..."
                  className="flex-1 bg-transparent text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none min-w-0"
                />
              </div>

              {expanded && divisions.length > 1 && (
                <select
                  value={division}
                  onChange={(e) => setDivision(e.target.value)}
                  aria-label="Division filter"
                  className="h-11 px-4 rounded-full bg-white text-slate-900 text-xs font-semibold focus:outline-none"
                >
                  {divisions.map((d) => (
                    <option key={d} value={d}>
                      {d === 'All' ? 'সব বিভাগ' : d}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Real File List / Loading / Empty-Error State */}
            {discovering ? (
              <div className="bg-white/10 border border-white/15 rounded-2xl p-6 text-center space-y-2">
                <Loader2 className="w-6 h-6 animate-spin mx-auto text-cyan-200" />
                <p className="text-xs text-cyan-100">
                  Hugging Face রিপোজিটরি (Voter-DB-Files) থেকে ফাইল তালিকা আনা হচ্ছে...
                </p>
              </div>
            ) : fetchError || filteredConstituencies.length === 0 ? (
              <div className="bg-white text-slate-900 rounded-2xl p-5 text-center space-y-3">
                <AlertCircle className="w-7 h-7 text-amber-600 mx-auto" />
                <div>
                  <p className="text-sm font-bold">
                    {fetchError ? 'রিমোট ডাটাবেজ পাওয়া যায়নি' : 'কোনো ফাইল পাওয়া যায়নি'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {fetchError ||
                      'আপনার সার্চের সাথে মিলে এমন কোনো .db ফাইল রিপোজিটরিতে নেই।'}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => loadSources()}
                    className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#0A6274] text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    পুনরায় চেষ্টা করুন
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredConstituencies.map((item, idx) => {
                  const palette = ICON_PALETTES[idx % ICON_PALETTES.length];
                  const unlocked = isEntryUnlocked(item);
                  const isActive = activeDb.id === item.id;
                  const isBusy = connectingId === item.id;
                  const isReqBusy = requestingId === item.id;
                  const isOfflineStored = vaultEntries.some(
                    (v) => v.name.trim().toLowerCase() === item.filename.trim().toLowerCase(),
                  );
                  const isDownloadingThis = downloadingEntry?.id === item.id;

                  return (
                    <div
                      key={item.path}
                      className="bg-white text-slate-900 rounded-2xl px-3.5 py-3 space-y-2 shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`relative w-11 h-11 rounded-xl ${palette.bg} border ${palette.border} flex flex-col items-center justify-center shrink-0`}
                          >
                            <Database className={`w-4 h-4 ${palette.text}`} />
                            <span className={`text-[8px] font-extrabold ${palette.text} mt-0.5`}>DB</span>
                            {!unlocked && (
                              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center ring-2 ring-white">
                                <Lock className="w-2.5 h-2.5" />
                              </span>
                            )}
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              {!unlocked && <Lock className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                              <p className="text-sm font-bold text-slate-900 truncate">
                                {item.bnLabel || item.filename}
                              </p>
                            </div>
                            <p className="text-xs text-slate-500 truncate mt-0.5 tabular-nums">
                              {item.filename}
                              {item.sizeBytes ? ` · ${formatBytes(item.sizeBytes)}` : ''}
                            </p>
                          </div>
                        </div>

                        {isStoppedByAdmin(item) ? (
                          <span className="min-h-[34px] px-3 py-1.5 rounded-full bg-rose-100 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0">
                            <Lock className="w-3.5 h-3.5" />
                            অ্যাডমিন কর্তৃক বন্ধ
                          </span>
                        ) : !unlocked ? (
                          <button
                            type="button"
                            disabled={isReqBusy}
                            onClick={() => handleRequestUnlock(item)}
                            className="min-h-[34px] px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                          >
                            {isReqBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Lock className="w-3.5 h-3.5" />
                            )}
                            লকড · অনুমতি নিন
                          </button>
                        ) : (
                          <div className="flex flex-col sm:flex-row items-end sm:items-center gap-2 shrink-0">
                            {/* Offline Storage Switch (Single-file rule) */}
                            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-full px-2 py-1">
                              <span
                                className={`text-[10px] font-bold flex items-center gap-1 ${
                                  isOfflineStored ? 'text-sky-700' : 'text-slate-500'
                                }`}
                              >
                                {isDownloadingThis ? (
                                  <Loader2 className="w-3 h-3 animate-spin text-sky-700" />
                                ) : isOfflineStored ? (
                                  <HardDriveDownload className="w-3 h-3" />
                                ) : (
                                  <WifiOff className="w-3 h-3" />
                                )}
                                অফলাইন
                              </span>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={isOfflineStored}
                                disabled={Boolean(downloadingEntry)}
                                onClick={() => void handleToggleOfflineSwitch(item)}
                                aria-label={`অফলাইন সুইচ ${item.filename}`}
                                className={`relative w-10 h-6 rounded-full transition-colors duration-150 flex items-center px-0.5 disabled:opacity-60 ${
                                  isOfflineStored ? 'bg-sky-600' : 'bg-slate-300'
                                }`}
                              >
                                <span
                                  className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
                                    isOfflineStored ? 'translate-x-4' : 'translate-x-0'
                                  }`}
                                />
                              </button>
                            </div>

                            {/* Active Search Switch */}
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wide ${
                                  isActive
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {isBusy ? '...' : isActive ? 'ON' : 'OFF'}
                              </span>

                              <button
                                type="button"
                                role="switch"
                                aria-checked={isActive}
                                disabled={isBusy}
                                onClick={() => handleToggleDatabase(item)}
                                aria-label={`Toggle ${item.filename}`}
                                className={`relative w-12 h-7 rounded-full transition-colors duration-150 flex items-center px-1 ${
                                  isActive ? 'bg-emerald-600' : 'bg-[#DC2626]'
                                }`}
                              >
                                <span
                                  className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
                                    isActive ? 'translate-x-5' : 'translate-x-0'
                                  }`}
                                />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {isDownloadingThis && (
                        <div className="rounded-xl bg-sky-50 border border-sky-200 px-3 py-2 text-[11px] font-semibold text-sky-900 flex items-center justify-between gap-2 tabular-nums">
                          <span className="flex items-center gap-1.5">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-700" />
                            অফলাইনের জন্য ডাউনলোড হচ্ছে...
                          </span>
                          <span>
                            {formatBytes(downloadingEntry.loaded)}
                            {downloadingEntry.total
                              ? ` / ${formatBytes(downloadingEntry.total)}`
                              : ''}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <p className="text-[11px] sm:text-xs text-cyan-100/95 leading-relaxed pt-1">
              সুইচ চালু (ON) থাকা ভোটার ডাটাবেজ থেকে তথ্য খোঁজা হবে, অফলাইন সুইচ ক্লিক করলে, ফাইলটি আপনার স্টোরেজে থাকবে এবং অফলাইনে ব্যবহার করতে পারবেন
            </p>
          </div>

          {/* Real Database Final Report Section below ভোটার ডাটাবেজ */}
          {activeDb.sourceType !== 'none' && (
            <DatabaseFinalReportCard
              testId="modal-db-final-report"
              activeDb={activeDb}
              creator={creator}
              superSpeedMode={superSpeedMode}
              enabled={open}
              onNotify={onNotify}
              className="mt-4"
            />
          )}
        </div>
      </div>

      {/* Offline Single-File Overwrite Warning Modal */}
      {pendingOfflineReplace && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPendingOfflineReplace(null);
          }}
        >
          <div className="w-full max-w-sm bg-white rounded-3xl border-2 border-amber-400 shadow-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                  সতর্ক নোটিফিকেশন
                </span>
                <h4 className="text-base font-extrabold text-slate-900 mt-1">
                  পূর্বের অফলাইন ফাইল মুছে ফেলা হবে
                </h4>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
              অফলাইন স্টোরেজে একসাথে শুধুমাত্র <span className="font-bold text-slate-900">১টি ফাইল</span> সংরক্ষণ করা যায়। আপনি ইতিমধ্যে{' '}
              <span className="font-bold text-rose-700">{pendingOfflineReplace.existingVault.name}</span> সংরক্ষণ করেছেন।
              <br />
              <span className="font-bold text-emerald-800">
                {pendingOfflineReplace.nextEntry.bnLabel || pendingOfflineReplace.nextEntry.filename}
              </span>{' '}
              এর অফলাইন সুইচ অন করলে পুরনো ফাইলটি ডিলিট হয়ে নতুন ফাইল ডাউনলোড হবে। আপনি কি রাজি?
            </p>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => void executeOfflineDownload(pendingOfflineReplace.nextEntry, true)}
                className="w-full h-11 rounded-2xl bg-[#0A6274] hover:bg-[#084D5D] text-white text-xs sm:text-sm font-bold transition-colors"
              >
                হ্যাঁ, পুরনো ফাইল ডিলিট করে ডাউনলোড করুন
              </button>
              <button
                type="button"
                onClick={() => setPendingOfflineReplace(null)}
                className="w-full h-10 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors"
              >
                না, বাতিল করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
