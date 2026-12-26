import type {
  CatalogueItem,
  Exam,
  Language,
  Profession,
  ProfessionCategory,
  Region,
  RegionCatalogue,
} from '@/features/onboarding/api/contract';

/**
 * Development-only catalogue for the onboarding mock. Never bundled in production (see
 * api/index.ts). Values follow the design file; the backend owns the real lists.
 */

/** The 193 UN member states plus the two observer states: "Search 195 countries". */
// prettier-ignore
export const COUNTRY_CODES = [
  'AF', 'AL', 'DZ', 'AD', 'AO', 'AG', 'AR', 'AM', 'AU', 'AT', 'AZ', 'BS', 'BH', 'BD', 'BB', 'BY',
  'BE', 'BZ', 'BJ', 'BT', 'BO', 'BA', 'BW', 'BR', 'BN', 'BG', 'BF', 'BI', 'CV', 'KH', 'CM', 'CA',
  'CF', 'TD', 'CL', 'CN', 'CO', 'KM', 'CG', 'CD', 'CR', 'CI', 'HR', 'CU', 'CY', 'CZ', 'DK', 'DJ',
  'DM', 'DO', 'EC', 'EG', 'SV', 'GQ', 'ER', 'EE', 'SZ', 'ET', 'FJ', 'FI', 'FR', 'GA', 'GM', 'GE',
  'DE', 'GH', 'GR', 'GD', 'GT', 'GN', 'GW', 'GY', 'HT', 'HN', 'HU', 'IS', 'IN', 'ID', 'IR', 'IQ',
  'IE', 'IL', 'IT', 'JM', 'JP', 'JO', 'KZ', 'KE', 'KI', 'KW', 'KG', 'LA', 'LV', 'LB', 'LS', 'LR',
  'LY', 'LI', 'LT', 'LU', 'MG', 'MW', 'MY', 'MV', 'ML', 'MT', 'MH', 'MR', 'MU', 'MX', 'FM', 'MD',
  'MC', 'MN', 'ME', 'MA', 'MZ', 'MM', 'NA', 'NR', 'NP', 'NL', 'NZ', 'NI', 'NE', 'NG', 'KP', 'MK',
  'NO', 'OM', 'PK', 'PW', 'PA', 'PG', 'PY', 'PE', 'PH', 'PL', 'PT', 'QA', 'RO', 'RU', 'RW', 'KN',
  'LC', 'VC', 'WS', 'SM', 'ST', 'SA', 'SN', 'RS', 'SC', 'SL', 'SG', 'SK', 'SI', 'SB', 'SO', 'ZA',
  'KR', 'SS', 'ES', 'LK', 'SD', 'SR', 'SE', 'CH', 'SY', 'TJ', 'TZ', 'TH', 'TL', 'TG', 'TO', 'TT',
  'TN', 'TR', 'TM', 'TV', 'UG', 'UA', 'AE', 'GB', 'US', 'UY', 'UZ', 'VU', 'VA', 'VE', 'VN', 'YE',
  'ZM', 'ZW', 'PS',
] as const;

/** Short names used in tight places ("UK", "US", "GH"); everything else uses the ISO code. */
export const COUNTRY_SHORT_NAMES: Record<string, string> = { GB: 'UK' };

const single = (id: string, name: string, timezone: string): Region => ({
  id,
  name,
  timezones: [{ id: timezone, name }],
});

const regions = (timezone: string, names: readonly string[]): Region[] =>
  names.map((name) => single(name.toLowerCase().replace(/[^a-z]+/g, '-'), name, timezone));

const US_EASTERN = { id: 'America/New_York', name: 'Eastern time' };
const US_CENTRAL = { id: 'America/Chicago', name: 'Central time' };
const US_MOUNTAIN = { id: 'America/Denver', name: 'Mountain time' };
const US_PACIFIC = { id: 'America/Los_Angeles', name: 'Pacific time' };

const usState = (name: string, ...timezones: Region['timezones'][number][]): Region => ({
  id: name.toLowerCase().replace(/[^a-z]+/g, '-'),
  name,
  timezones,
});

