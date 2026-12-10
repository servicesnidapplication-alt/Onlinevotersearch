import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  Database,
  Keyboard,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type { ConstituencyEntry } from '../config/constants';
import { getCachedDatabaseReportById } from '../services/sqliteEngine';
import type { ActiveDatabaseInfo, SearchFilters } from '../types/voter';
import { toBnDigits, toEnDigits } from '../utils/bengali';
import { ElectionEmblem } from './ElectionEmblem';

interface SearchFilterPanelProps {
  filters: SearchFilters;
  activeDb: ActiveDatabaseInfo;
  fallbackDbId?: string;
  constituencies: ConstituencyEntry[];
  discoveringDbs: boolean;
  liteMode: boolean;
  expanded: boolean;
  switchingDb: boolean;
  tapProgress: number;
  disabled?: boolean;
  disabledDbIds?: string[];
  onChange: (next: SearchFilters) => void;
  onSearchSubmit: () => void;
  onReset: () => void;
  onSelectConstituency: (entryId: string) => void;
  onToggleLiteMode: () => void;
  onToggleExpand: () => void;
  onOpenDatabaseHub: () => void;
  onAdminSecretTap: () => void;
}

const GENDER_OPTIONS = [
  { value: 'All', label: 'লিঙ্গ নির্বাচন করুন' },
  { value: 'পুরুষ', label: 'পুরুষ' },
  { value: 'মহিলা', label: 'মহিলা' },
  { value: 'হিজড়া', label: 'হিজড়া' },
] as const;

const MONTHS_BN = [
  { val: '01', label: '০১ - জানুয়ারি' },
  { val: '02', label: '০২ - ফেব্রুয়ারি' },
  { val: '03', label: '০৩ - মার্চ' },
  { val: '04', label: '০৪ - এপ্রিল' },
  { val: '05', label: '০৫ - মে' },
  { val: '06', label: '০৬ - জুন' },
  { val: '07', label: '০৭ - জুলাই' },
  { val: '08', label: '০৮ - আগস্ট' },
  { val: '09', label: '০৯ - সেপ্টেম্বর' },
  { val: '10', label: '১০ - অক্টোবর' },
  { val: '11', label: '১১ - নভেম্বর' },
  { val: '12', label: '১২ - ডিসেম্বর' },
];

