import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Ban,
  BellRing,
  CheckCircle2,
  ChevronRight,
  Clock,
  Cloud,
  Database,
  Eye,
  FileText,
  FolderOpen,
  Gauge,
  HardDrive,
  History,
  ImagePlus,
  KeyRound,
  Layers,
  LayoutGrid,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Play,
  Power,
  QrCode,
  Radio,
  RefreshCw,
  Save,
  Search,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Unlock,
  User,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import type { ConstituencyEntry } from '../config/constants';
import {
  BD_DISTRICTS,
  BD_DIVISIONS,
  getDivisionBnName,
  getUniqueSqlCssPalette,
} from '../data/bdLocations';
import {
  DEFAULT_NID_ACTIVE_MESSAGE,
  deleteUserAccount,
  fetchAdminQueue,
  safeAvatarUrl,
  safeExternalHttpUrl,
  safeSplashImageUrl,
  toggleGlobalDatabaseLock,
  toggleUserDatabaseLock,
  updateAdminSettings,
  updateAppControlConfig,
  updateDeviceStatus,
} from '../services/accessService';
import { listVaultEntries } from '../services/localVault';
import type {
  AdminSettings,
  AppControlConfig,
  AuditLogEntry,
  UserProfile,
  UserStatus,
} from '../types/voter';
import { formatBytes, toBnDigits } from '../utils/bengali';
import { autoCompressImageFile } from '../utils/imageCompress';
import { AdminLoginSettingsTab } from './AdminLoginSettingsTab';
import { NidWindowIntroOverlay } from './NidWindowIntroOverlay';
import { SplashOverlay } from './SplashOverlay';

interface AdminPanelModalProps {
  open: boolean;
  currentSettings: AdminSettings;
  currentAppConfig: AppControlConfig;
  constituencies: ConstituencyEntry[];
  activeDbId: string;
  switchingDb?: boolean;
  onClose: () => void;
  onSettingsUpdated: (settings: AdminSettings) => void;
  onAppConfigUpdated: (config: AppControlConfig) => void;
  onRefreshCurrentUser: () => Promise<void>;
  onSelectConstituency: (entryId: string) => Promise<void> | void;
  onRefreshConstituencies?: () => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

type BottomTab = 'dashboard' | 'users' | 'database' | 'login_settings' | 'logs';
type DashboardSubTab = 'hub' | 'splash_android' | 'nid_creator';
type UserFilter = 'ALL' | 'APPROVED' | 'PENDING' | 'BLOCKED' | 'DEMO' | 'ADMIN';

const SPLASH_SPEED_PRESETS = [
  { label: 'অতি দ্রুত (১৬০ ms)', ms: 160 },
  { label: 'দ্রুত (২৪০ ms)', ms: 240 },
  { label: 'মাঝারি (৪০০ ms)', ms: 400 },
  { label: 'ধীর (৭৫০ ms)', ms: 750 },
] as const;

function getStatusBn(status: UserStatus): string {
  switch (status) {
    case 'APPROVED':
      return 'সক্রিয়';
    case 'PENDING':
      return 'অপেক্ষমাণ';
    case 'BLOCKED':
      return 'ব্লকড';
    default:
      return 'ডেমো';
  }
}

export function AdminPanelModal({
  open,
  currentSettings,
  currentAppConfig,
  constituencies,
  activeDbId,
  switchingDb = false,
  onClose,
  onSettingsUpdated,
  onAppConfigUpdated,
  onRefreshCurrentUser,
  onSelectConstituency,
  onRefreshConstituencies,
  onNotify,
}: AdminPanelModalProps) {
  const [bottomTab, setBottomTab] = useState<BottomTab>('users');
  const [dashboardSubTab, setDashboardSubTab] = useState<DashboardSubTab>('hub');
  const [userFilter, setUserFilter] = useState<UserFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [settings, setSettings] = useState<AdminSettings>(currentSettings);
  const [appConfig, setAppConfig] = useState<AppControlConfig>(currentAppConfig);
  const [supabaseLatencyMs, setSupabaseLatencyMs] = useState<number>(81);
  const [lastSyncTimeText, setLastSyncTimeText] = useState<string>('');
  const [vaultCount, setVaultCount] = useState<number>(0);
  const [globalDisabledDbs, setGlobalDisabledDbs] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingAppConfig, setSavingAppConfig] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [editArea, setEditArea] = useState('');
  const [deletingUid, setDeletingUid] = useState<string | null>(null);

  // Splash & Creator controls
  const [splashUrlInput, setSplashUrlInput] = useState('');
  const [compressingSplash, setCompressingSplash] = useState(false);
  const [previewingSplash, setPreviewingSplash] = useState(false);
  const [previewingIntro, setPreviewingIntro] = useState(false);
  const splashFileRef = useRef<HTMLInputElement>(null);
  const creatorPhotoRef = useRef<HTMLInputElement>(null);

