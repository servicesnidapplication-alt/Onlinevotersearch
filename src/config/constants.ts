export const SUPABASE_URL = 'https://tapdbhokixzvcgribvjw.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_WSOgtjYYWP9TSNpGDN4AbQ_xIc4sGeT';

export const HF_DATASET_BASE =
  'https://huggingface.co/datasets/torikhossainbappy/Voter-DB-Files/resolve/main';
export const HF_TREE_API =
  'https://huggingface.co/api/datasets/torikhossainbappy/Voter-DB-Files/tree/main?recursive=true';

export const NID_CLAIM_URL = 'https://services.nidw.gov.bd/nid-pub/claim-account';
export const EC_LOGO_PATH = '/assets/aistudio/logo-ec__1__cd066b27.png';

export const LITE_MODE_STORAGE_KEY = 'vk_lite_mode_active_v1';
export const DEVICE_UID_STORAGE_KEY = 'vk_device_uid_v1';
export const USER_PROFILE_CACHE_KEY = 'vk_user_profile_cache_v1';

export const PAGE_SIZE = 20;
export const SUPER_SPEED_PAGE_SIZE = 10;
export const SEARCH_DEBOUNCE_MS = 180;
export const SUPER_SPEED_DEBOUNCE_MS = 280;

export interface ConstituencyEntry {
  id: string;
  label: string;
  bnLabel: string;
  division: string;
  bnDivision: string;
  district: string;
  districtId: string;
  bnDistrict: string;
  filename: string;
  path: string;
  sizeBytes?: number;
  url: string;
}
