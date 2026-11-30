import Fuse from "fuse.js";
import { getTextPhoneticCodes, getWordPhonetics, phoneticScore } from "@/lib/phonetic";

/**
 * Search & Fuzzy + Phonic Matching Library powered by `fuse.js`, `double-metaphone`, & prefix precision.
 *
 * Supports:
 * 1. Exact match (100)
 * 2. Prefix match (95)
 * 3. Word-level prefix match (e.g. "whey" matches "Alpha Whey Protein") (85-90)
 * 4. Multi-token out-of-order matching (e.g. "protein alpha" matches "Alpha Whey Protein") (80-85)
 * 5. Acronym / initials matching for multi-word targets (e.g. "awp" matches "Alpha Whey Protein") (70-75)
 * 6. Phonic / Phonetic matching via Double Metaphone (e.g. "phitspresso" matches "Fitspresso", "fone" matches "Phone") (56-68)
 * 7. Fuse.js fuzzy scoring & typo tolerance for longer queries (5+ chars) (45-80)
 */

/**
 * Calculates the Levenshtein distance between two strings.
 */
export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  let prevRow = Array.from({ length: b.length + 1 }, (_, i) => i);
  let currRow = new Array(b.length + 1);

  for (let i = 0; i < a.length; i++) {
    currRow[0] = i + 1;
    for (let j = 0; j < b.length; j++) {
      const cost = a[i] === b[j] ? 0 : 1;
      currRow[j + 1] = Math.min(
        currRow[j] + 1,
        prevRow[j + 1] + 1,
        prevRow[j] + cost
      );
    }
    const temp = prevRow;
    prevRow = currRow;
    currRow = temp;
  }

  return prevRow[b.length];
}