  // Database Explorer state: Division -> District -> Bengali Seat SQL Files -> User Profiles & Stop Access
  const [selectedDivisionId, setSelectedDivisionId] = useState<string | null>(null);
  const [selectedDistrictId, setSelectedDistrictId] = useState<string | null>(null);
  const [dbSearchQuery, setDbSearchQuery] = useState('');
  const [selectedDbForUsers, setSelectedDbForUsers] = useState<ConstituencyEntry | null>(null);
  const [busyDbUserKey, setBusyDbUserKey] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    const [res, vault] = await Promise.all([fetchAdminQueue(), listVaultEntries()]);
    setVaultCount(vault.length);
    setSupabaseLatencyMs(res.supabaseLatencyMs);
    setLastSyncTimeText(
      toBnDigits(
        new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }),
      ),
    );
    if (res.error) {
      setLoadError(res.error);
    } else {
      setProfiles(res.profiles);
      setLogs(res.logs);
      setSettings(res.settings);
      setAppConfig(res.appConfig);
      setGlobalDisabledDbs(res.globalDisabledDbs);
      onSettingsUpdated(res.settings);
      onAppConfigUpdated(res.appConfig);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!open) return;
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const counts = useMemo(() => {
    let approved = 0;
    let pending = 0;
    let blocked = 0;
    let demo = 0;
    let admin = 0;
    for (const p of profiles) {
      if (p.status === 'APPROVED') approved++;
      else if (p.status === 'PENDING') pending++;
      else if (p.status === 'BLOCKED') blocked++;
      else demo++;
      if (p.role === 'admin') admin++;
    }
    return { approved, pending, blocked, demo, admin };
  }, [profiles]);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles.filter((p) => {
      if (userFilter === 'ADMIN' && p.role !== 'admin') return false;
      if (
        userFilter !== 'ALL' &&
        userFilter !== 'ADMIN' &&
        p.status !== userFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.full_name.toLowerCase().includes(q) ||
        p.uid.toLowerCase().includes(q) ||
        (p.phone || '').toLowerCase().includes(q) ||
        (p.assigned_area || '').toLowerCase().includes(q) ||
        p.device_fingerprint.toLowerCase().includes(q)
      );
    });
  }, [profiles, userFilter, searchQuery]);

  const uniqueFileIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    constituencies.forEach((c, idx) => {
      map.set(c.path || c.id, idx);
    });
    return map;
  }, [constituencies]);

  const divisionCards = useMemo(() => {
    const list = BD_DIVISIONS.map((div) => {
      const files = constituencies.filter(
        (c) => c.division.toLowerCase() === div.id.toLowerCase(),
      );
      const districtSet = new Set(files.map((f) => f.districtId));
      return {
        id: div.id,
        bnName: div.bnName,
        enName: div.enName,
        fileCount: files.length,
        districtCount: districtSet.size,
      };
    });

    const otherFiles = constituencies.filter(
      (c) => !BD_DIVISIONS.some((d) => d.id.toLowerCase() === c.division.toLowerCase()),
    );
    if (otherFiles.length > 0) {
      list.push({
        id: 'Other',
        bnName: 'অন্যান্য বিভাগ',
        enName: 'Other',
        fileCount: otherFiles.length,
        districtCount: new Set(otherFiles.map((f) => f.districtId)).size,
      });
    }
    return list;
  }, [constituencies]);

  const districtCards = useMemo(() => {
    if (!selectedDivisionId) return [];
    const baseDistricts = BD_DISTRICTS.filter(
      (d) => d.divisionId.toLowerCase() === selectedDivisionId.toLowerCase(),
    ).map((d) => ({
      id: d.id,
      bnName: d.bnName,
      enName: d.enName,
      files: constituencies.filter(
        (c) =>
          c.division.toLowerCase() === selectedDivisionId.toLowerCase() &&
          c.districtId.toLowerCase() === d.id.toLowerCase(),
      ),
    }));

    const knownIds = new Set(baseDistricts.map((d) => d.id.toLowerCase()));
    const extraById = new Map<
      string,
      { id: string; bnName: string; enName: string; files: ConstituencyEntry[] }
    >();
    for (const c of constituencies) {
      if (
        c.division.toLowerCase() === selectedDivisionId.toLowerCase() &&
        !knownIds.has(c.districtId.toLowerCase())
      ) {
        const key = c.districtId.toLowerCase();
        const existing = extraById.get(key);
        if (existing) {
          existing.files.push(c);
        } else {
          extraById.set(key, {
            id: c.districtId,
            bnName: c.bnDistrict || c.district,
            enName: c.district,
            files: [c],
          });
        }
      }
    }

    const merged = [...baseDistricts, ...Array.from(extraById.values())];
    // Sort districts that have real files first, preserving natural order within each group
    return merged.sort((a, b) => {
      if (a.files.length > 0 && b.files.length === 0) return -1;
      if (a.files.length === 0 && b.files.length > 0) return 1;
      return b.files.length - a.files.length;
    });
  }, [selectedDivisionId, constituencies]);

  const activeDistrictObj = useMemo(() => {
    if (!selectedDistrictId) return null;
    return (
      districtCards.find((d) => d.id.toLowerCase() === selectedDistrictId.toLowerCase()) || null
    );
  }, [districtCards, selectedDistrictId]);

  const dbSearchMatches = useMemo(() => {
    const q = dbSearchQuery.trim().toLowerCase();
    if (!q) return [];
    return constituencies.filter(
      (c) =>
        c.bnLabel.toLowerCase().includes(q) ||
        c.bnDistrict.toLowerCase().includes(q) ||
        c.bnDivision.toLowerCase().includes(q) ||
        c.label.toLowerCase().includes(q) ||
        c.district.toLowerCase().includes(q) ||
        c.division.toLowerCase().includes(q),
    );
  }, [constituencies, dbSearchQuery]);

  if (!open) return null;

  const handleOpenUserDetail = (user: UserProfile) => {
    setSelectedUser(user);
    setEditArea(user.assigned_area || '');
  };

  const handleSetStatus = async (
    uid: string,
    status: UserStatus,
    assignedArea?: string,
    role?: 'user' | 'admin',
  ) => {
    const res = await updateDeviceStatus(uid, status, assignedArea, role);
    if (!res.ok) {
      onNotify(res.error || 'স্ট্যাটাস আপডেট করা যায়নি', 'error');
      return;
    }
    setProfiles((prev) =>
      prev.map((p) =>
        p.uid === uid
          ? {
              ...p,
              status,
              assigned_area: assignedArea ?? p.assigned_area,
              role: role ?? p.role,
            }
          : p,
      ),
    );
    if (selectedUser && selectedUser.uid === uid) {
      setSelectedUser((prev) =>
        prev
          ? {
              ...prev,
              status,
              assigned_area: assignedArea ?? prev.assigned_area,
              role: role ?? prev.role,
            }
          : null,
      );
    }
    await onRefreshCurrentUser();
    onNotify(`${uid} আপডেট হয়েছে: ${getStatusBn(status)}`, 'success');
  };

  const handleDeleteUser = async (uid: string) => {
    setDeletingUid(uid);
    const res = await deleteUserAccount(uid);
    setDeletingUid(null);
    if (!res.ok) {
      onNotify(res.error || 'অ্যাকাউন্ট ডিলিট করা যায়নি', 'error');
      return;
    }
    setProfiles((prev) => prev.filter((p) => p.uid !== uid));
    if (selectedUser?.uid === uid) {
      setSelectedUser(null);
    }
    await onRefreshCurrentUser();
    onNotify('ব্যবহারকারীর অ্যাকাউন্ট স্থায়ীভাবে ডিলিট হয়েছে — এখন এই ফোন থেকে পুনরায় আবেদন করা যাবে', 'success');
  };

  const handleToggleGlobalDb = async (dbEntry: ConstituencyEntry) => {
    const isCurrentlyDisabled = globalDisabledDbs.includes(dbEntry.id);
    setBusyDbUserKey(`global:${dbEntry.id}`);
    const res = await toggleGlobalDatabaseLock(
      dbEntry.id,
      !isCurrentlyDisabled,
      globalDisabledDbs,
    );
    setBusyDbUserKey(null);
    if (!res.ok) {
      onNotify(res.error || 'ডাটাবেজ স্ট্যাটাস পরিবর্তন করা যায়নি', 'error');
      return;
    }
    setGlobalDisabledDbs(res.globalDisabledDbs);
    await onRefreshCurrentUser();
    onNotify(
      !isCurrentlyDisabled
        ? `${dbEntry.bnLabel} সকল ব্যবহারকারীর জন্য বন্ধ করা হয়েছে`
        : `${dbEntry.bnLabel} পুনরায় চালু করা হয়েছে`,
      'success',
    );
  };

  const handleToggleUserDb = async (user: UserProfile, dbEntry: ConstituencyEntry) => {
    const isCurrentlyDisabled = (user.disabled_dbs || []).includes(dbEntry.id);
    const actionKey = `${user.uid}:${dbEntry.id}`;
    setBusyDbUserKey(actionKey);
    const res = await toggleUserDatabaseLock(user, dbEntry.id, !isCurrentlyDisabled);
    setBusyDbUserKey(null);
    if (!res.ok) {
      onNotify(res.error || 'ব্যবহারকারীর ডাটাবেজ অ্যাক্সেস আপডেট ব্যর্থ হয়েছে', 'error');
      return;
    }
    setProfiles((prev) =>
      prev.map((p) => (p.uid === user.uid ? { ...p, disabled_dbs: res.disabledDbs } : p)),
    );
    if (selectedUser?.uid === user.uid) {
      setSelectedUser((prev) => (prev ? { ...prev, disabled_dbs: res.disabledDbs } : null));
    }
    await onRefreshCurrentUser();
    onNotify(
      !isCurrentlyDisabled
        ? `${user.full_name}-এর জন্য ${dbEntry.bnLabel} বন্ধ করা হয়েছে`
        : `${user.full_name}-এর জন্য ${dbEntry.bnLabel} চালু করা হয়েছে`,
      'success',
    );
  };

  const handleSaveSettings = async (patch: Partial<AdminSettings>) => {
    setSaving(true);
    const next = { ...settings, ...patch };
    setSettings(next);
    const res = await updateAdminSettings(next);
    setSaving(false);
    if (!res.ok) {
      onNotify(res.error || 'Supabase সেটিংস সেভ করা যায়নি', 'error');
      return;
    }
    onSettingsUpdated(next);
    onNotify('সিস্টেম সেটিংস আপডেট হয়েছে', 'success');
  };

  const handleSaveAppConfig = async (nextConfig: AppControlConfig, successText: string) => {
    setSavingAppConfig(true);
    const res = await updateAppControlConfig(nextConfig);
    setSavingAppConfig(false);
    setAppConfig(res.config);
    onAppConfigUpdated(res.config);
    if (!res.ok) {
      onNotify(res.error || 'Supabase-এ কনফিগারেশন সেভ করা যায়নি', 'error');
      return;
    }
    await onRefreshCurrentUser();
    onNotify(successText, 'success');
  };

  const handleSplashMultiFileAdd = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setCompressingSplash(true);
    try {
      const added = [];
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        const compressed = await autoCompressImageFile(file, {
          maxDim: 680,
          maxBytes: 58 * 1024,
          squareCrop: false,
        });
        added.push({
          id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          url: compressed.dataUrl,
          sizeLabel: `হালকা কম্প্রেসড · ~${Math.max(1, Math.round(compressed.compressedBytes / 1024))} KB`,
        });
      }
      if (added.length > 0) {
        const next = {
          ...appConfig,
          splash_images: [...appConfig.splash_images, ...added],
        };
        setAppConfig(next);
        onNotify(`${toBnDigits(added.length)}টি ছবি হালকা কম্প্রেস করে যুক্ত হয়েছে — সেভ করুন`, 'success');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'ছবি প্রসেস করা যায়নি', 'error');
    } finally {
      setCompressingSplash(false);
      e.target.value = '';
    }
  };

  const handleAddSplashUrl = () => {
    const valid = safeExternalHttpUrl(splashUrlInput);
    if (!valid) {
      onNotify('অনুগ্রহ করে সঠিক https:// বা http:// ছবির লিংক দিন।', 'warning');
      return;
    }
    setAppConfig((prev) => ({
      ...prev,
      splash_images: [
        ...prev.splash_images,
        {
          id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          url: valid,
          sizeLabel: 'অনলাইন URL ছবি',
        },
      ],
    }));
    setSplashUrlInput('');
    onNotify('ছবির লিংক তালিকায় যুক্ত হয়েছে — সেভ করুন', 'success');
  };

  const handleMoveSplashImage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= appConfig.splash_images.length) return;
    setAppConfig((prev) => {
      const arr = [...prev.splash_images];
      const [item] = arr.splice(idx, 1);
      arr.splice(target, 0, item);
      return { ...prev, splash_images: arr };
    });
  };

  const handleDeleteSplashImage = (id: string) => {
    setAppConfig((prev) => ({
      ...prev,
      splash_images: prev.splash_images.filter((img) => img.id !== id),
    }));
  };

  const handleCreatorPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const compressed = await autoCompressImageFile(file, {
        maxDim: 220,
        maxBytes: 34 * 1024,
        squareCrop: true,
      });
      setAppConfig((prev) => ({
        ...prev,
        creator_profile: {
          ...prev.creator_profile,
          photo_url: compressed.dataUrl,
        },
      }));
      onNotify('প্রস্তুতকারকের ছবি হালকা কম্প্রেস হয়েছে — প্রোফাইল সেভ করুন', 'success');
    } catch {
      onNotify('ছবি প্রসেস করা যায়নি', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const headerTitle =
    bottomTab === 'users'
      ? 'ইউজার ম্যানেজমেন্ট'
      : bottomTab === 'dashboard'
        ? 'অ্যাপ্লিকেশন কন্ট্রোল ও গ্লোবাল সেটিংস'
        : bottomTab === 'database'
          ? 'ডাটাবেজ অ্যাক্সেস কন্ট্রোল'
          : bottomTab === 'login_settings'
            ? 'লগ ইন সেটিং'
            : 'অডিট ও অ্যাক্টিভিটি লগ';

  const headerSubtitle =
    bottomTab === 'users'
      ? `মোট ব্যবহারকারী: ${toBnDigits(profiles.length)} জন`
      : bottomTab === 'login_settings'
        ? 'ডেস্কটপ লগইন পাতার প্রতিটি লেখা, প্রশ্ন-উত্তর, ফুটার ও ওপেনিং অ্যানিমেশন কাস্টমাইজ করুন'
        : bottomTab === 'logs'
          ? `সর্বশেষ ${toBnDigits(logs.length)}টি ইভেন্ট`
          : 'সার্ভার, স্প্ল্যাশ অ্যানিমেশন, এনআইডি বার্তা ও গ্লোবাল কন্ট্রোল';

  return (
    <div className="fixed inset-0 z-50 bg-[#F6F8FB] flex flex-col overflow-hidden">
      <div className="desktop-portal-shell w-full h-full flex flex-col overflow-hidden">
        {/* Top Admin Desktop App Bar */}
        <header className="bg-white border-b border-slate-200/80 px-6 py-3 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#062E61] to-[#0E569E] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 truncate">{headerTitle}</h2>
              <p className="text-xs text-slate-500 truncate tabular-nums">{headerSubtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setBottomTab('login_settings')}
              title="লগ ইন সেটিং"
              aria-label="লগ ইন সেটিং"
              className={`h-10 px-3.5 rounded-xl flex items-center gap-2 text-xs font-bold transition-colors ${
                bottomTab === 'login_settings'
                  ? 'bg-[#062E61] text-white'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
              }`}
            >
              <KeyRound className="w-4 h-4" />
              <span>লগ ইন সেটিং</span>
            </button>

            <button
              type="button"
              onClick={() => setBottomTab((t) => (t === 'dashboard' ? 'users' : 'dashboard'))}
              title="সিস্টেম কন্ট্রোল"
              aria-label="System Controls"
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                bottomTab === 'dashboard'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                void loadData();
                if (onRefreshConstituencies) void onRefreshConstituencies();
              }}
              disabled={loading}
              title="রিফ্রেশ করুন"
              aria-label="Refresh Admin Data"
              className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={onClose}
              title="বের হন"
              aria-label="Close Admin Panel"
              className="w-10 h-10 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Desktop Top Navigation Tabs */}
        <nav
          aria-label="Admin Desktop Navigation"
          className="bg-white border-b border-slate-200 px-6 flex items-center gap-2 h-12 shrink-0"
        >
          {(
            [
              ['dashboard', 'ড্যাশবোর্ড', LayoutGrid],
              ['users', 'ইউজার', Users],
              ['database', 'ডাটাবেজ', Database],
              ['login_settings', 'লগ ইন সেটিং', KeyRound],
              ['logs', 'লগ', History],
            ] as Array<[BottomTab, string, typeof LayoutGrid]>
          ).map(([tabKey, label, Icon]) => {
            const active = bottomTab === tabKey;
            return (
              <button
                key={tabKey}
                type="button"
                onClick={() => setBottomTab(tabKey)}
                className={`h-9 px-4 rounded-lg flex items-center gap-2 text-xs transition-colors ${
                  active
                    ? 'bg-[#062E61] text-white font-bold shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-semibold'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {loadError && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
              <p className="font-bold">সার্ভার সিঙ্ক ত্রুটি</p>
              <p className="mt-0.5 text-amber-800">{loadError}</p>
            </div>
          )}

          {bottomTab === 'users' && (
            <>
              {/* Urgent Approval / Issue Alert Card (Matches Screenshot) */}
              {(counts.pending > 0 || counts.blocked > 0 || settings.global_kill_switch) && (
                <div className="rounded-[22px] bg-[#FFF1F3] border border-rose-200/80 p-3.5 sm:p-4 flex items-center justify-between gap-3 shadow-xs">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-[#E11D48] text-white flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs sm:text-sm font-bold text-[#9F1239]">
                        {settings.global_kill_switch
                          ? 'গ্লোবাল কিল সুইচ চালু রয়েছে'
                          : 'জরুরি অনুমোদন সতর্কতা'}
                      </p>
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#E11D48] text-white text-[11px] font-bold tabular-nums">
                        {toBnDigits(counts.pending + counts.blocked)}টি সমাধানের অপেক্ষায়
                      </span>
                      <p className="text-[11px] text-[#881337] leading-snug">
                        {counts.pending > 0
                          ? `${toBnDigits(counts.pending)}টি ডিভাইস অনুমোদনের অপেক্ষায় রয়েছে। দ্রুত যাচাই করুন।`
                          : 'সিস্টেমের অ্যাক্সেস ও নিরাপত্তার অবস্থা পরীক্ষা করুন।'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setUserFilter(counts.pending > 0 ? 'PENDING' : 'BLOCKED')}
                    className="min-h-[38px] px-4 py-2 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold shrink-0 transition-colors"
                  >
                    সমাধান
                  </button>
                </div>
              )}

              {/* Section Header */}
              <div>
                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900">ইউজার ম্যানেজমেন্ট</h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  মোট {toBnDigits(profiles.length)} জন নিবন্ধিত প্রোফাইল
                </p>
              </div>

              {/* Search Bar */}
              <div className="h-11 rounded-full bg-white border border-slate-200 px-4 flex items-center gap-2.5 shadow-xs">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="search user..."
                  className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none min-w-0"
                />
              </div>

              {/* Filter Buttons Row (Matches Screenshot Pill Buttons) */}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['ALL', `সব (${toBnDigits(profiles.length)})`],
                    ['APPROVED', `সক্রিয় (${toBnDigits(counts.approved)})`],
                    ['PENDING', `অপেক্ষমাণ (${toBnDigits(counts.pending)})`],
                    ['BLOCKED', `ব্লকড (${toBnDigits(counts.blocked)})`],
                    ['DEMO', `ডেমো (${toBnDigits(counts.demo)})`],
                    ['ADMIN', `অ্যাডমিন (${toBnDigits(counts.admin)})`],
                  ] as Array<[UserFilter, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setUserFilter(key)}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors whitespace-nowrap ${
                      userFilter === key
                        ? 'bg-[#0088E8] border-[#0088E8] text-white shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* User Cards List */}
              <div className="space-y-3">
                {filteredProfiles.length === 0 ? (
                  <div className="bg-white rounded-[22px] border border-slate-200 p-8 text-center text-xs text-slate-500">
                    কোনো ব্যবহারকারী পাওয়া যায়নি।
                  </div>
                ) : (
                  filteredProfiles.map((dev) => {
                    const statusBn = getStatusBn(dev.status);
                    const dotColor =
                      dev.status === 'APPROVED'
                        ? 'bg-emerald-500'
                        : dev.status === 'PENDING'
                          ? 'bg-amber-500'
                          : dev.status === 'BLOCKED'
                            ? 'bg-rose-500'
                            : 'bg-slate-400';

                    const badgeColor =
                      dev.status === 'APPROVED'
                        ? 'bg-[#059669] text-white'
                        : dev.status === 'PENDING'
                          ? 'bg-amber-500 text-white'
                          : dev.status === 'BLOCKED'
                            ? 'bg-[#E11D48] text-white'
                            : 'bg-slate-200 text-slate-700';

                    const roleStatusTextColor =
                      dev.status === 'BLOCKED'
                        ? 'text-[#E11D48]'
                        : dev.status === 'PENDING'
                          ? 'text-amber-700'
                          : 'text-slate-700';

                    const createdText = dev.created_at
                      ? new Date(dev.created_at).toLocaleDateString('en-GB').replace(/\//g, '-')
                      : 'নতুন নিবন্ধন';

                    return (
                      <div
                        key={dev.uid}
                        className="bg-white rounded-[22px] border border-slate-200/80 shadow-xs p-4 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative w-13 h-13 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                            {safeAvatarUrl(dev.avatar_url) ? (
                              <img
                                src={safeAvatarUrl(dev.avatar_url)}
                                alt={dev.full_name}
                                className="w-full h-full rounded-full object-cover"
                              />
                            ) : (
                              <User className="w-6 h-6 text-slate-600" />
                            )}
                            <span
                              className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full ring-2 ring-white ${dotColor}`}
                            />
                          </div>

                          <div className="min-w-0 space-y-0.5">
                            <p className="text-sm sm:text-base font-bold text-slate-900 truncate">
                              {dev.full_name}
                            </p>
                            <p className={`text-xs font-bold ${roleStatusTextColor}`}>
                              {dev.role === 'admin' ? 'Admin' : 'User'} • {statusBn}
                            </p>
                            <p className="text-xs font-mono text-slate-600 tabular-nums truncate">
                              {dev.phone || dev.uid}
                            </p>
                            <p className="text-[11px] text-slate-400 tabular-nums">
                              Created date: {createdText}
                            </p>
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              <span
                                className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${
                                  dev.status === 'APPROVED'
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                    : 'bg-sky-50 border-sky-200 text-sky-700'
                                }`}
                              >
                                {dev.status === 'APPROVED'
                                  ? 'NID অনুমোদিত'
                                  : `এরিয়া: ${dev.assigned_area || 'অনির্ধারিত'}`}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-2 shrink-0">
                          <span className={`px-3 py-0.5 rounded-full text-[11px] font-bold ${badgeColor}`}>
                            {statusBn}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleOpenUserDetail(dev)}
                            className="min-h-[36px] px-4 py-1.5 rounded-full bg-[#0088E8] hover:bg-[#0073C6] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs active:scale-95 transition-all"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            ওপেন
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}

          {bottomTab === 'dashboard' && (
            <div className="space-y-4 max-w-3xl mx-auto">
              {/* Sub-Navigation Pills inside Application Control & Global Settings */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {(
                  [
                    ['hub', '১. সার্ভার হাব ও কন্ট্রোল'],
                    ['splash_android', '২. স্প্ল্যাশ ইমেজ সেটিংস'],
                    ['nid_creator', '৩. এনআইডি বার্তা ও প্রস্তুতকারক'],
                  ] as Array<[DashboardSubTab, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDashboardSubTab(key)}
                    className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap transition-colors ${
                      dashboardSubTab === key
                        ? 'bg-[#095E4B] border-[#095E4B] text-white shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {dashboardSubTab === 'hub' && (
                <div className="space-y-4">
                  {/* ডিজিটাল সার্ভার হাব (Screenshot 3 Design) */}
                  <div className="rounded-[26px] bg-gradient-to-b from-[#073B30] to-[#04241D] text-white p-4 sm:p-5 space-y-4 shadow-lg">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="relative w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center">
                          <Radio className="w-5 h-5 text-emerald-300" />
                          <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-[#073B30]" />
                        </div>
                        <div>
                          <h3 className="text-base font-extrabold tracking-tight">ডিজিটাল সার্ভার হাব</h3>
                          <p className="text-[11px] font-bold text-emerald-300 tracking-wider flex items-center gap-1">
                            <span className="inline-flex items-end gap-0.5 h-3">
                              <span className="w-1 h-1.5 bg-emerald-400 rounded-xs" />
                              <span className="w-1 h-2 bg-emerald-400 rounded-xs" />
                              <span className="w-1 h-2.5 bg-emerald-400 rounded-xs" />
                              <span className="w-1 h-3 bg-emerald-400 rounded-xs" />
                            </span>
                            ONLINE
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => void loadData()}
                        aria-label="Ping Server Hub"
                        className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center transition-colors"
                      >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                      </button>
                    </div>

                    {/* 3 Live Metric Tiles */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-2xl bg-white/8 border border-white/10 px-3 py-2.5 flex items-center gap-2 min-w-0">
                        <span className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                          <Wifi className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[10px] text-emerald-100/75">সংযোগ</p>
                          <p className="text-xs font-extrabold truncate">
                            {loadError ? 'ত্রুটি' : 'সক্রিয়'}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-2xl bg-white/8 border border-white/10 px-3 py-2.5 flex items-center gap-2 min-w-0">
                        <span className="w-8 h-8 rounded-full bg-cyan-500/20 text-cyan-300 flex items-center justify-center shrink-0">
                          <Gauge className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[10px] text-emerald-100/75">পিং গতি</p>
                          <p className="text-xs font-extrabold tabular-nums truncate">
                            {toBnDigits(supabaseLatencyMs)} ms
                          </p>
                        </div>
                      </div>

                      <div className="rounded-2xl bg-white/8 border border-white/10 px-3 py-2.5 flex items-center gap-2 min-w-0">
                        <span className="w-8 h-8 rounded-full bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
                          <Clock className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[10px] text-emerald-100/75">সর্বশেষ</p>
                          <p className="text-xs font-extrabold tabular-nums truncate">
                            {lastSyncTimeText || 'এখন'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* 4 White Status Service Cards */}
                    <div className="space-y-2.5">
                      <div className="rounded-2xl bg-white text-slate-900 p-3.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                            <Cloud className="w-5 h-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold truncate">Supabase Cloud</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              অনুমোদন ⇄ লাইভ নোটিশ ⇄ কিল সুইচ ⇄ ক্যাটালগ
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-slate-100 text-emerald-700 text-[10px] font-extrabold shrink-0">
                          ● LIVE
                        </span>
                      </div>

                      <div className="rounded-2xl bg-white text-slate-900 p-3.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-10 h-10 rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-700 flex items-center justify-center shrink-0">
                            <HardDrive className="w-5 h-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold truncate">SQLite Vault</p>
                            <p className="text-[11px] text-slate-500 truncate tabular-nums">
                              স্থানীয় ভল্ট ({toBnDigits(vaultCount)}টি আসন) ⇄ অফলাইন সার্চ
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-slate-100 text-teal-700 text-[10px] font-extrabold shrink-0">
                          ● READY
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setDashboardSubTab('nid_creator')}
                        className="w-full text-left rounded-2xl bg-white text-slate-900 p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
                            <QrCode className="w-5 h-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold truncate">NID ও QR ইঞ্জিন</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              অটো-কপি ⇄ ৪-লাইন নোটিফিকেশন ⇄ স্মার্ট QR
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-slate-100 text-sky-700 text-[10px] font-extrabold shrink-0">
                          ● ACTIVE
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setBottomTab('login_settings')}
                        className="w-full text-left rounded-2xl bg-white text-slate-900 p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-10 h-10 rounded-xl bg-violet-50 border border-violet-200 text-violet-700 flex items-center justify-center shrink-0">
                            <KeyRound className="w-5 h-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold truncate">লগ ইন সেটিং</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              ডেস্কটপ লগইন পাতার সব লেখা, প্রশ্ন-উত্তর ও অ্যানিমেশন কাস্টমাইজ করুন
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-slate-100 text-[#062E61] text-[10px] font-extrabold shrink-0">
                          ● CONFIG
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Quick Summary Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                      <p className="text-xs text-slate-500">মোট ডিভাইস</p>
                      <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                        {toBnDigits(profiles.length)}
                      </p>
                    </div>
                    <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                      <p className="text-xs text-slate-500">সক্রিয় অনুমোদিত</p>
                      <p className="text-xl font-extrabold text-emerald-600 tabular-nums mt-0.5">
                        {toBnDigits(counts.approved)}
                      </p>
                    </div>
                    <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                      <p className="text-xs text-slate-500">অপেক্ষমাণ</p>
                      <p className="text-xl font-extrabold text-amber-600 tabular-nums mt-0.5">
                        {toBnDigits(counts.pending)}
                      </p>
                    </div>
                    <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                      <p className="text-xs text-slate-500">ব্লকড</p>
                      <p className="text-xl font-extrabold text-rose-600 tabular-nums mt-0.5">
                        {toBnDigits(counts.blocked)}
                      </p>
                    </div>
                  </div>

                  {/* Global Kill Switch Card */}
                  <div className="bg-white rounded-2xl border border-rose-200 p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-rose-950 flex items-center gap-1.5">
                        <Power className="w-4 h-4 text-rose-600" />
                        গ্লোবাল কিল সুইচ
                      </p>
                      <p className="text-xs text-rose-700 mt-0.5">
                        নন-অ্যাডমিন সব ইউজারের জন্য সার্চ লক করুন
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        handleSaveSettings({ global_kill_switch: !settings.global_kill_switch })
                      }
                      className={`min-h-[38px] px-4 rounded-xl text-xs font-bold shrink-0 ${
                        settings.global_kill_switch
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {settings.global_kill_switch ? 'ACTIVE' : 'OFF'}
                    </button>
                  </div>

                  {/* Kill Switch Message */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
                    <label className="block text-xs font-bold text-slate-800">কিল সুইচ লকআউট মেসেজ</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={settings.kill_switch_message}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, kill_switch_message: e.target.value }))
                        }
                        className="flex-1 h-10 px-3 rounded-xl border border-slate-300 text-sm"
                      />
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          handleSaveSettings({ kill_switch_message: settings.kill_switch_message })
                        }
                        className="h-10 px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                      >
                        সেভ
                      </button>
                    </div>
                  </div>

                  {/* Push Notification / Announcement */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <BellRing className="w-4 h-4 text-blue-600" />
                        <span className="text-sm font-bold text-slate-900">পুশ নোটিফিকেশন / ঘোষণা</span>
                      </div>
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.announcement_active}
                          onChange={(e) =>
                            setSettings((s) => ({ ...s, announcement_active: e.target.checked }))
                          }
                          className="rounded border-slate-300 text-blue-600"
                        />
                        চালু রাখুন
                      </label>
                    </div>

                    <input
                      type="text"
                      value={settings.announcement_title}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, announcement_title: e.target.value }))
                      }
                      placeholder="ঘোষণার শিরোনাম..."
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
                    />
                    <textarea
                      rows={2}
                      value={settings.announcement_body}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, announcement_body: e.target.value }))
                      }
                      placeholder="বিস্তারিত বার্তা লিখুন..."
                      className="w-full p-3 rounded-xl border border-slate-300 text-sm"
                    />
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        handleSaveSettings({
                          announcement_active: settings.announcement_active,
                          announcement_title: settings.announcement_title,
                          announcement_body: settings.announcement_body,
                        })
                      }
                      className="h-10 px-5 rounded-xl bg-[#0088E8] hover:bg-[#0073C6] text-white text-xs font-bold"
                    >
                      {saving ? 'পাবলিশ হচ্ছে...' : 'নোটিফিকেশন পাবলিশ করুন'}
                    </button>

                    <div className="pt-3 border-t border-slate-100 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#A91016]">
                          লগইন পাতার উপরের লাল চলমান নোটিফিকেশন (ডান → বাম)
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={appConfig.login_settings.top_notice_enabled}
                            onChange={(e) =>
                              setAppConfig((prev) => ({
                                ...prev,
                                login_settings: {
                                  ...prev.login_settings,
                                  top_notice_enabled: e.target.checked,
                                },
                              }))
                            }
                            className="rounded accent-[#A91016]"
                          />
                          দেখান
                        </label>
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={appConfig.login_settings.top_notice_text}
                          onChange={(e) =>
                            setAppConfig((prev) => ({
                              ...prev,
                              login_settings: {
                                ...prev.login_settings,
                                top_notice_text: e.target.value,
                              },
                            }))
                          }
                          placeholder="উপরের লাল চলমান নোটিফিকেশনের লেখা..."
                          className="flex-1 h-10 px-3 rounded-xl border border-slate-300 text-sm"
                        />
                        <button
                          type="button"
                          disabled={savingAppConfig}
                          onClick={() =>
                            void handleSaveAppConfig(
                              appConfig,
                              'লগইন পাতার লাল চলমান নোটিফিকেশন সেভ হয়েছে',
                            )
                          }
                          className="h-10 px-4 rounded-xl bg-[#A91016] hover:bg-[#890c11] text-white text-xs font-bold shrink-0 disabled:opacity-60"
                        >
                          {savingAppConfig ? 'সেভ...' : 'সেভ করুন'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {dashboardSubTab === 'splash_android' && (
                <div className="space-y-4">
                  {/* অ্যাপ ওপেন স্প্ল্যাশ ইমেজ সিকোয়েন্স */}
                  <div className="bg-white rounded-[24px] border border-emerald-200/80 p-4 sm:p-5 space-y-4 shadow-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                          <Layers className="w-5 h-5" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                            অ্যাপ ওপেন স্প্ল্যাশ ইমেজ সিকোয়েন্স (Splash Screen)
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            {appConfig.splash_enabled ? 'চালু আছে' : 'বন্ধ আছে'} ·{' '}
                            {toBnDigits(appConfig.splash_images.length)}টি ছবি ·{' '}
                            {toBnDigits(appConfig.splash_speed_ms)} ms/ছবি · মোট ~
                            {toBnDigits(
                              ((appConfig.splash_images.length * appConfig.splash_speed_ms) / 1000).toFixed(
                                1,
                              ),
                            )}{' '}
                            সেকেন্ড
                          </p>
                        </div>
                      </div>

                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={appConfig.splash_enabled}
                          onChange={(e) =>
                            setAppConfig((prev) => ({ ...prev, splash_enabled: e.target.checked }))
                          }
                          className="rounded accent-emerald-700"
                        />
                        চালু (ON)
                      </label>
                    </div>

                    {/* Speed Slider + 4 Preset Buttons */}
                    <div className="rounded-2xl bg-[#F6FAF8] border border-emerald-100 p-3.5 space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs font-bold">
                        <span className="text-slate-800">
                          প্রতি ছবির পরিবর্তনের গতি (Duration per Image)
                        </span>
                        <span className="text-emerald-800 tabular-nums">
                          {toBnDigits(appConfig.splash_speed_ms)} ms
                        </span>
                      </div>

                      <input
                        type="range"
                        min={100}
                        max={2000}
                        step={20}
                        value={appConfig.splash_speed_ms}
                        onChange={(e) =>
                          setAppConfig((prev) => ({
                            ...prev,
                            splash_speed_ms: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-[#134E3A]"
                      />

                      <div className="grid grid-cols-2 gap-2">
                        {SPLASH_SPEED_PRESETS.map((preset) => {
                          const active = appConfig.splash_speed_ms === preset.ms;
                          return (
                            <button
                              key={preset.ms}
                              type="button"
                              onClick={() =>
                                setAppConfig((prev) => ({ ...prev, splash_speed_ms: preset.ms }))
                              }
                              className={`h-10 px-3 rounded-xl text-xs font-bold border transition-colors ${
                                active
                                  ? 'bg-[#134E3A] border-[#134E3A] text-white'
                                  : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Multi-Image Upload + Live Preview */}
                    <input
                      ref={splashFileRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleSplashMultiFileAdd}
                      className="hidden"
                    />
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={compressingSplash}
                        onClick={() => splashFileRef.current?.click()}
                        className="h-11 px-4 rounded-full bg-[#134E3A] hover:bg-[#0E3B2B] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-60"
                      >
                        {compressingSplash ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <ImagePlus className="w-4 h-4" />
                        )}
                        একাধিক ছবি যুক্ত করুন (Auto Light Compress)
                      </button>

                      <button
                        type="button"
                        disabled={appConfig.splash_images.length === 0}
                        onClick={() => setPreviewingSplash(true)}
                        className="h-11 px-4 rounded-full bg-white border border-sky-300 text-sky-900 hover:bg-sky-50 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Play className="w-3.5 h-3.5" />
                        লাইভ প্রিভিউ
                      </button>
                    </div>

                    {/* Add Direct Image URL */}
                    <div className="flex gap-2">
                      <div className="flex-1 h-10 rounded-full bg-slate-50 border border-slate-200 px-3.5 flex items-center gap-2">
                        <Link2 className="w-4 h-4 text-slate-400 shrink-0" />
                        <input
                          type="url"
                          value={splashUrlInput}
                          onChange={(e) => setSplashUrlInput(e.target.value)}
                          placeholder="অথবা ছবির সরাসরি URL দিন (https://...)"
                          className="flex-1 bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none min-w-0"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleAddSplashUrl}
                        className="h-10 px-4 rounded-full bg-slate-500 hover:bg-slate-700 text-white text-xs font-bold shrink-0"
                      >
                        যুক্ত করুন
                      </button>
                    </div>

                    {/* Ordered Splash Images List */}
                    <div className="space-y-2">
                      {appConfig.splash_images.length === 0 ? (
                        <div className="p-5 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-500">
                          এখনো কোনো স্প্ল্যাশ ছবি যুক্ত করা হয়নি। উপরের বাটন থেকে ছবি যুক্ত করুন।
                        </div>
                      ) : (
                        appConfig.splash_images.map((item, idx) => {
                          const imgSrc = safeSplashImageUrl(item.url);
                          return (
                            <div
                              key={item.id}
                              className="rounded-2xl border border-slate-200 bg-white p-2.5 flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-16 h-11 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0">
                                  {imgSrc && (
                                    <img
                                      src={imgSrc}
                                      alt={`ক্রম #${idx + 1}`}
                                      className="w-full h-full object-cover"
                                    />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs sm:text-sm font-extrabold text-slate-900 tabular-nums">
                                    ক্রম #{toBnDigits(idx + 1)}
                                  </p>
                                  <p className="text-[11px] text-slate-500 truncate tabular-nums">
                                    {item.sizeLabel || 'সংরক্ষিত ছবি'}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveSplashImage(idx, -1)}
                                  className="w-9 h-9 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-100 flex items-center justify-center disabled:opacity-35"
                                  aria-label="Move Up"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === appConfig.splash_images.length - 1}
                                  onClick={() => handleMoveSplashImage(idx, 1)}
                                  className="w-9 h-9 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-100 flex items-center justify-center disabled:opacity-35"
                                  aria-label="Move Down"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSplashImage(item.id)}
                                  className="w-9 h-9 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 flex items-center justify-center"
                                  aria-label="Delete Image"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        disabled={savingAppConfig}
                        onClick={() =>
                          void handleSaveAppConfig(
                            appConfig,
                            'স্প্ল্যাশ ইমেজ সিকোয়েন্স ও স্পিড সেভ হয়েছে',
                          )
                        }
                        className="h-11 px-5 rounded-full bg-[#134E3A] hover:bg-[#0E3B2B] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-60"
                      >
                        <Save className="w-4 h-4" />
                        {savingAppConfig ? 'সেভ হচ্ছে...' : 'স্প্ল্যাশ সেটিংস সেভ করুন'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {dashboardSubTab === 'nid_creator' && (
                <div className="space-y-4">
                  {/* NID পোর্টাল দিকনির্দেশনা / অ্যাক্টিভ বার্তা (Screenshot 1 Design) */}
                  <div className="bg-white rounded-[24px] border border-emerald-200/80 p-4 sm:p-5 space-y-3.5 shadow-xs">
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                      NID পোর্টাল দিকনির্দেশনা / অ্যাক্টিভ বার্তা (৪র্থ লাইন)
                    </h3>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setAppConfig((prev) => ({ ...prev, nid_active_message: '' }))
                        }
                        className="px-3.5 py-1.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-100"
                      >
                        বার্তা ডিলিট করুন
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setAppConfig((prev) => ({
                            ...prev,
                            nid_active_message: DEFAULT_NID_ACTIVE_MESSAGE,
                          }))
                        }
                        className="text-xs font-bold text-[#0A6274] hover:underline"
                      >
                        ডিফল্ট বার্তা
                      </button>
                    </div>

                    <textarea
                      rows={3}
                      value={appConfig.nid_active_message}
                      onChange={(e) =>
                        setAppConfig((prev) => ({ ...prev, nid_active_message: e.target.value }))
                      }
                      placeholder="এনআইডি পোর্টাল অ্যাক্টিভ বার্তা লিখুন..."
                      className="w-full p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-600"
                    />

                    {/* Live Preview Box */}
                    <div className="rounded-2xl bg-[#ECFDF5]/60 border border-emerald-200 p-3.5 space-y-1 text-xs">
                      <p className="text-[11px] font-semibold text-slate-500">
                        লাইভ প্রিভিউ (নোটিফিকেশন ও পপ-আপ):
                      </p>
                      <p className="text-sm font-extrabold text-slate-900">মোঃ আব্দুল করিম</p>
                      <p className="font-mono font-bold text-[#0A5C46] tabular-nums">
                        ID : 1234567890123 &nbsp; 15-08-1995
                      </p>
                      <p className="pt-2 mt-1 border-t border-emerald-200/70 text-slate-800 leading-relaxed">
                        {appConfig.nid_active_message || 'কোনো অ্যাক্টিভ বার্তা সেট করা হয়নি।'}
                      </p>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={savingAppConfig}
                        onClick={() =>
                          void handleSaveAppConfig(appConfig, 'অ্যাক্টিভ বার্তা সেভ হয়েছে')
                        }
                        className="h-11 px-5 rounded-full bg-[#134E3A] hover:bg-[#0E3B2B] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-60"
                      >
                        <Save className="w-4 h-4" />
                        {savingAppConfig ? 'সেভ হচ্ছে...' : 'অ্যাক্টিভ বার্তা সেভ করুন'}
                      </button>
                    </div>
                  </div>

                  {/* এপ্লিকেশন প্রস্তুতকারকের প্রোফাইল (Screenshot 2 Design) */}
                  <div className="bg-white rounded-[24px] border border-emerald-200/80 p-4 sm:p-5 space-y-4 shadow-xs">
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-700" />
                        এপ্লিকেশন প্রস্তুতকারকের প্রোফাইল
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        এখানে যা সেভ করবেন তা ব্যবহারকারীর প্রোফাইল, স্লিপ ও ডাটাবেজ রিপোর্টে দেখাবে।
                      </p>
                    </div>

                    <input
                      ref={creatorPhotoRef}
                      type="file"
                      accept="image/*"
                      onChange={handleCreatorPhotoChange}
                      className="hidden"
                    />
                    <div className="rounded-2xl bg-[#ECFDF5]/60 border border-emerald-200 p-3.5 flex flex-wrap items-center gap-3">
                      <div className="w-18 h-18 rounded-2xl bg-white border border-emerald-200 overflow-hidden flex items-center justify-center shrink-0">
                        {safeAvatarUrl(appConfig.creator_profile.photo_url) ? (
                          <img
                            src={safeAvatarUrl(appConfig.creator_profile.photo_url)}
                            alt={appConfig.creator_profile.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-7 h-7 text-emerald-700" />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => creatorPhotoRef.current?.click()}
                          className="h-9 px-4 rounded-full bg-[#134E3A] hover:bg-[#0E3B2B] text-white text-xs font-bold flex items-center gap-1.5"
                        >
                          <ImagePlus className="w-3.5 h-3.5" />
                          ছবি পরিবর্তন
                        </button>
                        {appConfig.creator_profile.photo_url && (
                          <button
                            type="button"
                            onClick={() =>
                              setAppConfig((prev) => ({
                                ...prev,
                                creator_profile: { ...prev.creator_profile, photo_url: '' },
                              }))
                            }
                            className="h-9 px-3.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            মুছুন
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          প্রস্তুতকারকের নাম
                        </label>
                        <input
                          type="text"
                          value={appConfig.creator_profile.name}
                          onChange={(e) =>
                            setAppConfig((prev) => ({
                              ...prev,
                              creator_profile: { ...prev.creator_profile, name: e.target.value },
                            }))
                          }
                          className="w-full h-11 px-4 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-semibold"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-emerald-700" />
                          ফোন নাম্বার
                        </label>
                        <input
                          type="text"
                          value={appConfig.creator_profile.phone}
                          onChange={(e) =>
                            setAppConfig((prev) => ({
                              ...prev,
                              creator_profile: { ...prev.creator_profile, phone: e.target.value },
                            }))
                          }
                          className="w-full h-11 px-4 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-mono font-semibold"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-emerald-700" />
                          ইমেইল এড্রেস
                        </label>
                        <input
                          type="email"
                          value={appConfig.creator_profile.email}
                          onChange={(e) =>
                            setAppConfig((prev) => ({
                              ...prev,
                              creator_profile: { ...prev.creator_profile, email: e.target.value },
                            }))
                          }
                          className="w-full h-11 px-4 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-mono font-semibold"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-emerald-700" />
                          গুরুত্বপূর্ণ টেক্সট / বার্তা
                        </label>
                        <input
                          type="text"
                          value={appConfig.creator_profile.message}
                          onChange={(e) =>
                            setAppConfig((prev) => ({
                              ...prev,
                              creator_profile: {
                                ...prev.creator_profile,
                                message: e.target.value,
                              },
                            }))
                          }
                          placeholder="গুরুত্বপূর্ণ টেক্সট লিখুন..."
                          className="w-full h-11 px-4 rounded-2xl bg-slate-50 border border-slate-200 text-sm"
                        />
                      </div>
                    </div>

                    <div className="rounded-2xl bg-[#ECFDF5]/60 border border-emerald-200 p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-extrabold text-slate-900">
                          স্মার্ট ভোটার স্লিপের একদম নিচে দেখান
                        </p>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          সুইচ ON করলে ভোটার স্লিপ কার্ড ও ছবির একদম নিচে প্রস্তুতকারকের তথ্য যুক্ত হবে
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={appConfig.creator_profile.show_on_voter_slip}
                        onClick={() =>
                          setAppConfig((prev) => ({
                            ...prev,
                            creator_profile: {
                              ...prev.creator_profile,
                              show_on_voter_slip: !prev.creator_profile.show_on_voter_slip,
                            },
                          }))
                        }
                        className={`relative w-12 h-7 rounded-full transition-colors flex items-center px-1 shrink-0 ${
                          appConfig.creator_profile.show_on_voter_slip
                            ? 'bg-emerald-600'
                            : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                            appConfig.creator_profile.show_on_voter_slip
                              ? 'translate-x-5'
                              : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={savingAppConfig}
                        onClick={() =>
                          void handleSaveAppConfig(appConfig, 'প্রস্তুতকারকের প্রোফাইল সেভ হয়েছে')
                        }
                        className="h-11 px-5 rounded-full bg-[#134E3A] hover:bg-[#0E3B2B] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-60"
                      >
                        <Save className="w-4 h-4" />
                        {savingAppConfig ? 'সেভ হচ্ছে...' : 'প্রোফাইল সেভ করুন'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {bottomTab === 'database' && (
            <div className="space-y-4">
              {/* Division -> District -> Bengali Seat SQL Files Explorer */}
              <div className="bg-white rounded-[24px] border border-slate-200 p-4 space-y-4 shadow-xs">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                      <FolderOpen className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                        ডাটাবেজ ফাইল ব্রাউজার
                      </h3>
                      <p className="text-xs text-slate-500 truncate tabular-nums">
                        বিভাগ ও জেলা অনুযায়ী {toBnDigits(constituencies.length)}টি আসনের SQL ফাইল
                      </p>
                    </div>
                  </div>

                  {(selectedDivisionId || selectedDistrictId) && (
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedDistrictId) {
                          setSelectedDistrictId(null);
                        } else {
                          setSelectedDivisionId(null);
                        }
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 shrink-0"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      পিছনে
                    </button>
                  )}
                </div>

                {/* Quick Search Inside Database Explorer */}
                <div className="h-10 rounded-full bg-slate-50 border border-slate-200 px-3.5 flex items-center gap-2">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={dbSearchQuery}
                    onChange={(e) => setDbSearchQuery(e.target.value)}
                    placeholder="আসন, জেলা বা বিভাগ খুঁজুন (যেমন: নারায়ণগঞ্জ)..."
                    className="flex-1 bg-transparent text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none min-w-0"
                  />
                  {dbSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setDbSearchQuery('')}
                      className="text-slate-400 hover:text-slate-700"
                      aria-label="Clear database search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Breadcrumb Navigation */}
                {!dbSearchQuery.trim() && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-500">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDivisionId(null);
                        setSelectedDistrictId(null);
                      }}
                      className={`px-2.5 py-1 rounded-lg transition-colors ${
                        !selectedDivisionId
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      সব বিভাগ
                    </button>
                    {selectedDivisionId && (
                      <>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                        <button
                          type="button"
                          onClick={() => setSelectedDistrictId(null)}
                          className={`px-2.5 py-1 rounded-lg transition-colors ${
                            !selectedDistrictId
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {getDivisionBnName(selectedDivisionId)}
                        </button>
                      </>
                    )}
                    {activeDistrictObj && (
                      <>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white">
                          {activeDistrictObj.bnName} জেলা
                        </span>
                      </>
                    )}
                  </div>
                )}

                {/* Search Results Mode OR Level 1 (Divisions) / Level 2 (Districts) / Level 3 (SQL File Cards) */}
                {dbSearchQuery.trim() ? (
                  dbSearchMatches.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                      এই নামে কোনো আসন বা ফাইল পাওয়া যায়নি।
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {dbSearchMatches.map((entry, localIdx) => {
                        const colorIndex = uniqueFileIndexMap.get(entry.path || entry.id) ?? localIdx;
                        const palette = getUniqueSqlCssPalette(colorIndex);
                        const isActive = activeDbId === entry.id;
                        const isGloballyStopped = globalDisabledDbs.includes(entry.id);
                        const cssVars = {
                          '--sql-base': palette.base,
                          '--sql-deep': palette.deep,
                          '--sql-fold': palette.fold,
                        } as CSSProperties;

                        return (
                          <button
                            key={entry.path}
                            type="button"
                            onClick={() => setSelectedDbForUsers(entry)}
                            className={`group rounded-2xl border p-3 flex flex-col items-center text-center gap-2.5 transition-transform active:scale-95 ${
                              isGloballyStopped
                                ? 'bg-rose-50/70 border-rose-300'
                                : isActive
                                  ? 'bg-emerald-50/70 border-emerald-500 ring-2 ring-emerald-500/25'
                                  : 'bg-slate-50/70 border-slate-200 hover:bg-white hover:border-slate-300'
                            }`}
                          >
                            {/* Pure CSS SQL File Document Icon (IMG_20261210_220952.jpg style) */}
                            <div
                              style={cssVars}
                              className="sql-doc-card w-[76px] h-[94px] flex flex-col items-center justify-center pt-2 px-2 shadow-sm select-none"
                            >
                              <span className="sql-doc-fold" aria-hidden="true" />
                              <svg
                                viewBox="0 0 40 34"
                                className="w-8 h-7 text-white drop-shadow-xs"
                                aria-hidden="true"
                              >
                                <ellipse cx="20" cy="6.5" rx="14" ry="4.5" fill="currentColor" />
                                <path
                                  d="M6 11.5v5c0 2.5 6.3 4.5 14 4.5s14-2 14-4.5v-5c-3 2-8.2 3-14 3s-11-1-14-3Z"
                                  fill="currentColor"
                                />
                                <path
                                  d="M6 20v5.5C6 28 12.3 30 20 30s14-2 14-4.5V20c-3 2-8.2 3-14 3s-11-1-14-3Z"
                                  fill="currentColor"
                                />
                              </svg>
                              <span className="mt-1 text-white font-black text-base tracking-wider leading-none">
                                SQL
                              </span>
                            </div>

                            <div className="w-full min-w-0 space-y-1">
                              <p className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                                {entry.bnLabel}
                              </p>
                              <p className="text-[10px] text-slate-500 truncate tabular-nums">
                                {entry.bnDistrict}
                                {entry.sizeBytes ? ` · ${formatBytes(entry.sizeBytes)}` : ''}
                              </p>
                              <span
                                style={{
                                  backgroundColor: isGloballyStopped
                                    ? '#E11D48'
                                    : isActive
                                      ? '#059669'
                                      : palette.badgeBg,
                                  color:
                                    isGloballyStopped || isActive ? '#ffffff' : palette.badgeText,
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold"
                              >
                                {isGloballyStopped
                                  ? 'বন্ধ'
                                  : isActive
                                    ? 'সক্রিয়'
                                    : 'ব্যবহারকারী দেখুন'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )
                ) : !selectedDivisionId ? (
                  /* Level 1: Divisions Grid */
                  <div className="grid grid-cols-2 gap-2.5">
                    {divisionCards.map((div) => {
                      const hasFiles = div.fileCount > 0;
                      return (
                        <button
                          key={div.id}
                          type="button"
                          onClick={() => {
                            setSelectedDivisionId(div.id);
                            setSelectedDistrictId(null);
                          }}
                          className={`rounded-2xl border p-3.5 text-left flex items-center justify-between gap-2 transition-colors ${
                            hasFiles
                              ? 'bg-emerald-50/60 border-emerald-300 hover:bg-emerald-50'
                              : 'bg-slate-50 border-slate-200 hover:bg-slate-100/80'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                              {div.bnName}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                              {hasFiles
                                ? `${toBnDigits(div.districtCount)} জেলা · ${toBnDigits(div.fileCount)}টি ফাইল`
                                : '০টি ফাইল'}
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                ) : !selectedDistrictId ? (
                  /* Level 2: Districts Grid inside Selected Division */
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {districtCards.map((dist) => {
                      const hasFiles = dist.files.length > 0;
                      return (
                        <button
                          key={dist.id}
                          type="button"
                          onClick={() => setSelectedDistrictId(dist.id)}
                          className={`rounded-2xl border p-3 text-left flex items-center justify-between gap-2 transition-colors ${
                            hasFiles
                              ? 'bg-emerald-50/70 border-emerald-300 hover:bg-emerald-50'
                              : 'bg-slate-50 border-slate-200 hover:bg-slate-100/80'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <MapPin
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  hasFiles ? 'text-emerald-700' : 'text-slate-400'
                                }`}
                              />
                              <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                                {dist.bnName}
                              </p>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                              {hasFiles ? `${toBnDigits(dist.files.length)}টি ফাইল` : '০টি ফাইল'}
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  /* Level 3: SQL Files inside Selected District (IMG_20261210_220952.jpg style with unique CSS colors) */
                  <>
                    {!activeDistrictObj || activeDistrictObj.files.length === 0 ? (
                      <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-1.5">
                        <Database className="w-7 h-7 text-slate-400 mx-auto" />
                        <p className="text-xs font-bold text-slate-800">
                          {activeDistrictObj?.bnName || ''} জেলায় কোনো ফাইল পাওয়া যায়নি
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Hugging Face রিপোজিটরিতে এই জেলার .db ফাইল আপলোড করলে এখানে স্বয়ংক্রিয়ভাবে প্রদর্শিত হবে।
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                        {activeDistrictObj.files.map((entry, localIdx) => {
                          const colorIndex =
                            uniqueFileIndexMap.get(entry.path || entry.id) ?? localIdx;
                          const palette = getUniqueSqlCssPalette(colorIndex);
                          const isActive = activeDbId === entry.id;
                          const isGloballyStopped = globalDisabledDbs.includes(entry.id);
                          const cssVars = {
                            '--sql-base': palette.base,
                            '--sql-deep': palette.deep,
                            '--sql-fold': palette.fold,
                          } as CSSProperties;

                          return (
                            <button
                              key={entry.path}
                              type="button"
                              onClick={() => setSelectedDbForUsers(entry)}
                              className={`group rounded-2xl border p-3 flex flex-col items-center text-center gap-2.5 transition-transform active:scale-95 ${
                                isGloballyStopped
                                  ? 'bg-rose-50/70 border-rose-300'
                                  : isActive
                                    ? 'bg-emerald-50/70 border-emerald-500 ring-2 ring-emerald-500/25'
                                    : 'bg-slate-50/70 border-slate-200 hover:bg-white hover:border-slate-300'
                              }`}
                            >
                              {/* Pure CSS SQL File Document Icon (IMG_20261210_220952.jpg style) */}
                              <div
                                style={cssVars}
                                className="sql-doc-card w-[78px] h-[96px] flex flex-col items-center justify-center pt-2 px-2 shadow-sm select-none"
                              >
                                <span className="sql-doc-fold" aria-hidden="true" />
                                <svg
                                  viewBox="0 0 40 34"
                                  className="w-8 h-7 text-white drop-shadow-xs"
                                  aria-hidden="true"
                                >
                                  <ellipse cx="20" cy="6.5" rx="14" ry="4.5" fill="currentColor" />
                                  <path
                                    d="M6 11.5v5c0 2.5 6.3 4.5 14 4.5s14-2 14-4.5v-5c-3 2-8.2 3-14 3s-11-1-14-3Z"
                                    fill="currentColor"
                                  />
                                  <path
                                    d="M6 20v5.5C6 28 12.3 30 20 30s14-2 14-4.5V20c-3 2-8.2 3-14 3s-11-1-14-3Z"
                                    fill="currentColor"
                                  />
                                </svg>
                                <span className="mt-1 text-white font-black text-base tracking-wider leading-none">
                                  SQL
                                </span>
                              </div>

                              <div className="w-full min-w-0 space-y-1">
                                <p className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                                  {entry.bnLabel}
                                </p>
                                {entry.sizeBytes ? (
                                  <p className="text-[10px] text-slate-500 truncate tabular-nums">
                                    {formatBytes(entry.sizeBytes)}
                                  </p>
                                ) : null}
                                <span
                                  style={{
                                    backgroundColor: isGloballyStopped
                                      ? '#E11D48'
                                      : isActive
                                        ? '#059669'
                                        : palette.badgeBg,
                                    color:
                                      isGloballyStopped || isActive ? '#ffffff' : palette.badgeText,
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold"
                                >
                                  {isGloballyStopped
                                    ? 'বন্ধ'
                                    : isActive
                                      ? 'সক্রিয়'
                                      : 'ব্যবহারকারী দেখুন'}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {bottomTab === 'login_settings' && (
            <AdminLoginSettingsTab
              loginSettings={appConfig.login_settings}
              saving={savingAppConfig}
              onChange={(nextLoginSettings) =>
                setAppConfig((prev) => ({ ...prev, login_settings: nextLoginSettings }))
              }
              onSave={(nextLoginSettings) => {
                const nextConfig = { ...appConfig, login_settings: nextLoginSettings };
                setAppConfig(nextConfig);
                void handleSaveAppConfig(nextConfig, 'লগ ইন সেটিংস সফলভাবে সেভ হয়েছে');
              }}
              onPreviewIntro={() => setPreviewingIntro(true)}
            />
          )}

          {bottomTab === 'logs' && (
            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
              {logs.length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-500">এখনো কোনো অডিট লগ রেকর্ড হয়নি।</p>
              ) : (
                logs.map((log, i) => (
                  <div key={log.id || i} className="px-4 py-3 flex items-center justify-between gap-4 text-xs">
                    <div className="min-w-0">
                      <span className="font-bold text-slate-900">{log.action}</span>
                      <span className="text-slate-400"> · </span>
                      <span className="font-mono text-slate-600">{log.uid}</span>
                      {log.details && <p className="text-slate-500 truncate mt-0.5">{log.details}</p>}
                    </div>
                    <span className="text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                      {log.created_at ? new Date(log.created_at).toLocaleString() : '—'}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Database Icon -> User Profiles & Stop Access Drawer */}
        {selectedDbForUsers && (() => {
          const dbEntry = selectedDbForUsers;
          const isGloballyDisabled = globalDisabledDbs.includes(dbEntry.id);
          const isGlobalBusy = busyDbUserKey === `global:${dbEntry.id}`;
          const isDbActive = activeDbId === dbEntry.id;

          return (
            <div className="fixed inset-0 z-50 bg-[#F6F8FB] flex flex-col overflow-hidden">
              <header className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedDbForUsers(null)}
                    aria-label="Back to Database Explorer"
                    className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                      {dbEntry.bnLabel} · ব্যবহারকারী ও নিয়ন্ত্রণ
                    </h3>
                    <p className="text-xs text-slate-500 truncate tabular-nums">
                      {dbEntry.bnDistrict} ({dbEntry.bnDivision})
                      {dbEntry.sizeBytes ? ` · ${formatBytes(dbEntry.sizeBytes)}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDbForUsers(null)}
                  className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </header>

              <div className="flex-1 overflow-y-auto p-4 space-y-4 max-w-3xl w-full mx-auto">
                {/* Global Lock/Stop Card for this DB */}
                <div
                  className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isGloballyDisabled
                      ? 'bg-rose-50 border-rose-200'
                      : 'bg-white border-slate-200 shadow-xs'
                  }`}
                >
                  <div className="space-y-0.5">
                    <p className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                      {isGloballyDisabled ? (
                        <Lock className="w-4 h-4 text-rose-600" />
                      ) : (
                        <Unlock className="w-4 h-4 text-emerald-600" />
                      )}
                      সকল ব্যবহারকারীর জন্য এই ডাটাবেজ অ্যাক্সেস
                    </p>
                    <p className="text-xs text-slate-600">
                      {isGloballyDisabled
                        ? 'বর্তমানে বন্ধ আছে — কোনো ব্যবহারকারী এই আসনের তথ্য দেখতে বা সার্চ করতে পারবে না।'
                        : 'বর্তমানে চালু আছে — অনুমোদিত ব্যবহারকারীরা তথ্য ব্যবহার করতে পারছে।'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isGlobalBusy}
                      onClick={() => void handleToggleGlobalDb(dbEntry)}
                      className={`min-h-[38px] px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                        isGloballyDisabled
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-rose-600 hover:bg-rose-700 text-white'
                      }`}
                    >
                      {isGlobalBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : isGloballyDisabled ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <Ban className="w-3.5 h-3.5" />
                      )}
                      {isGloballyDisabled ? 'সবাইকে চালু করুন' : 'সবাইকে বন্ধ করুন'}
                    </button>

                    <button
                      type="button"
                      disabled={switchingDb}
                      onClick={() => void onSelectConstituency(dbEntry.id)}
                      className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold border ${
                        isDbActive
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : 'bg-slate-900 border-slate-900 text-white'
                      }`}
                    >
                      {switchingDb
                        ? 'লোড হচ্ছে...'
                        : isDbActive
                          ? 'সক্রিয় রয়েছে'
                          : 'ডাটাবেজ প্রিভিউ করুন'}
                    </button>
                  </div>
                </div>

                {/* Registered Users Profile List for this Database */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-extrabold text-slate-900">
                      ব্যবহারকারী প্রোফাইল তালিকা ({toBnDigits(profiles.length)} জন)
                    </h4>
                    <span className="text-[11px] text-slate-500">
                      প্রতিটি ব্যবহারকারীর জন্য আলাদাভাবে ডাটাবেজ বন্ধ করতে পারবেন
                    </span>
                  </div>

                  {profiles.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                      এখনো কোনো ব্যবহারকারী প্রোফাইল পাওয়া যায়নি।
                    </div>
                  ) : (
                    profiles.map((u) => {
                      const avatar = safeAvatarUrl(u.avatar_url);
                      const isUserStopped = (u.disabled_dbs || []).includes(dbEntry.id);
                      const isBusy = busyDbUserKey === `${u.uid}:${dbEntry.id}`;
                      const isKillingOrDeleting = deletingUid === u.uid;

                      return (
                        <div
                          key={u.uid}
                          className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-12 h-12 rounded-full bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                              {avatar ? (
                                <img
                                  src={avatar}
                                  alt={u.full_name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <User className="w-6 h-6 text-slate-500" />
                              )}
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="text-sm font-bold text-slate-900 truncate">
                                  {u.full_name}
                                </p>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    u.status === 'APPROVED'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : u.status === 'BLOCKED'
                                        ? 'bg-rose-100 text-rose-800'
                                        : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {getStatusBn(u.status)}
                                </span>
                              </div>
                              <p className="text-xs font-mono text-slate-600 tabular-nums">
                                {u.phone || u.uid}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate">
                                এলাকা: {u.assigned_area || 'All'}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleToggleUserDb(u, dbEntry)}
                              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                                isUserStopped
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                  : 'bg-rose-600 hover:bg-rose-700 text-white'
                              }`}
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : isUserStopped ? (
                                <Unlock className="w-3.5 h-3.5" />
                              ) : (
                                <Ban className="w-3.5 h-3.5" />
                              )}
                              {isUserStopped ? 'পুনরায় চালু করুন' : 'বন্ধ করুন'}
                            </button>

                            {u.status !== 'BLOCKED' && (
                              <button
                                type="button"
                                onClick={() => void handleSetStatus(u.uid, 'BLOCKED', u.assigned_area)}
                                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold"
                              >
                                কিল
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isKillingOrDeleting}
                              onClick={() => void handleDeleteUser(u.uid)}
                              className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-100 text-slate-700 hover:text-rose-700 text-xs font-bold flex items-center gap-1"
                              title="অ্যাকাউন্ট ডিলিট করুন"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              ডিলিট
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* User Detail Action Drawer (Opened on "ওপেন" click) */}
        {selectedUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-4">
            <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-full bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                    {safeAvatarUrl(selectedUser.avatar_url) ? (
                      <img
                        src={safeAvatarUrl(selectedUser.avatar_url)}
                        alt={selectedUser.full_name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Shield className="w-5 h-5 text-[#0088E8]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-slate-900 truncate">{selectedUser.full_name}</h4>
                    <p className="text-xs font-mono text-slate-500 truncate">{selectedUser.uid}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedUser(null)}
                  className="w-9 h-9 rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-2 text-xs">
                <p>
                  <span className="text-slate-500">Phone:</span>{' '}
                  <span className="font-mono font-semibold text-slate-900">{selectedUser.phone || '—'}</span>
                </p>
                <p>
                  <span className="text-slate-500">Fingerprint:</span>{' '}
                  <span className="font-mono text-slate-700">{selectedUser.device_fingerprint}</span>
                </p>
                {selectedUser.request_note && (
                  <p>
                    <span className="text-slate-500">Note:</span>{' '}
                    <span className="text-slate-800">{selectedUser.request_note}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  নির্ধারিত এলাকা (Assigned Area)
                </label>
                <input
                  type="text"
                  value={editArea}
                  onChange={(e) => setEditArea(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleSetStatus(selectedUser.uid, 'APPROVED', editArea)}
                  className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  অনুমোদন দিন (সক্রিয়)
                </button>
                <button
                  type="button"
                  onClick={() => handleSetStatus(selectedUser.uid, 'BLOCKED', editArea)}
                  className="h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Ban className="w-4 h-4" />
                  ডিভাইস কিল করুন
                </button>
                <button
                  type="button"
                  disabled={deletingUid === selectedUser.uid}
                  onClick={() => void handleDeleteUser(selectedUser.uid)}
                  className="h-10 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {deletingUid === selectedUser.uid ? 'ডিলিট হচ্ছে...' : 'অ্যাকাউন্ট ডিলিট'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleSetStatus(
                      selectedUser.uid,
                      selectedUser.status,
                      editArea,
                      selectedUser.role === 'admin' ? 'user' : 'admin',
                    )
                  }
                  className="h-10 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold"
                >
                  {selectedUser.role === 'admin' ? 'Admin সরান' : 'Admin করুন'}
                </button>
              </div>
            </div>
          </div>
        )}

        {previewingSplash && (
          <SplashOverlay
            images={appConfig.splash_images}
            speedMs={appConfig.splash_speed_ms}
            onComplete={() => setPreviewingSplash(false)}
          />
        )}

        {previewingIntro && (
          <NidWindowIntroOverlay
            title={appConfig.login_settings.intro_title}
            subtitle={appConfig.login_settings.intro_subtitle}
            onComplete={() => setPreviewingIntro(false)}
          />
        )}
      </div>
    </div>
  );
}
