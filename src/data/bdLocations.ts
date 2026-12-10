export interface BdDivisionDef {
  id: string;
  bnName: string;
  enName: string;
}

export interface BdDistrictDef {
  id: string;
  divisionId: string;
  bnName: string;
  enName: string;
  aliases: string[];
}

export const BD_DIVISIONS: BdDivisionDef[] = [
  { id: 'Dhaka', bnName: 'ঢাকা বিভাগ', enName: 'Dhaka' },
  { id: 'Chattogram', bnName: 'চট্টগ্রাম বিভাগ', enName: 'Chattogram' },
  { id: 'Rajshahi', bnName: 'রাজশাহী বিভাগ', enName: 'Rajshahi' },
  { id: 'Khulna', bnName: 'খুলনা বিভাগ', enName: 'Khulna' },
  { id: 'Barishal', bnName: 'বরিশাল বিভাগ', enName: 'Barishal' },
  { id: 'Sylhet', bnName: 'সিলেট বিভাগ', enName: 'Sylhet' },
  { id: 'Rangpur', bnName: 'রংপুর বিভাগ', enName: 'Rangpur' },
  { id: 'Mymensingh', bnName: 'ময়মনসিংহ বিভাগ', enName: 'Mymensingh' },
];

export const BD_DISTRICTS: BdDistrictDef[] = [
  // Dhaka Division (13)
  { id: 'narayanganj', divisionId: 'Dhaka', bnName: 'নারায়ণগঞ্জ', enName: 'Narayanganj', aliases: ['narayanganj'] },
  { id: 'dhaka', divisionId: 'Dhaka', bnName: 'ঢাকা', enName: 'Dhaka', aliases: ['dhaka'] },
  { id: 'gazipur', divisionId: 'Dhaka', bnName: 'গাজীপুর', enName: 'Gazipur', aliases: ['gazipur'] },
  { id: 'narsingdi', divisionId: 'Dhaka', bnName: 'নরসিংদী', enName: 'Narsingdi', aliases: ['narsingdi'] },
  { id: 'tangail', divisionId: 'Dhaka', bnName: 'টাঙ্গাইল', enName: 'Tangail', aliases: ['tangail'] },
  { id: 'kishoreganj', divisionId: 'Dhaka', bnName: 'কিশোরগঞ্জ', enName: 'Kishoreganj', aliases: ['kishoreganj'] },
  { id: 'manikganj', divisionId: 'Dhaka', bnName: 'মানিকগঞ্জ', enName: 'Manikganj', aliases: ['manikganj'] },
  { id: 'munshiganj', divisionId: 'Dhaka', bnName: 'মুন্সীগঞ্জ', enName: 'Munshiganj', aliases: ['munshiganj'] },
  { id: 'faridpur', divisionId: 'Dhaka', bnName: 'ফরিদপুর', enName: 'Faridpur', aliases: ['faridpur'] },
  { id: 'madaripur', divisionId: 'Dhaka', bnName: 'মাদারীপুর', enName: 'Madaripur', aliases: ['madaripur'] },
  { id: 'shariatpur', divisionId: 'Dhaka', bnName: 'শরীয়তপুর', enName: 'Shariatpur', aliases: ['shariatpur'] },
  { id: 'rajbari', divisionId: 'Dhaka', bnName: 'রাজবাড়ী', enName: 'Rajbari', aliases: ['rajbari'] },
  { id: 'gopalganj', divisionId: 'Dhaka', bnName: 'গোপালগঞ্জ', enName: 'Gopalganj', aliases: ['gopalganj'] },

  // Chattogram Division (11)
  { id: 'chattogram', divisionId: 'Chattogram', bnName: 'চট্টগ্রাম', enName: 'Chattogram', aliases: ['chattogram', 'chittagong'] },
  { id: 'coxsbazar', divisionId: 'Chattogram', bnName: 'কক্সবাজার', enName: "Cox's Bazar", aliases: ['coxsbazar', 'coxs-bazar'] },
  { id: 'cumilla', divisionId: 'Chattogram', bnName: 'কুমিল্লা', enName: 'Cumilla', aliases: ['cumilla', 'comilla'] },
  { id: 'feni', divisionId: 'Chattogram', bnName: 'ফেনী', enName: 'Feni', aliases: ['feni'] },
  { id: 'brahmanbaria', divisionId: 'Chattogram', bnName: 'ব্রাহ্মণবাড়িয়া', enName: 'Brahmanbaria', aliases: ['brahmanbaria'] },
  { id: 'chandpur', divisionId: 'Chattogram', bnName: 'চাঁদপুর', enName: 'Chandpur', aliases: ['chandpur'] },
  { id: 'noakhali', divisionId: 'Chattogram', bnName: 'নোয়াখালী', enName: 'Noakhali', aliases: ['noakhali'] },
  { id: 'lakshmipur', divisionId: 'Chattogram', bnName: 'লক্ষ্মীপুর', enName: 'Lakshmipur', aliases: ['lakshmipur', 'laxmipur'] },
  { id: 'rangamati', divisionId: 'Chattogram', bnName: 'রাঙ্গামাটি', enName: 'Rangamati', aliases: ['rangamati'] },
  { id: 'bandarban', divisionId: 'Chattogram', bnName: 'বান্দরবান', enName: 'Bandarban', aliases: ['bandarban'] },
  { id: 'khagrachhari', divisionId: 'Chattogram', bnName: 'খাগড়াছড়ি', enName: 'Khagrachhari', aliases: ['khagrachhari', 'khagrachari'] },

  // Rajshahi Division (8)
  { id: 'rajshahi', divisionId: 'Rajshahi', bnName: 'রাজশাহী', enName: 'Rajshahi', aliases: ['rajshahi'] },
  { id: 'bogura', divisionId: 'Rajshahi', bnName: 'বগুড়া', enName: 'Bogura', aliases: ['bogura', 'bogra'] },
  { id: 'pabna', divisionId: 'Rajshahi', bnName: 'পাবনা', enName: 'Pabna', aliases: ['pabna'] },
  { id: 'sirajganj', divisionId: 'Rajshahi', bnName: 'সিরাজগঞ্জ', enName: 'Sirajganj', aliases: ['sirajganj'] },
  { id: 'natore', divisionId: 'Rajshahi', bnName: 'নাটোর', enName: 'Natore', aliases: ['natore'] },
  { id: 'naogaon', divisionId: 'Rajshahi', bnName: 'নওগাঁ', enName: 'Naogaon', aliases: ['naogaon'] },
  { id: 'chapainawabganj', divisionId: 'Rajshahi', bnName: 'চাঁপাইনবাবগঞ্জ', enName: 'Chapainawabganj', aliases: ['chapainawabganj', 'chapai-nawabganj', 'nawabganj'] },
  { id: 'joypurhat', divisionId: 'Rajshahi', bnName: 'জয়পুরহাট', enName: 'Joypurhat', aliases: ['joypurhat'] },

  // Khulna Division (10)
  { id: 'khulna', divisionId: 'Khulna', bnName: 'খুলনা', enName: 'Khulna', aliases: ['khulna'] },
  { id: 'jashore', divisionId: 'Khulna', bnName: 'যশোর', enName: 'Jashore', aliases: ['jashore', 'jessore'] },
  { id: 'satkhira', divisionId: 'Khulna', bnName: 'সাতক্ষীরা', enName: 'Satkhira', aliases: ['satkhira'] },
  { id: 'bagerhat', divisionId: 'Khulna', bnName: 'বাগেরহাট', enName: 'Bagerhat', aliases: ['bagerhat'] },
  { id: 'kushtia', divisionId: 'Khulna', bnName: 'কুষ্টিয়া', enName: 'Kushtia', aliases: ['kushtia'] },
  { id: 'narail', divisionId: 'Khulna', bnName: 'নড়াইল', enName: 'Narail', aliases: ['narail'] },
  { id: 'magura', divisionId: 'Khulna', bnName: 'মাগুরা', enName: 'Magura', aliases: ['magura'] },
  { id: 'jhenaidah', divisionId: 'Khulna', bnName: 'ঝিনাইদহ', enName: 'Jhenaidah', aliases: ['jhenaidah'] },
  { id: 'chuadanga', divisionId: 'Khulna', bnName: 'চুয়াডাঙ্গা', enName: 'Chuadanga', aliases: ['chuadanga'] },
  { id: 'meherpur', divisionId: 'Khulna', bnName: 'মেহেরপুর', enName: 'Meherpur', aliases: ['meherpur'] },

  // Barishal Division (6)
  { id: 'barishal', divisionId: 'Barishal', bnName: 'বরিশাল', enName: 'Barishal', aliases: ['barishal', 'barisal'] },
  { id: 'bhola', divisionId: 'Barishal', bnName: 'ভোলা', enName: 'Bhola', aliases: ['bhola'] },
  { id: 'patuakhali', divisionId: 'Barishal', bnName: 'পটুয়াখালী', enName: 'Patuakhali', aliases: ['patuakhali'] },
  { id: 'pirojpur', divisionId: 'Barishal', bnName: 'পিরোজপুর', enName: 'Pirojpur', aliases: ['pirojpur'] },
  { id: 'jhalokathi', divisionId: 'Barishal', bnName: 'ঝালকাঠি', enName: 'Jhalokathi', aliases: ['jhalokathi', 'jhalokati'] },
  { id: 'barguna', divisionId: 'Barishal', bnName: 'বরগুনা', enName: 'Barguna', aliases: ['barguna'] },

  // Sylhet Division (4)
  { id: 'sylhet', divisionId: 'Sylhet', bnName: 'সিলেট', enName: 'Sylhet', aliases: ['sylhet'] },
  { id: 'sunamganj', divisionId: 'Sylhet', bnName: 'সুনামগঞ্জ', enName: 'Sunamganj', aliases: ['sunamganj'] },
  { id: 'habiganj', divisionId: 'Sylhet', bnName: 'হবিগঞ্জ', enName: 'Habiganj', aliases: ['habiganj'] },
  { id: 'moulvibazar', divisionId: 'Sylhet', bnName: 'মৌলভীবাজার', enName: 'Moulvibazar', aliases: ['moulvibazar'] },

  // Rangpur Division (8)
  { id: 'rangpur', divisionId: 'Rangpur', bnName: 'রংপুর', enName: 'Rangpur', aliases: ['rangpur'] },
  { id: 'dinajpur', divisionId: 'Rangpur', bnName: 'দিনাজপুর', enName: 'Dinajpur', aliases: ['dinajpur'] },
  { id: 'kurigram', divisionId: 'Rangpur', bnName: 'কুড়িগ্রাম', enName: 'Kurigram', aliases: ['kurigram'] },
  { id: 'gaibandha', divisionId: 'Rangpur', bnName: 'গাইবান্ধা', enName: 'Gaibandha', aliases: ['gaibandha'] },
  { id: 'lalmonirhat', divisionId: 'Rangpur', bnName: 'লালমনিরহাট', enName: 'Lalmonirhat', aliases: ['lalmonirhat'] },
  { id: 'nilphamari', divisionId: 'Rangpur', bnName: 'নীলফামারী', enName: 'Nilphamari', aliases: ['nilphamari'] },
  { id: 'panchagarh', divisionId: 'Rangpur', bnName: 'পঞ্চগড়', enName: 'Panchagarh', aliases: ['panchagarh'] },
  { id: 'thakurgaon', divisionId: 'Rangpur', bnName: 'ঠাকুরগাঁও', enName: 'Thakurgaon', aliases: ['thakurgaon'] },

  // Mymensingh Division (4)
  { id: 'mymensingh', divisionId: 'Mymensingh', bnName: 'ময়মনসিংহ', enName: 'Mymensingh', aliases: ['mymensingh'] },
  { id: 'jamalpur', divisionId: 'Mymensingh', bnName: 'জামালপুর', enName: 'Jamalpur', aliases: ['jamalpur'] },
  { id: 'netrokona', divisionId: 'Mymensingh', bnName: 'নেত্রকোণা', enName: 'Netrokona', aliases: ['netrokona', 'netrakona'] },
  { id: 'sherpur', divisionId: 'Mymensingh', bnName: 'শেরপুর', enName: 'Sherpur', aliases: ['sherpur'] },
];