export const REGION_CATALOGUES: Record<string, RegionCatalogue> = {
  GB: {
    kind: 'region',
    regions: regions('Europe/London', [
      'London',
      'South East',
      'East of England',
      'North West',
      'Scotland',
      'Wales',
      'Northern Ireland',
      'South West',
      'East Midlands',
      'West Midlands',
      'North East',
      'Yorkshire and the Humber',
    ]),
  },
  US: {
    kind: 'state',
    regions: [
      usState('New York', US_EASTERN),
      usState('Florida', US_EASTERN, { id: 'America/Chicago', name: 'Central time (Panhandle)' }),
      usState('California', US_PACIFIC),
      usState('Texas', US_CENTRAL),
      usState('Illinois', US_CENTRAL),
      usState('Pennsylvania', US_EASTERN),
      usState('Massachusetts', US_EASTERN),
      usState('Georgia', US_EASTERN),
      usState('Washington', US_PACIFIC),
      usState('Colorado', US_MOUNTAIN),
      usState('Arizona', { id: 'America/Phoenix', name: 'Mountain time (no DST)' }),
      usState('Michigan', US_EASTERN),
      usState('Ohio', US_EASTERN),
      usState('North Carolina', US_EASTERN),
      usState('New Jersey', US_EASTERN),
      usState('Maryland', US_EASTERN),
      usState('Minnesota', US_CENTRAL),
      usState('Tennessee', US_CENTRAL, US_EASTERN),
    ],
  },
  IE: {
    kind: 'region',
    regions: regions('Europe/Dublin', ['Dublin', 'Cork', 'Galway', 'Limerick', 'Waterford']),
  },
  CA: {
    kind: 'region',
    regions: [
      single('ontario', 'Ontario', 'America/Toronto'),
      single('quebec', 'Quebec', 'America/Toronto'),
      single('british-columbia', 'British Columbia', 'America/Vancouver'),
      single('alberta', 'Alberta', 'America/Edmonton'),
      single('manitoba', 'Manitoba', 'America/Winnipeg'),
      single('nova-scotia', 'Nova Scotia', 'America/Halifax'),
    ],
  },
  AU: {
    kind: 'state',
    regions: [
      single('new-south-wales', 'New South Wales', 'Australia/Sydney'),
      single('victoria', 'Victoria', 'Australia/Melbourne'),
      single('queensland', 'Queensland', 'Australia/Brisbane'),
      single('western-australia', 'Western Australia', 'Australia/Perth'),
      single('south-australia', 'South Australia', 'Australia/Adelaide'),
    ],
  },
  NZ: {
    kind: 'region',
    regions: regions('Pacific/Auckland', ['Auckland', 'Wellington', 'Canterbury', 'Otago']),
  },
  NG: {
    kind: 'state',
    regions: regions('Africa/Lagos', ['Lagos', 'Abuja (FCT)', 'Rivers', 'Oyo', 'Kano', 'Enugu']),
  },
  IN: {
    kind: 'state',
    regions: regions('Asia/Kolkata', [
      'Maharashtra',
      'Delhi',
      'Karnataka',
      'Tamil Nadu',
      'Kerala',
      'West Bengal',
    ]),
  },
  ZA: {
    kind: 'region',
    regions: regions('Africa/Johannesburg', [
      'Gauteng',
      'Western Cape',
      'KwaZulu-Natal',
      'Eastern Cape',
    ]),
  },
  GH: {
    kind: 'region',
    regions: regions('Africa/Accra', [
      'Greater Accra',
      'Ashanti',
      'Northern',
      'Western',
      'Central',
      'Volta',
    ]),
  },
};

/** Countries without a detailed catalogue get one region named after the country. */
// prettier-ignore
export const FALLBACK_TIMEZONES: Record<string, string> = {
  FR: 'Europe/Paris', DE: 'Europe/Berlin', ES: 'Europe/Madrid', IT: 'Europe/Rome', NL: 'Europe/Amsterdam',
  PT: 'Europe/Lisbon', PK: 'Asia/Karachi', AE: 'Asia/Dubai', SA: 'Asia/Riyadh', EG: 'Africa/Cairo',
  KE: 'Africa/Nairobi', SG: 'Asia/Singapore', MY: 'Asia/Kuala_Lumpur', PH: 'Asia/Manila', CN: 'Asia/Shanghai',
  JP: 'Asia/Tokyo', BR: 'America/Sao_Paulo', MX: 'America/Mexico_City', AR: 'America/Argentina/Buenos_Aires',
};

export const PROFESSION_CATEGORIES: readonly ProfessionCategory[] = [
  { id: 'health', label: 'Medical' },
  { id: 'tech', label: 'Tech' },
  { id: 'art', label: 'Art' },
  { id: 'law', label: 'Law' },
  { id: 'business-and-finance', label: 'Business & finance' },
  { id: 'engineering', label: 'Engineering' },
  { id: 'education', label: 'Education' },
];

type MockProfession = Profession & { popular: boolean };

