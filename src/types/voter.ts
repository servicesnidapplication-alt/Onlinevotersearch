import type { LoginSettingsConfig } from '../utils/loginSettings';

export type UserStatus = 'DEMO' | 'PENDING' | 'APPROVED' | 'BLOCKED';
export type UserRole = 'user' | 'admin';

export interface VoterRecord {
  id: number | string;
  a_id?: string | number | null;
  area_name?: string | null;
  area_code?: string | null;
  s_no?: string | number | null;
  st?: string | null;
  g?: string | null;
  name: string;
  v_no: string;
  rel?: string | null;
  guard?: string | null;
  mother?: string | null;
  occ_id?: string | number | null;
  dob?: string | null;
  addr?: string | null;
  pg?: string | number | null;
}

export interface AreaOption {
  id: string;
  name: string;
  code: string;
}

export interface AreaVoterStat {
  id: string;
  name: string;
  code: string;
  total: number;
  male: number | null;
  female: number | null;
}

export interface DatabaseReport {
  dbId: string;
  totalVoters: number;
  maleVoters: number | null;
  femaleVoters: number | null;
  areas: AreaVoterStat[];
  genderBreakdownLoaded: boolean;
}

export interface SearchFilters {
  name: string;
  guard: string;
  mother: string;
  gender: string;
  dob: string;
  v_no: string;
  selectedArea: string;
}

export type DbSourceType = 'none' | 'remote-httpvfs' | 'local-file' | 'local-vault';

export interface ActiveDatabaseInfo {
  id: string;
  label: string;
  sourceType: DbSourceType;
  url?: string;
  tableName: string;
  totalRows: number | null;
  sizeBytes?: number;
  columns: string[];
  areaSuggestions: string[];
  areaOptions: AreaOption[];
  connectedAt: number;
}

export interface LocalVaultEntry {
  id: string;
  name: string;
  sizeBytes: number;
  savedAt: number;
}

export interface UserProfile {
  id?: string;
  uid: string;
  device_fingerprint: string;
  full_name: string;
  phone: string;
  assigned_area: string;
  status: UserStatus;
  role: UserRole;
  request_note?: string;
  avatar_url?: string;
  pin_hash?: string;
  logged_out?: boolean;
  disabled_dbs?: string[];
  created_at?: string;
  last_seen?: string;
}

export interface AdminSettings {
  id: number;
  db_delivery_enabled: boolean;
  global_kill_switch: boolean;
  kill_switch_message: string;
  announcement_active: boolean;
  announcement_title: string;
  announcement_body: string;
  updated_at?: string;
}

export interface AuditLogEntry {
  id?: string;
  uid: string;
  device_fingerprint: string;
  action: string;
  details: string;
  created_at?: string;
}

export type SlipStyleTheme = 'classic' | 'glass' | 'thermal';

export interface VoterSlipVisibility {
  s_no: boolean;
  v_no: boolean;
  guard: boolean;
  mother: boolean;
  dob: boolean;
  g: boolean;
  addr: boolean;
  pg: boolean;
  a_id: boolean;
}

export interface SplashImageItem {
  id: string;
  url: string;
  sizeLabel?: string;
}

export interface CreatorProfileConfig {
  photo_url: string;
  name: string;
  phone: string;
  email: string;
  message: string;
  show_on_voter_slip: boolean;
}

export interface AppControlConfig {
  android_version: string;
  android_apk_url: string;
  android_update_notes: string;
  android_update_enabled: boolean;
  splash_enabled: boolean;
  splash_speed_ms: number;
  splash_images: SplashImageItem[];
  nid_active_message: string;
  creator_profile: CreatorProfileConfig;
  login_settings: LoginSettingsConfig;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'info' | 'success' | 'warning' | 'error';
}