/**
 * Cleans and normalizes text for robust comparisons.
 */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([a-zA-Z])(\d)/g, "$1 $2")
    .replace(/(\d)([a-zA-Z])/g, "$1 $2")
    .replace(/[_\-\\/.,+&()|[\]{}:;!?'"`~*^%$#@]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Evaluates whether a single target string fuzzy-matches a search query.
 * Returns a score from 0 (no match) to 100 (exact match).
 */
export function fuzzyScore(rawTarget: string | null | undefined, rawQuery: string): number {
  if (!rawQuery || !rawQuery.trim()) return 100;
  if (!rawTarget) return 0;

  const target = normalize(rawTarget);
  const query = normalize(rawQuery);

  if (!target || !query) return 0;

  if (target === query) return 100;
  if (target.startsWith(query)) return 95;

  const queryTokens = query.split(" ").filter(Boolean);
  const targetTokens = target.split(" ").filter(Boolean);

  if (queryTokens.length === 0) return 100;

  const isShortQuery = query.length <= 4;

  // Multi-token query
  if (queryTokens.length > 1) {
    const allTokensMatch = queryTokens.every((qTok) =>
      targetTokens.some((tTok) => {
        if (qTok.length <= 4) {
          return tTok.startsWith(qTok);
        }
        return (
          tTok.includes(qTok) ||
          (Math.abs(tTok.length - qTok.length) <= 1 && levenshteinDistance(tTok, qTok) <= 1)
        );
      })
    );
    if (allTokensMatch) return 85;

    // Multi-token phonic fallback (checks Double Metaphone across words + compound words)
    const phScore = phoneticScore(rawTarget, rawQuery);
    if (phScore > 0) return phScore;

    if (isShortQuery) return 0;

    // Also allow mixed token match (prefix/typo OR phonetic per token)
    const targetPhonetics = getTextPhoneticCodes(rawTarget);
    const mixedMatch = queryTokens.every((qTok) => {
      if (targetTokens.some((tTok) => tTok.startsWith(qTok) || (qTok.length >= 4 && levenshteinDistance(tTok, qTok) <= 1))) {
        return true;
      }
      const qCodes = getWordPhonetics(qTok);
      return qCodes.some((qc) => targetPhonetics.includes(qc));
    });
    if (mixedMatch) return 65;

    // Fallback to Fuse.js for longer multi-word queries
    const fuse = new Fuse([target], {
      includeScore: true,
      ignoreLocation: true,
      threshold: 0.35,
    });
    const res = fuse.search(query);
    if (res.length > 0 && res[0].score !== undefined) {
      return Math.max(45, Math.round((1 - res[0].score) * 80));
    }
    return 0;
  }

  const qTok = queryTokens[0];

  // Word-prefix match
  if (targetTokens.some((tTok) => tTok.startsWith(qTok))) {
    return targetTokens.some((tTok) => tTok === qTok) ? 90 : 85;
  }

  // Acronym / initials match
  if (targetTokens.length >= 2 && qTok.length >= 2 && qTok.length <= targetTokens.length) {
    const initials = targetTokens.map((t) => t[0]).join("");
    if (initials === qTok) return 75;
    if (initials.startsWith(qTok)) return 70;
  }

  // Substring match for 5+ chars
  if (!isShortQuery && target.includes(qTok)) return 75;

  // Phonic / sounds-like match via Double Metaphone (requires >= 3 alpha chars in query word)
  const phScore = phoneticScore(rawTarget, rawQuery);
  if (phScore > 0) return phScore;

  // Short queries (1-4 chars): stop here to prevent non-phonetic false positives
  if (isShortQuery) {
    return 0;
  }

  // Fuse.js typo-tolerant match for longer queries (5+ chars)
  const fuse = new Fuse(targetTokens, {
    includeScore: true,
    ignoreLocation: true,
    threshold: qTok.length <= 6 ? 0.3 : 0.35,
    minMatchCharLength: 3,
  });
  const fuseRes = fuse.search(qTok);
  if (fuseRes.length > 0 && fuseRes[0].score !== undefined && fuseRes[0].score <= 0.35) {
    return Math.max(45, Math.round((1 - fuseRes[0].score) * 75));
  }

  return 0;
}

/**
 * Returns true if the target matches the query according to fuzzy search rules.
 */
export function fuzzyMatch(target: string | null | undefined, query: string, minScore = 40): boolean {
  if (!query || !query.trim()) return true;
  return fuzzyScore(target, query) >= minScore;
}

/**
 * Checks multiple fields of an item and returns true if any field fuzzy-matches the query.
 */
export function fuzzyMatchAny(
  fields: (string | null | undefined)[],
  query: string,
  minScore = 40
): boolean {
  if (!query || !query.trim()) return true;

  const qLower = query.toLowerCase().trim();
  const isShort = qLower.length <= 4;

  if (isShort) {
    for (const field of fields) {
      if (field && fuzzyScore(field, query) >= minScore) {
        return true;
      }
    }
    return false;
  }

  for (const field of fields) {
    if (field && field.toLowerCase().includes(qLower)) {
      return true;
    }
  }

  const cleanFields = fields.filter((f): f is string => Boolean(f && f.trim()));
  if (cleanFields.length === 0) return false;

  const fuse = new Fuse(cleanFields, {
    includeScore: true,
    ignoreLocation: true,
    threshold: 0.35,
    minMatchCharLength: 3,
  });
  if (fuse.search(qLower).length > 0) {
    return true;
  }

  // Check substring, Fuse.js fuzzy match, and Double Metaphone phonic match
  const combined = cleanFields.join(" ");
  return fuzzyScore(combined, query) >= minScore;
}

/**
 * Fuzzy filters and sorts a list of items using Fuse.js + normalized prefix scoring.
 */
export function fuzzyFilter<T>(
  items: T[],
  query: string,
  getFields: (item: T) => (string | null | undefined)[],
  minScore = 40
): T[] {
  if (!query || !query.trim()) return items;

  const trimmed = query.trim();
  const isShort = trimmed.length <= 4;

  // Build searchable records once for Fuse.js indexing
  const indexed = items.map((item) => {
    const fields = getFields(item).filter((f): f is string => Boolean(f && f.trim()));
    return { item, fields, combined: fields.join(" ") };
  });

  if (isShort) {
    const scored: { item: T; score: number }[] = [];
    for (const entry of indexed) {
      let bestScore = 0;
      for (const field of entry.fields) {
        const s = fuzzyScore(field, trimmed);
        if (s > bestScore) bestScore = s;
      }
      if (bestScore >= minScore) {
        scored.push({ item: entry.item, score: bestScore });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.map((s) => s.item);
  }

  const fuse = new Fuse(indexed, {
    keys: ["fields", "combined"],
    includeScore: true,
    ignoreLocation: true,
    threshold: 0.35,
    minMatchCharLength: 3,
  });

  const fuseResults = fuse.search(trimmed);
  const seen = new Set<T>();
  const scored: { item: T; score: number }[] = [];

  for (const r of fuseResults) {
    const s = r.score !== undefined ? Math.round((1 - r.score) * 90) : 60;
    if (s >= minScore && !seen.has(r.item.item)) {
      seen.add(r.item.item);
      scored.push({ item: r.item.item, score: s });
    }
  }

  // Also check substring and Double Metaphone phonic matches that Fuse.js edit distance alone can miss
  const qLower = trimmed.toLowerCase();
  for (const entry of indexed) {
    if (seen.has(entry.item)) continue;
    let bestScore = 0;
    for (const f of entry.fields) {
      if (f.toLowerCase().includes(qLower)) {
        bestScore = Math.max(bestScore, fuzzyScore(f, trimmed));
      } else {
        bestScore = Math.max(bestScore, phoneticScore(f, trimmed));
      }
    }
    if (bestScore === 0) {
      bestScore = phoneticScore(entry.combined, trimmed);
    }
    if (bestScore >= minScore) {
      seen.add(entry.item);
      scored.push({ item: entry.item, score: bestScore });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.item);
}
