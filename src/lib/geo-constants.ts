export interface GeoCountry {
  code: string;
  name: string;
}

export const LATAM_COUNTRIES: GeoCountry[] = [
  { code: "MX", name: "Mexico" },
  { code: "BR", name: "Brazil" },
  { code: "AR", name: "Argentina" },
  { code: "CO", name: "Colombia" },
  { code: "CL", name: "Chile" },
  { code: "PE", name: "Peru" },
  { code: "EC", name: "Ecuador" },
  { code: "VE", name: "Venezuela" },
  { code: "UY", name: "Uruguay" },
  { code: "PY", name: "Paraguay" },
  { code: "BO", name: "Bolivia" },
  { code: "CR", name: "Costa Rica" },
  { code: "PA", name: "Panama" },
  { code: "GT", name: "Guatemala" },
  { code: "HN", name: "Honduras" },
  { code: "SV", name: "El Salvador" },
  { code: "NI", name: "Nicaragua" },
  { code: "DO", name: "Dominican Republic" },
  { code: "CU", name: "Cuba" },
  { code: "HT", name: "Haiti" },
  { code: "JM", name: "Jamaica" },
  { code: "TT", name: "Trinidad and Tobago" },
  { code: "GY", name: "Guyana" },
  { code: "SR", name: "Suriname" },
  { code: "BZ", name: "Belize" },
  { code: "PR", name: "Puerto Rico" },
  { code: "GF", name: "French Guiana" },
];

export const LATAM_CODES = LATAM_COUNTRIES.map((c) => c.code);

export const TIER1_CODES = ["US", "UK", "CA", "AU"];

export const DEFAULT_SITE_COUNTRY_PRESETS = ["EN", "DE", "FR", "ES", "US", "UK", "CA", "AU"];

export const COUNTRY_NAMES: Record<string, string> = {
  EN: "English",
  US: "United States",
  UK: "United Kingdom",
  GB: "United Kingdom",
  CA: "Canada",
  AU: "Australia",
  DE: "Germany",
  FR: "France",
  NZ: "New Zealand",
  IE: "Ireland",
  ES: "Spain",
  IT: "Italy",
  NL: "Netherlands",
  CH: "Switzerland",
  AT: "Austria",
  BE: "Belgium",
  SE: "Sweden",
  NO: "Norway",
  DK: "Denmark",
  FI: "Finland",
  PL: "Poland",
  PT: "Portugal",
  GR: "Greece",
  RO: "Romania",
  CZ: "Czech Republic",
  HU: "Hungary",
  TR: "Turkey",
  AE: "United Arab Emirates",
  SA: "Saudi Arabia",
  QA: "Qatar",
  KW: "Kuwait",
  IL: "Israel",
  IN: "India",
  SG: "Singapore",
  MY: "Malaysia",
  ID: "Indonesia",
  TH: "Thailand",
  VN: "Vietnam",
  PH: "Philippines",
  JP: "Japan",
  KR: "South Korea",
  HK: "Hong Kong",
  TW: "Taiwan",
  ZA: "South Africa",
  EG: "Egypt",
  NG: "Nigeria",
  KE: "Kenya",
  PK: "Pakistan",
  BD: "Bangladesh",
  NP: "Nepal",
  LK: "Sri Lanka",
  GLOBAL: "Worldwide / Global",
  ...Object.fromEntries(LATAM_COUNTRIES.map((c) => [c.code, c.name])),
  // Case-insensitive mapping for full names as well
  ...Object.fromEntries(LATAM_COUNTRIES.map((c) => [c.name.toUpperCase(), c.name])),
};

export function getGeoDisplayName(code: string): string {
  const upper = code.toUpperCase();
  const name = COUNTRY_NAMES[upper];
  if (!name) return code;
  if (name.toUpperCase() === upper) return name;
  return `${code} - ${name}`;
}

export function getCountryFlag(countryCode: string): string {
  return "";
}

/**
 * Parse a site's stored countries (comma/newline/semicolon separated string or string array)
 * into a deduplicated array of uppercase country/language codes (e.g. ["EN", "DE"]).
 */
export function parseSiteCountries(raw?: string | string[] | null): string[] {
  const items = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
    ? raw.split(/[,;\n|]+/)
    : [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    const clean = String(item || "").trim().toUpperCase();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    result.push(clean);
  }
  return result;
}

/**
 * Serialize a list of country/language codes into canonical comma-separated string, or null.
 */
export function serializeSiteCountries(raw?: string | string[] | null): string | null {
  const parsed = parseSiteCountries(raw);
  return parsed.length > 0 ? parsed.join(",") : null;
}

/**
 * Clamp site articlesPerProduct into [1, 20].
 */
export function clampArticlesPerProduct(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(20, Math.floor(n)));
}

