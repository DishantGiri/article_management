import { doubleMetaphone } from "double-metaphone";

const MAX_WORD_CACHE = 4096;
const wordPhoneticCache = new Map<string, string[]>();

/**
 * Extracts normalized lowercase alphabetic/alphanumeric word tokens (>= 3 chars)
 * suitable for phonetic encoding. Splits camelCase and punctuation cleanly.
 */
export function extractPhoneticWords(text: string | null | undefined): string[] {
  if (!text) return [];
  const normalized = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([a-zA-Z])(\d)/g, "$1 $2")
    .replace(/(\d)([a-zA-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) return [];
  return normalized.split(" ").filter((w) => w.length >= 3);
}

/**
 * Computes deduplicated Double Metaphone phonetic codes for a single word.
 * Uses a bounded in-memory cache for fast repeated list filtering.
 */
export function getWordPhonetics(word: string): string[] {
  const clean = word.toLowerCase().replace(/[^a-z]/g, "");
  if (clean.length < 3) return [];

  const hit = wordPhoneticCache.get(clean);
  if (hit) return hit;

  const [primary, secondary] = doubleMetaphone(clean);
  const codes: string[] = [];
  if (primary) codes.push(primary);
  if (secondary && secondary !== primary) codes.push(secondary);

  if (wordPhoneticCache.size >= MAX_WORD_CACHE) {
    wordPhoneticCache.clear();
  }
  wordPhoneticCache.set(clean, codes);
  return codes;
}

/**
 * Computes unique Double Metaphone phonetic codes for a full phrase or field.
 * Also encodes concatenated multi-word phrases (2-4 words) so spaced vs unspaced
 * brand names (e.g. "Ultra Zoom" vs "UltraZoom" / "Altrazum") match phonetically.
 */
export function getTextPhoneticCodes(text: string | null | undefined): string[] {
  const words = extractPhoneticWords(text);
  if (words.length === 0) return [];

  const codeSet = new Set<string>();
  for (const w of words) {
    for (const code of getWordPhonetics(w)) {
      codeSet.add(code);
    }
  }

  if (words.length >= 2 && words.length <= 4) {
    for (const code of getWordPhonetics(words.join(""))) {
      codeSet.add(code);
    }
  }

  return Array.from(codeSet);
}

/**
 * Builds a space-separated phonetic key string across multiple fields
 * for indexing into Elasticsearch (`phoneticKeys` field).
 */
export function buildPhoneticKeyString(fields: Array<string | null | undefined>): string {
  const codeSet = new Set<string>();
  for (const field of fields) {
    if (!field) continue;
    for (const code of getTextPhoneticCodes(field)) {
      codeSet.add(code);
    }
  }
  return Array.from(codeSet).join(" ");
}

/**
 * Checks whether a query's phonetic word groups match a set of indexed phonetic codes.
 * Requires every query word (>= 3 chars) to match either an exact code or code prefix.
 */
export function matchPhoneticCodeGroups(
  targetCodes: string[],
  queryWordCodeGroups: string[][],
  allowPrefix = true
): boolean {
  if (targetCodes.length === 0 || queryWordCodeGroups.length === 0) return false;

  const targetSet = new Set(targetCodes);

  return queryWordCodeGroups.every((qCodes) =>
    qCodes.some((qc) => {
      if (targetSet.has(qc)) return true;
      if (allowPrefix && qc.length >= 3) {
        return targetCodes.some((tc) => tc.startsWith(qc));
      }
      return false;
    })
  );
}

/**
 * Scores how well a target string phonetically matches a search query (0 = no match, 55-72 = match).
 * Ranked below exact/prefix matches (85-100) so spelling matches always stay prioritized.
 */
export function phoneticScore(rawTarget: string | null | undefined, rawQuery: string): number {
  if (!rawTarget || !rawQuery) return 0;

  const qWords = extractPhoneticWords(rawQuery);
  if (qWords.length === 0) return 0;

  const targetCodes = getTextPhoneticCodes(rawTarget);
  if (targetCodes.length === 0) return 0;

  const targetSet = new Set(targetCodes);
  const queryCodeGroups = qWords.map((w) => getWordPhonetics(w)).filter((g) => g.length > 0);
  if (queryCodeGroups.length === 0) return 0;

  // 1. Check exact phonetic match for all query words
  let allExact = true;
  let allPrefixOrExact = true;

  for (let i = 0; i < queryCodeGroups.length; i++) {
    const qCodes = queryCodeGroups[i];
    const qWordLen = qWords[i].length;
    const hasExact = qCodes.some((qc) => targetSet.has(qc));
    if (hasExact) continue;

    allExact = false;
    const hasPrefix =
      qWordLen >= 4 &&
      qCodes.some((qc) => qc.length >= 3 && targetCodes.some((tc) => tc.startsWith(qc)));

    if (!hasPrefix) {
      allPrefixOrExact = false;
      break;
    }
  }

  if (allExact) return 68;
  if (allPrefixOrExact) return 56;

  // 2. Check compound / joined multi-word phonetic match (e.g., "ultra zoom" vs "Altrazum")
  if (qWords.length >= 2 && qWords.length <= 4) {
    const joinedCodes = getWordPhonetics(qWords.join(""));
    if (joinedCodes.some((qc) => targetSet.has(qc))) {
      return 64;
    }
  }

  return 0;
}
