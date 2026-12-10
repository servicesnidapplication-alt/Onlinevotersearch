import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Copy,
  Database,
  Loader2,
  Lock,
  SearchX,
  UserCheck,
  X,
} from 'lucide-react';
import { AdminPanelModal } from './components/AdminPanelModal';
import { AdminPinModal } from './components/AdminPinModal';
import { DatabaseFinalReportCard } from './components/DatabaseFinalReportCard';
import { DatabaseHubModal } from './components/DatabaseHubModal';
import { Header } from './components/Header';
import { MandatoryAuthGate } from './components/MandatoryAuthGate';
import { NidWindowIntroOverlay } from './components/NidWindowIntroOverlay';
import { NoResultsNoticeModal } from './components/NoResultsNoticeModal';
import { SearchFilterPanel } from './components/SearchFilterPanel';
import { SplashOverlay } from './components/SplashOverlay';
import { ToastContainer } from './components/ToastContainer';
import { UserProfileModal } from './components/UserProfileModal';
import { VoterResultCard } from './components/VoterResultCard';
import { VoterSlipModal } from './components/VoterSlipModal';
import {
  LITE_MODE_STORAGE_KEY,
  type ConstituencyEntry,
} from './config/constants';
import {
  isDeviceKilledLocally,
  loadCachedAppConfig,
  loadCachedProfile,
  logAuditEvent,
  logoutCurrentUser,
  submitAccessRequest,
  syncDeviceAndSettings,
} from './services/accessService';
import { discoverHuggingFaceConstituencies } from './services/huggingfaceService';
import {
  cancelInFlightQueries,
  clearDatabaseReportCache,
  connectRemoteDatabase,
  getCurrentQueryEpoch,
  getEmptyDatabaseInfo,
  queryVotersPage,
  unloadActiveSqliteMemoryOnly,
} from './services/sqliteEngine';
import type {
  ActiveDatabaseInfo,
  AdminSettings,
  AppControlConfig,
  AreaVoterStat,
  SearchFilters,
  ToastMessage,
  UserProfile,
  VoterRecord,
} from './types/voter';
import {
  copyToClipboard,
  formatMandatoryNotificationText,
  toBnDigits,
  toEnDigits,
} from './utils/bengali';
import {
  areSearchFiltersEqual,
  buildAreaFilterValue,
  clearLastConnectedDb,
  clearLastSearchSnapshot,
  EMPTY_SEARCH_FILTERS,
  hasAnySearchFilterValue,
  loadLastConnectedDb,
  loadLastSearchSnapshot,
  saveLastConnectedDb,
  saveLastSearchSnapshot,
  type LastConnectedDbMeta,
  type LastSearchSnapshot,
} from './utils/lastSearchCache';
import {
  getEffectivePageSize,
  getSearchDebounceMs,
  shouldTriggerLiveSearch,
} from './utils/searchQueryBuilder';

const INITIAL_FILTERS: SearchFilters = EMPTY_SEARCH_FILTERS;

const DEFAULT_ADMIN_SETTINGS: AdminSettings = {
  id: 1,
  db_delivery_enabled: true,
  global_kill_switch: false,
  kill_switch_message: 'System maintenance is currently in progress. Please contact the administrator.',
  announcement_active: false,
  announcement_title: '',
  announcement_body: '',
};