export const SearchFilterPanel = memo(function SearchFilterPanel({
  filters,
  activeDb,
  fallbackDbId = '',
  constituencies,
  discoveringDbs,
  liteMode,
  expanded,
  switchingDb,
  tapProgress,
  disabled = false,
  disabledDbIds = [],
  onChange,
  onSearchSubmit,
  onReset,
  onSelectConstituency,
  onToggleLiteMode,
  onToggleExpand,
  onOpenDatabaseHub,
  onAdminSecretTap,
}: SearchFilterPanelProps) {
  const [dobPickerMode, setDobPickerMode] = useState<'day' | 'month' | 'year' | null>(null);
  const [areaDropdownOpen, setAreaDropdownOpen] = useState(false);
  const [areaSearchQuery, setAreaSearchQuery] = useState('');
  const areaContainerRef = useRef<HTMLDivElement>(null);
  const areaSearchInputRef = useRef<HTMLInputElement>(null);

  const availableConstituencies = useMemo(() => {
    const disabledSet = new Set(disabledDbIds);
    return constituencies.filter((c) => !disabledSet.has(c.id));
  }, [constituencies, disabledDbIds]);

  const { uniqueConstituencies, selectValue, showFallbackOption, cleanActiveLabel } = useMemo(() => {
    const unique: ConstituencyEntry[] = [];
    const seenKeys = new Set<string>();
    for (const c of availableConstituencies) {
      const clean = (c.bnLabel || c.label || '')
        .replace(/\s*\([^)]*\.(db|sqlite|sqlite3)\)/gi, '')
        .replace(/\.(db|sqlite|sqlite3)$/i, '')
        .trim();
      const key = `${c.id.toLowerCase()}::${clean}`;
      if (!seenKeys.has(c.id.toLowerCase()) && !seenKeys.has(clean)) {
        seenKeys.add(c.id.toLowerCase());
        seenKeys.add(clean);
        seenKeys.add(key);
        unique.push({ ...c, bnLabel: clean || c.bnLabel });
      }
    }

    const cleanActive = (activeDb.label || '')
      .replace(/\s*\([^)]*\.(db|sqlite|sqlite3)\)/gi, '')
      .replace(/\.(db|sqlite|sqlite3)$/i, '')
      .trim();

    const hasExactActive = unique.some((c) => c.id === activeDb.id);
    const matchingByLabel = !hasExactActive
      ? unique.find((c) => c.bnLabel === cleanActive)
      : undefined;

    return {
      uniqueConstituencies: unique,
      selectValue: matchingByLabel ? matchingByLabel.id : activeDb.id,
      showFallbackOption: activeDb.sourceType !== 'none' && !hasExactActive && !matchingByLabel,
      cleanActiveLabel: cleanActive,
    };
  }, [availableConstituencies, activeDb.id, activeDb.label, activeDb.sourceType]);

  useEffect(() => {
    if (!areaDropdownOpen) return;
    const t = window.setTimeout(() => areaSearchInputRef.current?.focus(), 40);
    const handleOutside = (e: MouseEvent) => {
      if (areaContainerRef.current && !areaContainerRef.current.contains(e.target as Node)) {
        setAreaDropdownOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAreaDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [areaDropdownOpen]);

  useEffect(() => {
    setAreaDropdownOpen(false);
    setAreaSearchQuery('');
  }, [activeDb.id]);

  const normalizedAreaItems = useMemo(() => {
    if (activeDb.areaOptions.length > 0) {
      return activeDb.areaOptions.map((opt) => ({
        value: `__area_id__:${opt.id}`,
        label: opt.code ? `${opt.name} (${toBnDigits(opt.code)})` : opt.name,
        searchHaystack: `${opt.name} ${opt.code || ''} ${toBnDigits(opt.code || '')} ${toEnDigits(opt.code || '')}`
          .normalize('NFC')
          .toLowerCase(),
      }));
    }
    return activeDb.areaSuggestions.map((area) => ({
      value: area,
      label: area,
      searchHaystack: `${area} ${toBnDigits(area)} ${toEnDigits(area)}`.normalize('NFC').toLowerCase(),
    }));
  }, [activeDb.areaOptions, activeDb.areaSuggestions]);

  const filteredAreaItems = useMemo(() => {
    const q = areaSearchQuery.normalize('NFC').trim().toLowerCase();
    if (!q) return normalizedAreaItems;
    const enQ = toEnDigits(q);
    const bnQ = toBnDigits(q);
    return normalizedAreaItems.filter(
      (item) =>
        item.searchHaystack.includes(q) ||
        item.searchHaystack.includes(enQ) ||
        item.searchHaystack.includes(bnQ),
    );
  }, [normalizedAreaItems, areaSearchQuery]);

  const selectedAreaDisplayLabel = useMemo(() => {
    if (!filters.selectedArea) return 'সমগ্র এলাকা';
    const found = normalizedAreaItems.find((item) => item.value === filters.selectedArea);
    if (found) return found.label;
    const rawId = filters.selectedArea.replace(/^__area_id__:/, '');
    const cachedReport = getCachedDatabaseReportById(activeDb.id || fallbackDbId);
    const cachedArea = cachedReport?.areas.find((a) => a.id === rawId || a.name === rawId);
    if (cachedArea) {
      return cachedArea.code ? `${cachedArea.name} (${toBnDigits(cachedArea.code)})` : cachedArea.name;
    }
    return rawId;
  }, [filters.selectedArea, normalizedAreaItems, activeDb.id, fallbackDbId]);

  const update = (key: keyof SearchFilters, value: string) => {
    onChange({ ...filters, [key]: value });
  };

  const applyDobSegment = (segment: 'day' | 'month' | 'year', val: string) => {
    const clean = toEnDigits(filters.dob.trim());
    const parts = clean ? clean.split(/[/-]/) : ['', '', ''];
    const d = parts[0] || '';
    const m = parts[1] || '';
    const y = parts[2] || '';

    let next = val;
    if (segment === 'day') {
      next = [val, m, y].filter(Boolean).join('/');
      if (!m && !y) next = `${val}/`;
    } else if (segment === 'month') {
      next = d ? `${d}/${val}${y ? `/${y}` : ''}` : `/${val}/`;
    } else {
      next = d || m ? `${d || '01'}/${m || '01'}/${val}` : val;
    }

    update('dob', next);
    setDobPickerMode(null);
  };

  const totalRecordText =
    activeDb.totalRows !== null ? toBnDigits(activeDb.totalRows.toLocaleString('en-US')) : '০';

  const dbReadyLabel =
    activeDb.sourceType === 'none'
      ? discoveringDbs
        ? 'ডাটাবেজ তালিকা লোড হচ্ছে...'
        : 'কোনো ডাটাবেজ যুক্ত নেই · DB Hub থেকে নির্বাচন করুন'
      : activeDb.sourceType === 'remote-httpvfs'
        ? `অনলাইন ডাটাবেজ প্রস্তুত · ${totalRecordText} রেকর্ড`
        : `অফলাইন ডাটাবেজ প্রস্তুত · ${totalRecordText} রেকর্ড`;

  return (
    <div className="rgb-border-subtle rounded-[28px] shadow-[0_12px_36px_rgba(15,23,42,0.07)]">
      <section
        aria-label="ভোটার তথ্য অনুসন্ধান"
        className="glass-surface rounded-[27px] p-4 sm:p-6 space-y-3.5"
      >
        {/* Top Card Header Row */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#EFF5F4] border border-[#DCE6E4] flex items-center justify-center shrink-0 text-slate-700">
              <Search className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                ভোটার তথ্য অনুসন্ধান
              </h1>
              <p className="text-xs text-slate-500 truncate tabular-nums">{dbReadyLabel}</p>
            </div>
          </div>
        </div>

        {/* Main Search Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit();
          }}
          className="space-y-3"
        >
          {/* 1. Name (or numeric Voter/NID No) */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              disabled={disabled}
              value={filters.name}
              onChange={(e) => update('name', e.target.value)}
              placeholder="নাম (বাংলায়) বা ভোটার নং"
              className="w-full h-12 pl-11 pr-4 rounded-2xl bg-[#F2F6F5] border border-[#DCE6E4] text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600 disabled:opacity-60"
            />
          </div>

          {/* 2. Father Name */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              disabled={disabled}
              value={filters.guard}
              onChange={(e) => update('guard', e.target.value)}
              placeholder="পিতার নাম"
              className="w-full h-12 pl-11 pr-4 rounded-2xl bg-[#F2F6F5] border border-[#DCE6E4] text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600 disabled:opacity-60"
            />
          </div>

          {/* 3. Mother Name */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              disabled={disabled}
              value={filters.mother}
              onChange={(e) => update('mother', e.target.value)}
              placeholder="মাতার নাম"
              className="w-full h-12 pl-11 pr-4 rounded-2xl bg-[#F2F6F5] border border-[#DCE6E4] text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600 disabled:opacity-60"
            />
          </div>

          {/* 4. Gender Select */}
          <div className="relative">
            <select
              disabled={disabled}
              value={filters.gender}
              onChange={(e) => update('gender', e.target.value)}
              aria-label="লিঙ্গ নির্বাচন করুন"
              className="w-full h-12 pl-4 pr-10 rounded-2xl bg-[#F2F6F5] border border-[#DCE6E4] text-sm font-medium text-slate-800 appearance-none focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600 disabled:opacity-60"
            >
              {GENDER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-500 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* 5. DOB Split Input + [দিন] [মাস] [বছর] Quick Selector */}
          <div className="grid grid-cols-12 gap-2.5">
            <div className="col-span-6 relative">
              <Keyboard className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                disabled={disabled}
                value={filters.dob}
                onChange={(e) => update('dob', e.target.value)}
                placeholder="দিন-মাস-বছর (15-0..."
                className="w-full h-12 pl-10 pr-2.5 rounded-2xl bg-[#F2F6F5] border border-[#DCE6E4] text-xs sm:text-sm font-mono tabular-nums text-slate-900 placeholder:text-slate-500 placeholder:font-sans focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600 disabled:opacity-60"
              />
            </div>

            <div className="col-span-6 h-12 px-2 rounded-2xl bg-[#F2F6F5] border border-[#DCE6E4] flex items-center justify-between gap-1">
              <Calendar className="w-4 h-4 text-emerald-700 shrink-0 ml-1" />
              <div className="flex items-center gap-1 flex-1 justify-end">
                {(['day', 'month', 'year'] as const).map((seg) => {
                  const label = seg === 'day' ? 'দিন' : seg === 'month' ? 'মাস' : 'বছর';
                  const active = dobPickerMode === seg;
                  return (
                    <button
                      key={seg}
                      type="button"
                      disabled={disabled}
                      onClick={() => setDobPickerMode(active ? null : seg)}
                      className={`px-2 sm:px-2.5 h-8 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Inline DOB Quick Picker Drawer */}
          {dobPickerMode && (
            <div className="p-3 rounded-2xl bg-[#F2F6F5] border border-[#DCE6E4] space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>
                  {dobPickerMode === 'day'
                    ? 'দিন নির্বাচন করুন (Day)'
                    : dobPickerMode === 'month'
                      ? 'মাস নির্বাচন করুন (Month)'
                      : 'জন্ম সাল নির্বাচন করুন (Year)'}
                </span>
                <button
                  type="button"
                  onClick={() => setDobPickerMode(null)}
                  className="text-slate-500 hover:text-slate-900"
                >
                  বন্ধ করুন
                </button>
              </div>

              {dobPickerMode === 'day' && (
                <div className="grid grid-cols-8 gap-1">
                  {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => applyDobSegment('day', d)}
                      className="h-8 rounded-lg bg-white border border-slate-200 text-xs font-mono hover:bg-blue-50 hover:border-blue-300"
                    >
                      {toBnDigits(d)}
                    </button>
                  ))}
                </div>
              )}

              {dobPickerMode === 'month' && (
                <div className="grid grid-cols-3 gap-1.5">
                  {MONTHS_BN.map((m) => (
                    <button
                      key={m.val}
                      type="button"
                      onClick={() => applyDobSegment('month', m.val)}
                      className="h-8 px-2 rounded-lg bg-white border border-slate-200 text-xs text-slate-800 hover:bg-blue-50 hover:border-blue-300 truncate"
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )}

              {dobPickerMode === 'year' && (
                <div className="grid grid-cols-5 gap-1.5 max-h-36 overflow-y-auto">
                  {Array.from({ length: 65 }, (_, i) => String(2007 - i)).map((y) => (
                    <button
                      key={y}
                      type="button"
                      onClick={() => applyDobSegment('year', y)}
                      className="h-8 rounded-lg bg-white border border-slate-200 text-xs font-mono hover:bg-blue-50 hover:border-blue-300"
                    >
                      {toBnDigits(y)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Optional direct NID / Voter No field shown in Expanded Mode */}
          {expanded && (
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                disabled={disabled}
                value={filters.v_no}
                onChange={(e) => update('v_no', e.target.value)}
                placeholder="এনআইডি / ভোটার আইডি নম্বর (e.g. 671234 or ৬৭১২৩৪)"
                className="w-full h-12 pl-11 pr-4 rounded-2xl bg-[#F2F6F5] border border-[#DCE6E4] text-sm font-mono tabular-nums text-slate-900 placeholder:text-slate-500 placeholder:font-sans focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}

          {/* 6. Active Database Selector (ONLY Real Discovered/Local Files) */}
          <div className="pt-1 space-y-1.5">
            <div className="flex items-center justify-between text-xs px-1">
              <button
                type="button"
                onClick={onOpenDatabaseHub}
                className="font-bold text-slate-800 flex items-center gap-1.5 hover:text-blue-700"
              >
                <Database className="w-3.5 h-3.5 text-amber-600" />
                সক্রিয় ডাটাবেজ
              </button>
              <span className="text-slate-500 tabular-nums">
                {switchingDb
                  ? 'মাউন্ট হচ্ছে...'
                  : discoveringDbs
                    ? 'খোঁজা হচ্ছে...'
                    : `${toBnDigits(availableConstituencies.length)}টি ফাইল`}
              </span>
            </div>

            <div className="relative">
              <select
                disabled={disabled || switchingDb}
                value={selectValue}
                onChange={(e) => onSelectConstituency(e.target.value)}
                aria-label="সক্রিয় ডাটাবেজ নির্বাচন করুন"
                className="w-full h-12 pl-4 pr-10 rounded-2xl bg-[#F2F6F5] border border-[#DCE6E4] text-sm font-semibold text-slate-900 appearance-none focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600 disabled:opacity-60"
              >
                <option value="">
                  {discoveringDbs
                    ? 'Hugging Face থেকে ফাইল খোঁজা হচ্ছে...'
                    : uniqueConstituencies.length === 0
                      ? 'কোনো রিমোট ফাইল পাওয়া যায়নি (DB Hub খুলুন)'
                      : 'ডাটাবেজ নির্বাচন করুন'}
                </option>
                {showFallbackOption && (
                  <option value={activeDb.id}>{cleanActiveLabel || activeDb.label}</option>
                )}
                {uniqueConstituencies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.bnLabel}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-500 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* 7. Searchable Voter Area Selector */}
          <div className="pt-0.5 space-y-1.5" ref={areaContainerRef}>
            <div className="flex items-center justify-between text-xs px-1">
              <span className="font-bold text-slate-800">ভোটার এলাকা নির্বাচন করুন</span>
              <span className="text-slate-500 tabular-nums">
                {toBnDigits(normalizedAreaItems.length)}টি এলাকা
              </span>
            </div>

            <div className="relative">
              <button
                type="button"
                disabled={disabled}
                onClick={() => setAreaDropdownOpen((prev) => !prev)}
                aria-expanded={areaDropdownOpen}
                aria-label="ভোটার এলাকা নির্বাচন করুন"
                className="w-full h-12 pl-10 pr-10 rounded-2xl bg-[#F2F6F5] border border-[#DCE6E4] text-left text-sm font-semibold text-slate-900 flex items-center justify-between focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600 disabled:opacity-60"
              >
                <Check className="w-4 h-4 text-slate-700 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <span className="truncate">{selectedAreaDisplayLabel}</span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-500 absolute right-4 top-1/2 -translate-y-1/2 transition-transform ${
                    areaDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {areaDropdownOpen && (
                <div className="mt-2 rounded-2xl bg-white border border-slate-200 shadow-xl p-2.5 space-y-2 z-30 relative">
                  {/* Search Input Inside Area Selector */}
                  <div className="relative flex items-center">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                    <input
                      ref={areaSearchInputRef}
                      type="text"
                      value={areaSearchQuery}
                      onChange={(e) => setAreaSearchQuery(e.target.value)}
                      placeholder="ভোটার এলাকা বা কোড সার্চ করুন..."
                      className="w-full h-10 pl-9 pr-8 rounded-xl bg-[#F2F6F5] border border-[#DCE6E4] text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
                    />
                    {areaSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setAreaSearchQuery('')}
                        aria-label="Clear area search"
                        className="absolute right-2.5 p-1 text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Filtered Area List */}
                  <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        update('selectedArea', '');
                        setAreaDropdownOpen(false);
                        setAreaSearchQuery('');
                      }}
                      className={`w-full px-3 py-2.5 text-left text-xs sm:text-sm flex items-center justify-between transition-colors ${
                        !filters.selectedArea
                          ? 'bg-emerald-50 text-emerald-900 font-bold'
                          : 'hover:bg-slate-50 text-slate-800 font-medium'
                      }`}
                    >
                      <span>সমগ্র এলাকা</span>
                      {!filters.selectedArea && <Check className="w-4 h-4 text-emerald-700 shrink-0" />}
                    </button>

                    {filteredAreaItems.length === 0 ? (
                      <p className="px-3 py-4 text-center text-xs text-slate-500">
                        &ldquo;{areaSearchQuery}&rdquo; নামে কোনো ভোটার এলাকা পাওয়া যায়নি।
                      </p>
                    ) : (
                      <>
                        {filteredAreaItems.slice(0, 80).map((item) => {
                          const selected = filters.selectedArea === item.value;
                          return (
                            <button
                              key={item.value}
                              type="button"
                              onClick={() => {
                                update('selectedArea', item.value);
                                setAreaDropdownOpen(false);
                                setAreaSearchQuery('');
                              }}
                              className={`w-full px-3 py-2.5 text-left text-xs sm:text-sm flex items-center justify-between gap-2 transition-colors ${
                                selected
                                  ? 'bg-emerald-50 text-emerald-900 font-bold'
                                  : 'hover:bg-slate-50 text-slate-800'
                              }`}
                            >
                              <span className="truncate">{item.label}</span>
                              {selected && <Check className="w-4 h-4 text-emerald-700 shrink-0" />}
                            </button>
                          );
                        })}
                        {filteredAreaItems.length > 80 && (
                          <p className="px-3 py-2 text-center text-[11px] text-slate-500 bg-slate-50">
                            আরও {toBnDigits(filteredAreaItems.length - 80)}টি এলাকা রয়েছে — উপরে লিখে খুঁজুন
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 8. Primary Search CTA */}
          <div className="pt-1.5 space-y-2.5">
            <button
              type="submit"
              disabled={disabled}
              className="w-full h-12 sm:h-[52px] rounded-2xl bg-[#0066FF] hover:bg-[#0052CC] text-white text-sm sm:text-base font-bold shadow-[0_6px_20px_rgba(0,102,255,0.28)] active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60 ms-search-button-anim"
            >
              <Search className="w-4 h-4 sm:w-5 sm:h-5" />
              সার্চ করুন
            </button>

            {/* 9. Clear Form Button */}
            <button
              type="button"
              onClick={onReset}
              className="w-full h-11 sm:h-12 rounded-2xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-semibold active:scale-[0.99] transition-all flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4 text-slate-700" />
              ফরম পরিষ্কার করুন
            </button>
          </div>
        </form>

        {/* 10. Bottom Election Commission Ballot Box Emblem */}
        <ElectionEmblem onTap={onAdminSecretTap} tapProgress={tapProgress} />
      </section>
    </div>
  );
});