/** In catalogue order; within a category, popular professions are listed first. */
// prettier-ignore
export const PROFESSIONS: readonly MockProfession[] = [
  { id: 'medical-doctor', label: 'Medical doctor', categoryId: 'health', popular: true },
  { id: 'nurse-midwife', label: 'Nurse or midwife', categoryId: 'health', popular: true },
  { id: 'pharmacist', label: 'Pharmacist', categoryId: 'health', popular: true },
  { id: 'software-engineer', label: 'Software engineer', categoryId: 'tech', popular: true },
  { id: 'data-analyst', label: 'Data analyst or scientist', categoryId: 'tech', popular: true },
  { id: 'accountant', label: 'Accountant', categoryId: 'business-and-finance', popular: true },
  { id: 'lawyer', label: 'Lawyer or solicitor', categoryId: 'law', popular: true },
  { id: 'engineer', label: 'Civil or mechanical engineer', categoryId: 'engineering', popular: true },
  { id: 'teacher', label: 'Teacher or lecturer', categoryId: 'education', popular: true },
  { id: 'software-tester', label: 'Software tester (QA)', categoryId: 'tech', popular: false },
  { id: 'software-pm', label: 'Software product manager', categoryId: 'tech', popular: false },
  { id: 'resident', label: 'Resident (PGY-1 to PGY-2)', categoryId: 'health', popular: false },
  { id: 'medical-student', label: 'Medical student', categoryId: 'health', popular: false },
  { id: 'dentist', label: 'Dentist', categoryId: 'health', popular: true },
  { id: 'physiotherapist', label: 'Physiotherapist', categoryId: 'health', popular: true },
  { id: 'paramedic', label: 'Paramedic', categoryId: 'health', popular: true },
  { id: 'architect', label: 'Architect', categoryId: 'engineering', popular: false },
  { id: 'financial-analyst', label: 'Financial analyst', categoryId: 'business-and-finance', popular: false },
  { id: 'radiographer', label: 'Radiographer', categoryId: 'health', popular: true },
  { id: 'product-designer', label: 'Product designer (UX/UI)', categoryId: 'tech', popular: true },
  { id: 'product-manager', label: 'Product manager', categoryId: 'tech', popular: true },
  { id: 'cyber-security-analyst', label: 'Cyber security analyst', categoryId: 'tech', popular: true },
  { id: 'it-support-specialist', label: 'IT support specialist', categoryId: 'tech', popular: true },
  { id: 'devops-engineer', label: 'DevOps or cloud engineer', categoryId: 'tech', popular: true },
  { id: 'graphic-designer', label: 'Graphic designer', categoryId: 'art', popular: true },
  { id: 'illustrator', label: 'Illustrator or fine artist', categoryId: 'art', popular: true },
  { id: 'photographer', label: 'Photographer', categoryId: 'art', popular: true },
  { id: 'musician', label: 'Musician', categoryId: 'art', popular: true },
  { id: 'actor', label: 'Actor or performer', categoryId: 'art', popular: true },
];

export const EDUCATION_LEVELS: readonly CatalogueItem[] = [
  {
    id: 'secondary',
    label: 'Secondary school',
    meta: 'GCSE, WASSCE or equivalent',
    shortLabel: 'Secondary school',
  },
  { id: 'a-level', label: 'A level or high school diploma', shortLabel: 'A level' },
  { id: 'diploma', label: 'Diploma or certificate', shortLabel: 'Diploma' },
  { id: 'bachelors', label: 'Bachelor’s degree', shortLabel: 'Bachelor’s degree' },
  {
    id: 'postgraduate',
    label: 'Postgraduate degree (Master’s or equivalent)',
    shortLabel: 'Postgraduate degree',
  },
  { id: 'doctorate', label: 'Doctorate', meta: 'PhD, MD, DPhil', shortLabel: 'Doctorate' },
  {
    id: 'professional',
    label: 'Professional qualification',
    meta: 'ACCA, Bar, chartered',
    shortLabel: 'Professional qualification',
  },
];

const exams = (country: string, names: readonly string[]): Exam[] =>
  names.map((name) => ({
    id: `${country.toLowerCase()}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name,
    country,
  }));

export const EXAMS: readonly Exam[] = [
  ...exams('GB', [
    'Final FRCA',
    'Primary FRCA',
    'FFICM Final',
    'MRCP (UK) Part 1',
    'MRCP (UK) Part 2 Written',
    'MRCS Part A',
    'MRCOG Part 1',
    'MRCGP AKT',
    'PLAB 1',
    'PLAB 2',
    'ACCA Strategic Professional',
    'SQE1',
  ]),
  ...exams('US', [
    'USMLE Step 1',
    'USMLE Step 2 CK',
    'USMLE Step 3',
    'NCLEX-RN',
    'MCAT',
    'Uniform Bar Exam',
    'CPA',
  ]),
  ...exams('IE', ['MRCPI Part 1', 'MRCSI Part A']),
  ...exams('CA', ['MCCQE Part I', 'NAC Examination']),
  ...exams('AU', ['AMC CAT MCQ', 'AMC Clinical']),
  ...exams('NZ', ['NZREX Clinical']),
  ...exams('NG', ['MDCN Assessment', 'WACS Part 1', 'NMCN Licensure']),
  ...exams('IN', ['NEET PG', 'FMGE']),
  ...exams('ZA', ['HPCSA Board Exam']),
  ...exams('GH', ['MDC Licensing Exam', 'GCPS Membership']),
];

export const LANGUAGES: readonly Language[] = [
  { code: 'en', name: 'English' },
  { code: 'fr', name: 'French' },
  { code: 'es', name: 'Spanish' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'de', name: 'German' },
  { code: 'ar', name: 'Arabic' },
  { code: 'hi', name: 'Hindi' },
  { code: 'ur', name: 'Urdu' },
  { code: 'bn', name: 'Bengali' },
  { code: 'zh', name: 'Mandarin Chinese' },
  { code: 'yo', name: 'Yoruba' },
  { code: 'ig', name: 'Igbo' },
  { code: 'ha', name: 'Hausa' },
  { code: 'tw', name: 'Twi' },
  { code: 'sw', name: 'Swahili' },
];