const ALIAS_TO_DISTRICT = new Map<string, BdDistrictDef>();
for (const d of BD_DISTRICTS) {
  ALIAS_TO_DISTRICT.set(d.id.toLowerCase(), d);
  for (const a of d.aliases) {
    ALIAS_TO_DISTRICT.set(a.toLowerCase(), d);
  }
}

export function findBdDistrict(key: string): BdDistrictDef | undefined {
  return ALIAS_TO_DISTRICT.get(key.trim().toLowerCase());
}

export function getDivisionBnName(divisionId: string): string {
  const found = BD_DIVISIONS.find((d) => d.id.toLowerCase() === divisionId.toLowerCase());
  return found ? found.bnName : 'অন্যান্য বিভাগ';
}

export interface SqlCssPalette {
  base: string;
  deep: string;
  fold: string;
  shadowTint: string;
  badgeBg: string;
  badgeText: string;
}

/**
 * Generates a unique, non-repeating programmatic CSS HSL palette per file index
 * using Golden Angle hue distribution (starting at 24deg orange like IMG_20261210_220952.jpg).
 * Pure CSS colors ensure zero layout thrashing and instant 60fps rendering.
 */
export function getUniqueSqlCssPalette(index: number): SqlCssPalette {
  const hue = Math.round((index * 137.508 + 24) % 360);
  const isBrightRange = hue >= 45 && hue <= 185;
  const sat = isBrightRange ? 76 : 86;
  const light = isBrightRange ? 36 : 45;
  const deepLight = Math.max(22, light - 11);
  const foldLight = Math.min(72, light + 16);

  return {
    base: `hsl(${hue}, ${sat}%, ${light}%)`,
    deep: `hsl(${hue}, ${Math.min(95, sat + 4)}%, ${deepLight}%)`,
    fold: `hsl(${hue}, ${sat}%, ${foldLight}%)`,
    shadowTint: `hsla(${hue}, ${sat}%, ${deepLight}%, 0.24)`,
    badgeBg: `hsla(${hue}, ${sat}%, 95%, 1)`,
    badgeText: `hsl(${hue}, ${sat}%, ${Math.max(24, deepLight - 4)}%)`,
  };
}