export default function App() {
  const [liteMode, setLiteMode] = useState<boolean>(() => {
    try {
      // Super Speed Mode defaults to ON unless explicitly disabled ('0')
      return localStorage.getItem(LITE_MODE_STORAGE_KEY) !== '0';
    } catch {
      return true;
    }
  });

  const [initialSearchSnapshot] = useState<LastSearchSnapshot | null>(() =>
    loadLastSearchSnapshot(),
  );
  const [lastConnectedDb, setLastConnectedDb] = useState<LastConnectedDbMeta | null>(() =>
    loadLastConnectedDb(),
  );
  const pendingHydratedSnapshotRef = useRef<LastSearchSnapshot | null>(initialSearchSnapshot);

  const [activeDb, setActiveDb] = useState<ActiveDatabaseInfo>(() => getEmptyDatabaseInfo());
  const [constituencies, setConstituencies] = useState<ConstituencyEntry[]>([]);
  const [discoveringDbs, setDiscoveringDbs] = useState<boolean>(true);
  const [switchingDb, setSwitchingDb] = useState<boolean>(false);

  const [filters, setFilters] = useState<SearchFilters>(
    () => initialSearchSnapshot?.filters ?? INITIAL_FILTERS,
  );
  const [debouncedFilters, setDebouncedFilters] = useState<SearchFilters>(
    () => initialSearchSnapshot?.filters ?? INITIAL_FILTERS,
  );
  const [expanded, setExpanded] = useState<boolean>(false);

  const [results, setResults] = useState<VoterRecord[]>(
    () => initialSearchSnapshot?.results ?? [],
  );
  const [hasSearched, setHasSearched] = useState<boolean>(
    () => Boolean(initialSearchSnapshot?.hasSearched),
  );
  const [offset, setOffset] = useState<number>(() =>
    initialSearchSnapshot
      ? Math.max(initialSearchSnapshot.offset, initialSearchSnapshot.results.length)
      : 0,
  );
  const [hasMore, setHasMore] = useState<boolean>(
    () => Boolean(initialSearchSnapshot?.hasMore),
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [queryError, setQueryError] = useState<string | null>(null);
  const prevFiltersForDebounceRef = useRef<SearchFilters>(filters);

  const [profile, setProfile] = useState<UserProfile>(() => loadCachedProfile());
  const [adminSettings, setAdminSettings] = useState<AdminSettings>(DEFAULT_ADMIN_SETTINGS);
  const [appConfig, setAppConfig] = useState<AppControlConfig>(() => loadCachedAppConfig());
  const [showIntroAnim, setShowIntroAnim] = useState<boolean>(() => {
    try {
      if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1') {
        return false;
      }
    } catch {
      // ignore
    }
    return loadCachedAppConfig().login_settings.intro_anim_enabled;
  });
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    try {
      if (localStorage.getItem(LITE_MODE_STORAGE_KEY) !== '0') return false;
    } catch {
      return false;
    }
    const cached = loadCachedAppConfig();
    return Boolean(cached.splash_enabled && cached.splash_images.length > 0);
  });
  const splashShownRef = useRef<boolean>(showSplash);
  const [globalDisabledDbs, setGlobalDisabledDbs] = useState<string[]>([]);
  const [isDeviceKilled, setIsDeviceKilled] = useState<boolean>(() => isDeviceKilledLocally());
  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(false);
  const [syncing, setSyncing] = useState<boolean>(false);

  const [dbHubOpen, setDbHubOpen] = useState<boolean>(false);
  const [profileOpen, setProfileOpen] = useState<boolean>(false);
  const [adminPinOpen, setAdminPinOpen] = useState<boolean>(false);
  const [adminOpen, setAdminOpen] = useState<boolean>(false);
  const [notifOpen, setNotifOpen] = useState<boolean>(false);
  const [noResultsNoticeOpen, setNoResultsNoticeOpen] = useState<boolean>(false);
  const [activeNotifVoter, setActiveNotifVoter] = useState<VoterRecord | null>(null);
  const [slipVoter, setSlipVoter] = useState<VoterRecord | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [tapCount, setTapCount] = useState<number>(0);
  const tapTimerRef = useRef<number | null>(null);
  const manualSubmitRef = useRef<boolean>(false);
  const autoConnectedOnceRef = useRef<boolean>(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const resultsSectionRef = useRef<HTMLElement>(null);

  const notify = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'info') => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    [],
  );

  const liteModeRef = useRef<boolean>(liteMode);
  useEffect(() => {
    liteModeRef.current = liteMode;
    document.documentElement.classList.toggle('lite-mode', liteMode);
    try {
      localStorage.setItem(LITE_MODE_STORAGE_KEY, liteMode ? '1' : '0');
    } catch {
      // ignore storage error
    }
  }, [liteMode]);

  const refreshSupabaseState = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await syncDeviceAndSettings();
      setProfile(res.profile);
      setAdminSettings(res.settings);
      setAppConfig(res.appConfig);
      if (
        !liteModeRef.current &&
        !splashShownRef.current &&
        res.appConfig.splash_enabled &&
        res.appConfig.splash_images.length > 0
      ) {
        splashShownRef.current = true;
        setShowSplash(true);
      }
      setGlobalDisabledDbs(res.globalDisabledDbs);
      setIsDeviceKilled(res.isDeviceKilled);
      return res;
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    const bootstrap = async () => {
      const syncRes = await refreshSupabaseState();
      setDiscoveringDbs(true);
      const hf = await discoverHuggingFaceConstituencies(controller.signal);
      setConstituencies(hf.entries);
      setDiscoveringDbs(false);

      if (!hf.fromLiveApi && hf.error) {
        notify(`Hugging Face ফাইল তালিকা লোড ব্যর্থ: ${hf.error}`, 'warning');
        return;
      }

      const disabledForUser =
        syncRes.profile.role === 'admin'
          ? new Set<string>()
          : new Set([...syncRes.globalDisabledDbs, ...(syncRes.profile.disabled_dbs || [])]);

      const canStream =
        syncRes.settings.db_delivery_enabled &&
        !syncRes.isDeviceKilled &&
        syncRes.profile.status === 'APPROVED' &&
        !syncRes.profile.logged_out;

      if (canStream && hf.entries.length > 0) {
        const savedDbId = pendingHydratedSnapshotRef.current?.dbId || lastConnectedDb?.id;
        const preferred =
          (savedDbId
            ? hf.entries.find((e) => e.id === savedDbId && !disabledForUser.has(e.id))
            : null) ??
          hf.entries.find(
            (e) => e.id.toLowerCase() === 'narayanganj-5' && !disabledForUser.has(e.id),
          ) ??
          (hf.entries.length === 1 && !disabledForUser.has(hf.entries[0].id)
            ? hf.entries[0]
            : null);

        if (preferred) {
          autoConnectedOnceRef.current = true;
          setSwitchingDb(true);
          try {
            const info = await connectRemoteDatabase(
              preferred.url,
              preferred.bnLabel || preferred.filename,
              preferred.id,
              preferred.sizeBytes,
            );
            setActiveDb(info);
            const meta = { id: info.id, label: info.label };
            saveLastConnectedDb(meta);
            setLastConnectedDb(meta);
          } catch (err) {
            notify(
              err instanceof Error
                ? `ডাটাবেজ সংযোগ ব্যর্থ: ${err.message}`
                : 'রিমোট ডাটাবেজ সংযোগ ব্যর্থ হয়েছে',
              'error',
            );
          } finally {
            setSwitchingDb(false);
          }
        }
      }
    };

    void bootstrap();
    return () => controller.abort();
  }, [refreshSupabaseState, notify]);

  const effectivePageSize = getEffectivePageSize(liteMode);
  const effectiveDebounceMs = getSearchDebounceMs(liteMode);

  // Coalesced Live Search-As-You-Type (uses Super Speed Mode debounce & 2-char threshold when enabled)
  useEffect(() => {
    if (areSearchFiltersEqual(prevFiltersForDebounceRef.current, filters)) {
      return;
    }
    prevFiltersForDebounceRef.current = filters;
    pendingHydratedSnapshotRef.current = null;

    const { shouldTrigger, hasAnyValue } = shouldTriggerLiveSearch(filters, liteMode);

    const timer = window.setTimeout(() => {
      setDebouncedFilters(filters);
      if (shouldTrigger) {
        setHasSearched(true);
      } else if (!hasAnyValue) {
        setHasSearched(false);
        setNoResultsNoticeOpen(false);
        setResults([]);
        setOffset(0);
        setHasMore(false);
        clearLastSearchSnapshot();
      }
    }, effectiveDebounceMs);
    return () => window.clearTimeout(timer);
  }, [filters, liteMode, effectiveDebounceMs]);

  const isAdminBypass = adminUnlocked || profile.role === 'admin';
  const effectiveDisabledDbs = isAdminBypass
    ? []
    : Array.from(new Set([...globalDisabledDbs, ...(profile.disabled_dbs || [])]));

  const isKillSwitched = adminSettings.global_kill_switch && !isAdminBypass;
  const isBlocked = (isDeviceKilled || profile.status === 'BLOCKED') && !isAdminBypass;
  const isGateLocked =
    !adminUnlocked && (isDeviceKilled || profile.logged_out || profile.status !== 'APPROVED');
  const isSplitScrollLayout = !isKillSwitched && !isBlocked && !expanded;

  // Immediately unload active database if admin disables it for this user or globally
  useEffect(() => {
    if (
      !isAdminBypass &&
      activeDb.sourceType !== 'none' &&
      activeDb.id &&
      effectiveDisabledDbs.includes(activeDb.id)
    ) {
      clearDatabaseReportCache(activeDb.id);
      void unloadActiveSqliteMemoryOnly().then(() => {
        setActiveDb(getEmptyDatabaseInfo());
        setResults([]);
        setHasSearched(false);
        notify('অ্যাডমিন কর্তৃক এই ডাটাবেজ ব্যবহার বন্ধ করা হয়েছে।', 'warning');
      });
    }
  }, [activeDb.id, activeDb.sourceType, effectiveDisabledDbs, isAdminBypass, notify]);

  // Auto-connect default database once after user logs in with PIN or gets approved
  useEffect(() => {
    if (
      isGateLocked ||
      autoConnectedOnceRef.current ||
      activeDb.sourceType !== 'none' ||
      switchingDb ||
      constituencies.length === 0 ||
      (!adminSettings.db_delivery_enabled && !isAdminBypass)
    ) {
      return;
    }

    const disabledSet = new Set(effectiveDisabledDbs);
    const savedDbId = pendingHydratedSnapshotRef.current?.dbId || lastConnectedDb?.id;
    const preferred =
      (savedDbId ? constituencies.find((e) => e.id === savedDbId && !disabledSet.has(e.id)) : null) ??
      constituencies.find((e) => e.id.toLowerCase() === 'narayanganj-5' && !disabledSet.has(e.id)) ??
      constituencies.find((e) => !disabledSet.has(e.id)) ??
      null;
    if (!preferred) return;

    autoConnectedOnceRef.current = true;
    setSwitchingDb(true);
    connectRemoteDatabase(
      preferred.url,
      preferred.bnLabel || preferred.filename,
      preferred.id,
      preferred.sizeBytes,
    )
      .then((info) => {
        setActiveDb(info);
        const meta = { id: info.id, label: info.label };
        saveLastConnectedDb(meta);
        setLastConnectedDb(meta);
      })
      .catch(() => {
        // user can manually select from DB Hub
      })
      .finally(() => {
        setSwitchingDb(false);
      });
  }, [
    isGateLocked,
    activeDb.sourceType,
    switchingDb,
    constituencies,
    adminSettings.db_delivery_enabled,
    isAdminBypass,
    effectiveDisabledDbs,
  ]);

  // Fetch initial page (LIMIT 15 OFFSET 0) when searched against an active real DB
  useEffect(() => {
    if (!hasSearched || isKillSwitched || isBlocked) {
      if (!hasSearched) {
        setResults([]);
        setHasMore(false);
      }
      return;
    }

    if (activeDb.sourceType === 'none') {
      if (!pendingHydratedSnapshotRef.current) {
        setResults([]);
        setHasMore(false);
      }
      return;
    }

    const hydrated = pendingHydratedSnapshotRef.current;
    if (
      hydrated &&
      (!hydrated.dbId || hydrated.dbId === activeDb.id) &&
      areSearchFiltersEqual(hydrated.filters, debouncedFilters) &&
      hydrated.results.length > 0 &&
      !manualSubmitRef.current
    ) {
      pendingHydratedSnapshotRef.current = null;
      saveLastSearchSnapshot({
        dbId: activeDb.id,
        dbLabel: activeDb.label,
        filters: debouncedFilters,
        hasSearched: true,
        results: hydrated.results,
        offset: Math.max(hydrated.offset, hydrated.results.length),
        hasMore: hydrated.hasMore,
      });
      return;
    }
    pendingHydratedSnapshotRef.current = null;

    let active = true;
    const epoch = cancelInFlightQueries();
    setLoading(true);
    setQueryError(null);
    setOffset(0);

    queryVotersPage(debouncedFilters, effectivePageSize, 0, epoch)
      .then((res) => {
        if (!active || res.canceled) return;
        setResults(res.rows);
        setOffset(res.rows.length);
        setHasMore(res.hasMore);
        if (res.rows.length > 0 || hasAnySearchFilterValue(debouncedFilters)) {
          saveLastSearchSnapshot({
            dbId: activeDb.id,
            dbLabel: activeDb.label,
            filters: debouncedFilters,
            hasSearched: true,
            results: res.rows,
            offset: res.rows.length,
            hasMore: res.hasMore,
          });
        }
        if (manualSubmitRef.current) {
          manualSubmitRef.current = false;
          setNoResultsNoticeOpen(res.rows.length === 0);
        } else if (res.rows.length > 0) {
          setNoResultsNoticeOpen(false);
        }
      })
      .catch((err) => {
        if (!active) return;
        manualSubmitRef.current = false;
        setQueryError(err instanceof Error ? err.message : 'Query failed.');
        setResults([]);
        setHasMore(false);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeDb, debouncedFilters, hasSearched, isKillSwitched, isBlocked, effectivePageSize]);

  const loadMore = useCallback(async () => {
    if (
      loading ||
      loadingMore ||
      !hasMore ||
      isKillSwitched ||
      isBlocked ||
      activeDb.sourceType === 'none'
    ) {
      return;
    }
    const epoch = getCurrentQueryEpoch();
    setLoadingMore(true);
    try {
      const res = await queryVotersPage(debouncedFilters, effectivePageSize, offset, epoch);
      if (res.canceled) return;
      const nextResults = [...results, ...res.rows];
      const nextOffset = offset + res.rows.length;
      setResults(nextResults);
      setOffset(nextOffset);
      setHasMore(res.hasMore);
      saveLastSearchSnapshot({
        dbId: activeDb.id,
        dbLabel: activeDb.label,
        filters: debouncedFilters,
        hasSearched: true,
        results: nextResults,
        offset: nextOffset,
        hasMore: res.hasMore,
      });
    } catch (err) {
      setQueryError(err instanceof Error ? err.message : 'Failed to load more records.');
    } finally {
      setLoadingMore(false);
    }
  }, [
    loading,
    loadingMore,
    hasMore,
    isKillSwitched,
    isBlocked,
    activeDb.sourceType,
    activeDb.id,
    activeDb.label,
    debouncedFilters,
    offset,
    results,
    effectivePageSize,
  ]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      {
        root: isSplitScrollLayout ? resultsSectionRef.current : null,
        rootMargin: '220px',
      },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loadMore, isSplitScrollLayout, results.length]);

  const handleSecretAdminTap = useCallback(() => {
    if (tapTimerRef.current) {
      window.clearTimeout(tapTimerRef.current);
    }
    setTapCount((prev) => {
      const next = prev + 1;
      if (next >= 5) {
        setAdminPinOpen(true);
        return 0;
      }
      tapTimerRef.current = window.setTimeout(() => setTapCount(0), 2200);
      return next;
    });
  }, []);

  const handleToggleLiteMode = useCallback(() => {
    setLiteMode((prev) => {
      const next = !prev;
      notify(
        next
          ? 'সুপার স্পিড মুড চালু হয়েছে (জিরো ল্যাগ ও দ্রুত সার্চ)'
          : 'স্ট্যান্ডার্ড ভিজ্যুয়াল মুড চালু হয়েছে',
        'info',
      );
      return next;
    });
  }, [notify]);

  const handleToggleExpand = useCallback(() => {
    setExpanded((e) => !e);
  }, []);

  const handleOpenDatabaseHub = useCallback(() => {
    setDbHubOpen(true);
  }, []);

  const handleOpenProfile = useCallback(() => {
    setProfileOpen(true);
  }, []);

  const handleOpenNotifications = useCallback(() => {
    setNotifOpen(true);
  }, []);

  const handleDatabaseConnected = useCallback(
    (info: ActiveDatabaseInfo) => {
      pendingHydratedSnapshotRef.current = null;
      prevFiltersForDebounceRef.current = INITIAL_FILTERS;
      clearLastSearchSnapshot();
      setActiveDb(info);
      if (info.sourceType !== 'none' && info.id) {
        const meta = { id: info.id, label: info.label };
        saveLastConnectedDb(meta);
        setLastConnectedDb(meta);
      } else {
        clearLastConnectedDb();
        setLastConnectedDb(null);
      }
      setFilters(INITIAL_FILTERS);
      setDebouncedFilters(INITIAL_FILTERS);
      setHasSearched(false);
      setResults([]);
      setOffset(0);
      setHasMore(false);
      if (info.sourceType !== 'none') {
        void logAuditEvent(profile.uid, 'DB_CONNECTED', `${info.sourceType}: ${info.label}`);
      }
    },
    [profile.uid],
  );

  const handleSelectConstituency = async (entryId: string) => {
    if (!entryId) {
      setSwitchingDb(true);
      await unloadActiveSqliteMemoryOnly();
      handleDatabaseConnected(getEmptyDatabaseInfo());
      setSwitchingDb(false);
      return;
    }

    const entry = constituencies.find((c) => c.id === entryId);
    if (!entry) return;

    if (!isAdminBypass && effectiveDisabledDbs.includes(entry.id)) {
      notify('অ্যাডমিন কর্তৃক এই ডাটাবেজ ব্যবহার বন্ধ করা হয়েছে।', 'warning');
      return;
    }

    if (!adminSettings.db_delivery_enabled && !isAdminBypass) {
      notify('অ্যাডমিন সাময়িকভাবে রিমোট ডাটাবেজ ডেলিভারি বন্ধ রেখেছেন।', 'warning');
      return;
    }

    setSwitchingDb(true);
    try {
      const info = await connectRemoteDatabase(
        entry.url,
        entry.bnLabel || entry.filename,
        entry.id,
        entry.sizeBytes,
      );
      handleDatabaseConnected(info);
      notify(`${entry.bnLabel || entry.filename} যুক্ত হয়েছে (HTTP 206)`, 'success');
    } catch (err) {
      notify(
        err instanceof Error
          ? `${err.message} — DB Hub থেকে লোকাল .db ফাইল লোড করতে পারেন।`
          : 'রিমোট .db ফাইল লোড ব্যর্থ হয়েছে।',
        'error',
      );
    } finally {
      setSwitchingDb(false);
    }
  };

  const handleSearchSubmit = () => {
    if (activeDb.sourceType === 'none') {
      notify('অনুসন্ধানের আগে একটি ডাটাবেজ নির্বাচন করুন', 'warning');
      setDbHubOpen(true);
      return;
    }
    if (
      hasSearched &&
      !loading &&
      results.length === 0 &&
      JSON.stringify(debouncedFilters) === JSON.stringify(filters)
    ) {
      setNoResultsNoticeOpen(true);
      return;
    }
    pendingHydratedSnapshotRef.current = null;
    prevFiltersForDebounceRef.current = filters;
    manualSubmitRef.current = true;
    setNoResultsNoticeOpen(false);
    setHasSearched(true);
    setDebouncedFilters({ ...filters });
    window.setTimeout(() => {
      if (!expanded) {
        resultsSectionRef.current?.scrollTo({
          top: 0,
          behavior: liteMode ? 'auto' : 'smooth',
        });
      } else {
        resultsSectionRef.current?.scrollIntoView({
          behavior: liteMode ? 'auto' : 'smooth',
          block: 'start',
        });
      }
    }, 60);
  };

  const handleSelectAreaFromReport = useCallback(
    (area: AreaVoterStat) => {
      if (activeDb.sourceType === 'none' && !switchingDb && !discoveringDbs) {
        notify('এলাকার ভোটার দেখতে আগে একটি ডাটাবেজ নির্বাচন করুন', 'warning');
        setDbHubOpen(true);
        return;
      }
      const areaFilterVal = buildAreaFilterValue(
        area.id,
        area.name,
        activeDb.areaOptions.length > 0,
      );
      const nextFilters: SearchFilters = {
        ...INITIAL_FILTERS,
        selectedArea: areaFilterVal,
      };
      pendingHydratedSnapshotRef.current = null;
      prevFiltersForDebounceRef.current = nextFilters;
      manualSubmitRef.current = true;
      setNoResultsNoticeOpen(false);
      setFilters(nextFilters);
      setDebouncedFilters(nextFilters);
      setHasSearched(true);
      window.setTimeout(() => {
        resultsSectionRef.current?.scrollTo({
          top: 0,
          behavior: liteMode ? 'auto' : 'smooth',
        });
      }, 60);
    },
    [activeDb.sourceType, activeDb.areaOptions.length, switchingDb, discoveringDbs, liteMode, notify],
  );

  const handleResetFilters = () => {
    manualSubmitRef.current = false;
    pendingHydratedSnapshotRef.current = null;
    prevFiltersForDebounceRef.current = INITIAL_FILTERS;
    clearLastSearchSnapshot();
    setNoResultsNoticeOpen(false);
    setFilters(INITIAL_FILTERS);
    setDebouncedFilters(INITIAL_FILTERS);
    setHasSearched(false);
    setResults([]);
    setOffset(0);
    setHasMore(false);
  };

  const onlineAdminInstruction =
    (appConfig.nid_active_message || '').trim() ||
    [adminSettings.announcement_title, adminSettings.announcement_body]
      .map((s) => (s || '').trim())
      .filter(Boolean)
      .join(' — ') ||
    (adminSettings.announcement_active ? adminSettings.kill_switch_message : '');

  const fireMandatoryBrowserNotification = useCallback(
    async (title: string, body: string, tag: string) => {
      if (typeof window === 'undefined' || !('Notification' in window)) return;
      try {
        let perm = Notification.permission;
        if (perm === 'default') {
          perm = await Notification.requestPermission();
        }
        if (perm === 'granted') {
          new Notification(title, {
            body,
            tag,
            requireInteraction: true,
          });
        }
      } catch {
        // Ignore restricted iframe Notification API errors; mandatory in-app alert stays active
      }
    },
    [],
  );

  const handleNidPortalClick = useCallback(
    (voter: VoterRecord) => {
      setActiveNotifVoter(voter);
      const formatted = formatMandatoryNotificationText(voter, onlineAdminInstruction);
      void fireMandatoryBrowserNotification(
        formatted.line1,
        `${formatted.line2}\n${formatted.instruction}`,
        'nid-mandatory-voter-alert',
      );
    },
    [onlineAdminInstruction, fireMandatoryBrowserNotification],
  );

  useEffect(() => {
    if (
      adminSettings.announcement_active &&
      (adminSettings.announcement_title || adminSettings.announcement_body) &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(adminSettings.announcement_title || 'জরুরি অ্যাডমিন নোটিশ', {
          body: adminSettings.announcement_body || adminSettings.kill_switch_message,
          tag: 'admin-mandatory-announcement',
          requireInteraction: true,
        });
      } catch {
        // ignore iframe notification block
      }
    }
  }, [
    adminSettings.announcement_active,
    adminSettings.announcement_title,
    adminSettings.announcement_body,
    adminSettings.kill_switch_message,
  ]);

  const handleSubmitAccessRequest = async (payload: {
    full_name: string;
    phone: string;
    requested_area: string;
    note: string;
  }) => {
    const res = await submitAccessRequest(payload);
    setProfile(res.profile);
    if (res.syncedToCloud) {
      notify('তথ্য সফলভাবে আপডেট হয়েছে', 'success');
    } else {
      notify('তথ্য আপডেটে সমস্যা হয়েছে — পুনরায় চেষ্টা করুন।', 'warning');
    }
  };

  const handleLogoutUser = async () => {
    autoConnectedOnceRef.current = false;
    pendingHydratedSnapshotRef.current = null;
    prevFiltersForDebounceRef.current = INITIAL_FILTERS;
    clearLastSearchSnapshot();
    clearLastConnectedDb();
    setLastConnectedDb(null);
    if (activeDb.id) clearDatabaseReportCache(activeDb.id);
    await unloadActiveSqliteMemoryOnly();
    setActiveDb(getEmptyDatabaseInfo());
    setFilters(INITIAL_FILTERS);
    setDebouncedFilters(INITIAL_FILTERS);
    setHasSearched(false);
    setResults([]);
    setOffset(0);
    setHasMore(false);
    setAdminUnlocked(false);
    const updated = await logoutCurrentUser(profile);
    setProfile(updated);
    notify('সফলভাবে লগআউট সম্পন্ন হয়েছে', 'info');
  };

  const handleSyncButton = useCallback(async () => {
    await refreshSupabaseState();
    setDiscoveringDbs(true);
    const hf = await discoverHuggingFaceConstituencies();
    setConstituencies(hf.entries);
    setDiscoveringDbs(false);
    if (hasSearched && activeDb.sourceType !== 'none') {
      setDebouncedFilters({ ...filters });
    }
    notify('সিঙ্ক সম্পন্ন হয়েছে', 'success');
  }, [refreshSupabaseState, hasSearched, activeDb.sourceType, filters, notify]);

  return (
    <div className="desktop-portal-shell min-h-screen bg-[#F5F8F7] text-slate-900 flex flex-col">
      {showIntroAnim && (
        <NidWindowIntroOverlay
          title={appConfig.login_settings.intro_title}
          subtitle={appConfig.login_settings.intro_subtitle}
          onComplete={() => setShowIntroAnim(false)}
        />
      )}

      {!showIntroAnim && showSplash && appConfig.splash_enabled && appConfig.splash_images.length > 0 && (
        <SplashOverlay
          images={appConfig.splash_images}
          speedMs={appConfig.splash_speed_ms}
          onComplete={() => setShowSplash(false)}
        />
      )}

      {isGateLocked ? (
        <MandatoryAuthGate
          profile={profile}
          isDeviceKilled={isDeviceKilled}
          constituencies={constituencies}
          appConfig={appConfig}
          tapProgress={tapCount}
          onAdminSecretTap={handleSecretAdminTap}
          onOpenAdminPinModal={() => setAdminPinOpen(true)}
          onProfileUpdated={(next) => {
            setProfile(next);
            setIsDeviceKilled(next.status === 'BLOCKED');
          }}
          onRefreshStatus={async () => {
            await refreshSupabaseState();
          }}
          onNotify={notify}
        />
      ) : (
        <div
          className={
            isSplitScrollLayout
              ? 'h-screen overflow-hidden flex flex-col'
              : 'flex-1 flex flex-col pb-10'
          }
        >
      <Header
        profile={profile}
        syncing={syncing}
        hasAnnouncement={Boolean(adminSettings.announcement_active || activeNotifVoter)}
        superSpeedMode={liteMode}
        onToggleSuperSpeedMode={handleToggleLiteMode}
        onSyncNow={handleSyncButton}
        onOpenDatabaseHub={handleOpenDatabaseHub}
        onOpenProfile={handleOpenProfile}
        onOpenNotifications={handleOpenNotifications}
      />

      <main
        className={
          isSplitScrollLayout
            ? 'flex-1 min-h-0 flex flex-col max-w-[1320px] w-full mx-auto px-8 -mt-9 pb-3 gap-4'
            : 'flex-1 max-w-[1320px] w-full mx-auto px-8 -mt-9 space-y-5'
        }
      >

        {/* Mandatory Non-Silenced Notification Banner (Voter + Supabase Admin Instruction) */}
        {(activeNotifVoter ||
          (adminSettings.announcement_active &&
            (adminSettings.announcement_title || adminSettings.announcement_body))) && (
          <div className="max-w-3xl w-full mx-auto shrink-0 rounded-2xl bg-white border-2 border-emerald-600/35 shadow-[0_8px_24px_rgba(15,23,42,0.08)] px-4 py-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">
                <BellRing className="w-3 h-3" />
                বাধ্যতামূলক নোটিফিকেশন
              </span>
              {activeNotifVoter && (
                <button
                  type="button"
                  onClick={async () => {
                    const enId = toEnDigits(activeNotifVoter.v_no);
                    if (await copyToClipboard(enId)) {
                      notify(`ID কপি হয়েছে: ${enId}`, 'success');
                    }
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 hover:underline"
                >
                  <Copy className="w-3 h-3" />
                  ID কপি
                </button>
              )}
            </div>

            {activeNotifVoter && (() => {
              const formatted = formatMandatoryNotificationText(
                activeNotifVoter,
                onlineAdminInstruction,
              );
              return (
                <div className="space-y-0.5 text-slate-900">
                  <p className="text-sm font-extrabold leading-snug">{formatted.line1}</p>
                  <p className="text-xs sm:text-sm font-mono font-bold text-rose-600 tabular-nums whitespace-nowrap overflow-x-auto">
                    {formatted.line2}
                  </p>
                  <p className="text-xs text-slate-700 pt-1 border-t border-slate-100 leading-relaxed">
                    {formatted.instruction}
                  </p>
                </div>
              );
            })()}

            {!activeNotifVoter && adminSettings.announcement_active && (
              <div className="space-y-0.5 text-slate-900">
                {adminSettings.announcement_title && (
                  <p className="text-sm font-bold">{adminSettings.announcement_title}</p>
                )}
                {adminSettings.announcement_body && (
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {adminSettings.announcement_body}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
        {isKillSwitched || isBlocked ? (
          <div className="max-w-xl mx-auto mt-6 p-8 rounded-3xl border border-rose-200 bg-white shadow-lg text-center space-y-3">
            <Lock className="w-10 h-10 text-rose-600 mx-auto" />
            <h1 className="text-lg font-bold text-rose-950">
              {isBlocked ? 'ডিভাইস অ্যাক্সেস সীমিত করা হয়েছে' : 'সিস্টেম সাময়িকভাবে বন্ধ রয়েছে'}
            </h1>
            <p className="text-sm text-rose-800 leading-relaxed">
              {isBlocked
                ? 'এই ডিভাইস UID-টি অ্যাডমিন দ্বারা ব্লক করা হয়েছে।'
                : adminSettings.kill_switch_message}
            </p>
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
            >
              ডিভাইস UID দেখুন
            </button>
          </div>
        ) : (
          <div
            className={
              isSplitScrollLayout
                ? 'flex-1 min-h-0 grid grid-cols-12 gap-6 items-stretch'
                : 'grid grid-cols-12 gap-6 items-start'
            }
          >
            {/* Search Card + Database Final Report Card (Always Pinned Left Column) */}
            <div
              data-testid="search-left-pane"
              className={
                expanded
                  ? 'col-span-6 col-start-4 space-y-4'
                  : 'col-span-5 h-full min-h-0 overflow-y-auto overscroll-contain split-pane-scroll px-1 pt-0.5 pb-4 space-y-4'
              }
            >
              <SearchFilterPanel
                filters={filters}
                activeDb={activeDb}
                fallbackDbId={lastConnectedDb?.id || initialSearchSnapshot?.dbId || ''}
                constituencies={constituencies}
                discoveringDbs={discoveringDbs}
                liteMode={liteMode}
                expanded={expanded}
                switchingDb={switchingDb}
                tapProgress={tapCount}
                disabledDbIds={effectiveDisabledDbs}
                onChange={setFilters}
                onSearchSubmit={handleSearchSubmit}
                onReset={handleResetFilters}
                onSelectConstituency={handleSelectConstituency}
                onToggleLiteMode={handleToggleLiteMode}
                onToggleExpand={handleToggleExpand}
                onOpenDatabaseHub={handleOpenDatabaseHub}
                onAdminSecretTap={handleSecretAdminTap}
              />

              <DatabaseFinalReportCard
                testId="left-db-final-report"
                activeDb={activeDb}
                creator={appConfig.creator_profile}
                superSpeedMode={liteMode}
                enabled={!isKillSwitched && !isBlocked}
                switchingDb={switchingDb}
                discoveringDbs={discoveringDbs}
                fallbackDbId={lastConnectedDb?.id || initialSearchSnapshot?.dbId || ''}
                fallbackDbLabel={lastConnectedDb?.label || initialSearchSnapshot?.dbLabel || ''}
                selectedAreaFilter={filters.selectedArea}
                onSelectArea={handleSelectAreaFromReport}
                onOpenDatabaseHub={handleOpenDatabaseHub}
                onNotify={notify}
              />
            </div>

            {/* Results Section (Always Visible Independent Scrollable Column on the Right) */}
            <section
              ref={resultsSectionRef}
              data-testid="results-scroll-pane"
              aria-label="অনুসন্ধানের ফলাফল তালিকা"
              className={
                expanded
                  ? 'col-span-8 col-start-3 space-y-4'
                  : 'col-span-7 h-full min-h-0 overflow-y-auto overscroll-contain split-pane-scroll pr-2 pt-0.5 pb-8 space-y-4'
              }
            >
              {!hasSearched && results.length === 0 ? (
                <div className="p-8 sm:p-10 rounded-3xl border border-slate-200 bg-white text-center space-y-3 shadow-xs">
                  <Database className="w-10 h-10 text-[#0A6274] mx-auto" />
                  <div className="space-y-1">
                    <p className="text-base font-bold text-slate-900">
                      সর্বশেষ সার্চ ও এলাকার ভোটার তালিকা
                    </p>
                    <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
                      বাম পাশের সার্চ বক্স থেকে অনুসন্ধান করুন অথবা ডাটাবেজ চূড়ান্ত রিপোর্টের যেকোনো এলাকায় ক্লিক করে ডান পাশে সেই সম্পূর্ণ এলাকার ভোটার তথ্য দেখুন।
                    </p>
                  </div>
                  {activeDb.sourceType === 'none' && !switchingDb && !discoveringDbs && (
                    <button
                      type="button"
                      onClick={() => setDbHubOpen(true)}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0A6274] text-white text-xs font-semibold hover:bg-[#084D5D]"
                    >
                      ডাটাবেজ ড্যাশবোর্ড খুলুন
                    </button>
                  )}
                </div>
              ) : activeDb.sourceType === 'none' && results.length === 0 ? (
                <div className="p-8 rounded-2xl border border-slate-200 bg-white text-center space-y-3">
                  <Database className="w-9 h-9 text-amber-600 mx-auto" />
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {switchingDb || discoveringDbs ? 'ডাটাবেজ সংযোগ হচ্ছে...' : 'কোনো ডাটাবেজ যুক্ত নেই'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {switchingDb || discoveringDbs
                        ? 'অনুগ্রহ করে একটু অপেক্ষা করুন, ডাটাবেজ যুক্ত হওয়া মাত্রই ফলাফল প্রদর্শিত হবে।'
                        : 'প্রকৃত ভোটার তথ্য অনুসন্ধানের জন্য ডাটাবেজ ড্যাশবোর্ড থেকে একটি .db ফাইল চালু করুন।'}
                    </p>
                  </div>
                  {!switchingDb && !discoveringDbs && (
                    <button
                      type="button"
                      onClick={() => setDbHubOpen(true)}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0A6274] text-white text-xs font-semibold hover:bg-[#084D5D]"
                    >
                      ডাটাবেজ ড্যাশবোর্ড খুলুন
                    </button>
                  )}
                </div>
              ) : (
                <>
                    {queryError && (
                      <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-start gap-3 text-xs text-rose-900">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                        <div>
                          <p className="font-bold">Query Error</p>
                          <p className="mt-0.5">{queryError}</p>
                        </div>
                      </div>
                    )}

                    {loading ? (
                      <div className="space-y-3" aria-busy="true">
                        {[1, 2, 3].map((n) => (
                          <div
                            key={n}
                            className="h-36 rounded-2xl border border-slate-200 bg-white animate-pulse"
                          />
                        ))}
                      </div>
                    ) : results.length === 0 ? (
                      <div className="p-10 rounded-2xl border border-slate-200 bg-white text-center space-y-3">
                        <SearchX className="w-9 h-9 text-slate-400 mx-auto" />
                        <div>
                          <p className="text-sm font-bold text-slate-900">কোনো ভোটার পাওয়া যায়নি</p>
                          <p className="text-xs text-slate-500 mt-1">
                            ফিল্টার পরিবর্তন করে দেখুন অথবা ডাটাবেজ ড্যাশবোর্ড থেকে অন্য .db ফাইল নির্বাচন করুন।
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleResetFilters}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                        >
                          ফরম পরিষ্কার করুন
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {results.map((voter, index) => (
                          <VoterResultCard
                            key={`${voter.id}_${voter.v_no || 'no'}_${index}`}
                            voter={voter}
                            onOpenSlip={setSlipVoter}
                            onNidPortalClick={handleNidPortalClick}
                            onNotify={notify}
                          />
                        ))}

                        <div ref={sentinelRef} className="pt-2 flex justify-center">
                          {hasMore ? (
                            <button
                              type="button"
                              onClick={loadMore}
                              disabled={loadingMore}
                              className="min-h-[44px] px-6 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center gap-2"
                            >
                              {loadingMore && <Loader2 className="w-4 h-4 animate-spin" />}
                              {loadingMore
                                ? 'লোড হচ্ছে...'
                                : `আরও ${toBnDigits(effectivePageSize)}টি ফলাফল দেখুন`}
                            </button>
                          ) : (
                            <p className="text-xs text-slate-400 py-2">সব ফলাফল প্রদর্শিত হয়েছে</p>
                          )}
                        </div>
                      </div>
                    )}
                  </>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Notifications & Mandatory Alert Modal (Centered) */}
      {notifOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNotifOpen(false);
          }}
        >
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <BellRing className="w-4 h-4 text-emerald-700" />
                বাধ্যতামূলক নোটিফিকেশন ও নির্দেশনা
              </h2>
              <button
                type="button"
                onClick={() => setNotifOpen(false)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-sm max-h-[75vh] overflow-y-auto">
              {activeNotifVoter && (() => {
                const formatted = formatMandatoryNotificationText(
                  activeNotifVoter,
                  onlineAdminInstruction,
                );
                return (
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                    <p className="text-base font-extrabold text-slate-900">{formatted.line1}</p>
                    <p className="text-xs sm:text-sm font-mono font-bold text-rose-600 tabular-nums whitespace-nowrap overflow-x-auto">
                      {formatted.line2}
                    </p>
                    <p className="text-xs text-slate-700 pt-2 border-t border-emerald-200/70 leading-relaxed">
                      {formatted.instruction}
                    </p>
                  </div>
                );
              })()}

              {adminSettings.announcement_active &&
              (adminSettings.announcement_title || adminSettings.announcement_body) ? (
                <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 space-y-1">
                  <p className="text-[11px] font-bold text-blue-800 uppercase">অনলাইন অ্যাডমিন নির্দেশনা</p>
                  {adminSettings.announcement_title && (
                    <p className="font-bold text-slate-900">{adminSettings.announcement_title}</p>
                  )}
                  {adminSettings.announcement_body && (
                    <p className="text-xs text-slate-700">{adminSettings.announcement_body}</p>
                  )}
                </div>
              ) : (
                !activeNotifVoter && (
                  <p className="text-xs text-slate-500">বর্তমানে নতুন কোনো অ্যাডমিন নির্দেশনা নেই।</p>
                )
              )}

              {typeof window !== 'undefined' &&
                'Notification' in window &&
                Notification.permission !== 'granted' && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await Notification.requestPermission();
                      if (res === 'granted') {
                        notify('বাধ্যতামূলক সিস্টেম নোটিফিকেশন চালু হয়েছে', 'success');
                      } else {
                        notify('ব্রাউজার নোটিফিকেশন অনুমতি পাওয়া যায়নি', 'warning');
                      }
                    }}
                    className="w-full h-10 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                  >
                    সিস্টেম নোটিফিকেশন চালু করুন (বাধ্যতামূলক)
                  </button>
                )}

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 text-xs">
                  <UserCheck className="w-4 h-4 text-emerald-700" />
                  ডিভাইস স্ট্যাটাস: {profile.status}
                </div>
                <p className="text-xs text-slate-600">
                  নির্ধারিত এলাকা: {profile.assigned_area || 'অনির্ধারিত'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    setProfileOpen(true);
                  }}
                  className="w-full h-10 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                >
                  প্রোফাইল ও অ্যাক্সেস খুলুন
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modals (lazily mounted only when open for zero-lag keystrokes) */}
      {dbHubOpen && (
        <DatabaseHubModal
          open={dbHubOpen}
          activeDb={activeDb}
          profile={profile}
          appConfig={appConfig}
          dbDeliveryEnabled={adminSettings.db_delivery_enabled}
          disabledDbIds={effectiveDisabledDbs}
          adminUnlocked={adminUnlocked}
          superSpeedMode={liteMode}
          onClose={() => setDbHubOpen(false)}
          onDatabaseConnected={handleDatabaseConnected}
          onOpenProfile={() => setProfileOpen(true)}
          onProfileSynced={async () => {
            await refreshSupabaseState();
          }}
          onNotify={notify}
        />
      )}

      {profileOpen && (
        <UserProfileModal
          open={profileOpen}
          profile={profile}
          onClose={() => setProfileOpen(false)}
          onOpenAdminPanel={() => {
            setAdminUnlocked(true);
            setAdminOpen(true);
          }}
          onRefreshStatus={async () => {
            await refreshSupabaseState();
          }}
          onSubmitRequest={handleSubmitAccessRequest}
          onLogout={handleLogoutUser}
          onNotify={notify}
        />
      )}

      {slipVoter && (
        <VoterSlipModal
          voter={slipVoter}
          dbLabel={activeDb.label}
          creatorProfile={appConfig.creator_profile}
          onClose={() => setSlipVoter(null)}
          onNidPortalClick={handleNidPortalClick}
          onNotify={notify}
        />
      )}

      {noResultsNoticeOpen && (
        <NoResultsNoticeModal
          open={noResultsNoticeOpen}
          onClose={() => setNoResultsNoticeOpen(false)}
        />
      )}
        </div>
      )}

      {adminPinOpen && (
        <AdminPinModal
          open={adminPinOpen}
          onClose={() => setAdminPinOpen(false)}
          onVerified={() => {
            setAdminPinOpen(false);
            setAdminUnlocked(true);
            setAdminOpen(true);
            notify('অ্যাডমিন প্যানেল আনলক হয়েছে', 'success');
          }}
        />
      )}

      {adminOpen && (
        <AdminPanelModal
          open={adminOpen}
          currentSettings={adminSettings}
          currentAppConfig={appConfig}
          constituencies={constituencies}
          activeDbId={activeDb.id}
          switchingDb={switchingDb}
          onClose={() => setAdminOpen(false)}
          onSettingsUpdated={setAdminSettings}
          onAppConfigUpdated={setAppConfig}
          onRefreshCurrentUser={async () => {
            await refreshSupabaseState();
          }}
          onSelectConstituency={handleSelectConstituency}
          onRefreshConstituencies={async () => {
            setDiscoveringDbs(true);
            const hf = await discoverHuggingFaceConstituencies();
            setConstituencies(hf.entries);
            setDiscoveringDbs(false);
          }}
          onNotify={notify}
        />
      )}

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
