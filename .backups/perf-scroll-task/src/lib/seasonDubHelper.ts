import { getClientLanguageSpec, sortClientDubCategories } from '../services/animeProvider.js';
import { extractTitleMetadata } from './animeMatch';

const CATEGORY_TO_CANONICAL_LANG: Record<string, string> = {
  sub: 'japanese',
  englishDub: 'english',
  hindiDub: 'hindi',
  koreanDub: 'korean',
  tamilDub: 'tamil',
  teluguDub: 'telugu',
  malayalamDub: 'malayalam',
  kannadaDub: 'kannada',
  bengaliDub: 'bengali',
  marathiDub: 'marathi',
  spanishDub: 'spanish',
  portugueseDub: 'portuguese',
  frenchDub: 'french',
  germanDub: 'german',
  italianDub: 'italian',
  russianDub: 'russian',
  arabicDub: 'arabic',
  indonesianDub: 'indonesian',
  thaiDub: 'thai',
  vietnameseDub: 'vietnamese',
  multiAudio: 'multi',
  multiDub: 'multi',
};

export function categoryToCanonicalLang(category: string): string {
  if (!category) return 'unknown';
  if (CATEGORY_TO_CANONICAL_LANG[category]) {
    return CATEGORY_TO_CANONICAL_LANG[category];
  }
  const spec = getClientLanguageSpec(category);
  return spec?.lang || category.replace(/Dub$/i, '').toLowerCase() || 'unknown';
}

export function multiAudioServerSupportsLang(server: any, targetLang: string): boolean {
  if (!server || !targetLang || targetLang === 'unknown' || targetLang === 'multi') return false;
  const normTarget = targetLang.toLowerCase().trim();
  const langs: string[] = Array.isArray(server.audioLanguages) ? server.audioLanguages : [];
  if (langs.length > 0) {
    for (const rawL of langs) {
      const spec = getClientLanguageSpec(String(rawL || ''));
      const low = String(rawL || '').toLowerCase().trim();
      if (spec?.lang === normTarget || low === normTarget) {
        return true;
      }
      if (normTarget === 'bengali' && (low === 'bangla' || low === 'bn' || low === 'ben')) return true;
      if (normTarget === 'hindi' && (low === 'hi' || low === 'hin')) return true;
      if (normTarget === 'english' && (low === 'en' || low === 'eng')) return true;
    }
  }
  const labelText = [server.audioLabel, server.language, server.name]
    .filter((v) => typeof v === 'string')
    .join(' ')
    .toLowerCase();
  if (!labelText) return false;
  if (normTarget === 'bengali') return /\b(bengali|bangla)\b/i.test(labelText);
  return new RegExp(`\\b${normTarget.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(labelText);
}

/**
 * Derive a reliable canonical season number (>= 1) on the client from explicit route/anime hints,
 * anime titles, and the Watch Order / seasons relation list so backend queries never default a sequel to Season 1.
 */
export function deriveClientSeasonNumber(input: {
  explicitSeason?: number | string | null;
  titles?: Array<string | null | undefined>;
  seasons?: any[];
  currentId?: string | number | null;
  currentAnilistId?: number | null;
  currentMalId?: number | null;
  currentFormat?: string | null;
}): number | undefined {
  if (input.explicitSeason !== undefined && input.explicitSeason !== null) {
    const n = Number(input.explicitSeason);
    if (Number.isFinite(n) && n >= 1 && n <= 50) {
      return Math.trunc(n);
    }
  }

  let bestFromTitle = 1;
  for (const t of input.titles || []) {
    if (typeof t !== 'string' || !t.trim()) continue;
    const meta = extractTitleMetadata(t);
    const extracted = meta.season && meta.season >= 1 && meta.season <= 30 ? meta.season : 1;
    if (extracted > bestFromTitle) {
      bestFromTitle = extracted;
    }
  }
  if (bestFromTitle > 1) {
    return bestFromTitle;
  }

  const fmtUpper = String(input.currentFormat || '').trim().toUpperCase();
  if (fmtUpper.includes('MOVIE')) return 1;

  const list = Array.isArray(input.seasons) ? input.seasons : [];
  if (list.length > 0) {
    const curIdStr = input.currentId ? String(input.currentId).trim() : '';
    const tvSeriesOnly = list.filter((s: any) => {
      if (!s || typeof s !== 'object') return false;
      const fmt = String(s.format || s.type || '').toUpperCase();
      if (fmt === 'MOVIE' || fmt === 'SPECIAL' || fmt === 'MUSIC' || fmt === 'OVA') return false;
      const rel = String(s.relationType || s.relation || '').toUpperCase();
      if (rel === 'SIDE_STORY' || rel === 'SPIN_OFF' || rel === 'ALTERNATIVE' || rel === 'SUMMARY') return false;
      return true;
    });

    const curIdx = tvSeriesOnly.findIndex((s: any) => {
      if (s.isCurrentViewing === true) return true;
      if (input.currentAnilistId && Number(s.anilistId ?? s.al_id ?? s.id) === Number(input.currentAnilistId)) return true;
      if (input.currentMalId && Number(s.malId ?? s.mal_id) === Number(input.currentMalId)) return true;
      if (curIdStr && String(s.id || '').trim() === curIdStr) return true;
      return false;
    });

    const prequelEntries = tvSeriesOnly.filter(
      (s: any) => String(s.relationType || s.relation || '').toUpperCase() === 'PREQUEL'
    );

    if (curIdx > 0) {
      return Math.min(50, curIdx + 1);
    }
    if (curIdx === 0 && prequelEntries.length === 0) {
      return 1;
    }

    if (prequelEntries.length > 0) {
      return Math.min(50, prequelEntries.length + 1);
    }
  }

  return undefined;
}

export interface ValidSeasonOption {
  targetId: string;
  anilistId?: number;
  malId?: number;
  title: string;
  format?: string;
  type?: string;
  episodes?: number;
  poster?: string;
  banner?: string;
  year?: number;
  seasonNumber: number;
  label: string;
}

const EXCLUDED_SEASON_FORMATS = new Set([
  'MOVIE',
  'SPECIAL',
  'OVA',
  'MUSIC',
  'MANGA',
  'NOVEL',
  'ONE_SHOT',
]);

const EXCLUDED_SEASON_RELATIONS = new Set([
  'SIDE_STORY',
  'SPIN_OFF',
  'ALTERNATIVE',
  'SUMMARY',
  'CHARACTER',
  'ADAPTATION',
  'COMPILATION',
  'CONTAINS',
  'OTHER',
]);

function toPositiveIdNum(val: unknown): number | undefined {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : undefined;
}

function isPlaceholderSeasonTitle(title: unknown): boolean {
  const s = String(title || '').trim().toLowerCase();
  return (
    !s ||
    s === 'related entry' ||
    s === 'unknown' ||
    s === 'loading...' ||
    s === 'loading anime...' ||
    /^anime\s*#?\s*\d+$/i.test(s)
  );
}

/**
 * Builds an ordered, deduplicated list of valid TV/series seasons for the compact
 * in-page Season Selector inside Watch's Episodes panel. Excludes Movies, OVAs,
 * Specials, and non-mainline Spin-Off/Side-Story relations.
 */
export function buildValidSeasonList(
  currentAnime: any,
  seasons: any[],
  routeId?: string | null
): ValidSeasonOption[] {
  const curFmt = String(currentAnime?.format || currentAnime?.type || '').trim().toUpperCase();
  if (EXCLUDED_SEASON_FORMATS.has(curFmt)) {
    return [];
  }

  interface InternalSeasonCandidate extends ValidSeasonOption {
    relRank: number;
    sortOrderTitleSeason: number;
  }

  const normalizedMap = new Map<string, InternalSeasonCandidate>();
  const seenMalIds = new Set<number>();
  const seenAlIds = new Set<number>();
  const seenTitles = new Set<string>();

  const registerEntry = (raw: any, isCurrentBase: boolean) => {
    if (!raw || typeof raw !== 'object') return;
    const fmt = String(raw.format || raw.type || '').trim().toUpperCase();
    if (fmt && EXCLUDED_SEASON_FORMATS.has(fmt)) return;
    const rel = String(raw.relationType || raw.relation || '').trim().toUpperCase();
    if (!isCurrentBase && rel && EXCLUDED_SEASON_RELATIONS.has(rel)) return;

    const title = String(raw.title || raw.englishTitle || raw.romajiTitle || '').trim();
    if (isPlaceholderSeasonTitle(title)) return;
    if (
      !isCurrentBase &&
      /\b(?:recaps?|pv|promotional|commercial|cm|trailer|teaser|preview|x\s+mlb|picture\s+drama|manner\s+eizou)\b/i.test(title)
    ) {
      return;
    }
    const status = String(raw.status || '').trim().toUpperCase();
    if (!isCurrentBase && status === 'NOT_YET_RELEASED') return;

    const alId = toPositiveIdNum(raw.anilistId ?? raw.al_id ?? (/^\d+$/.test(String(raw.id || '')) && raw.source !== 'anivault-mal' ? raw.id : undefined));
    const malId = toPositiveIdNum(raw.malId ?? raw.mal_id);
    const targetId = String(alId || raw.id || malId || (isCurrentBase ? routeId || '' : '')).trim();
    if (!targetId) return;

    if (alId && seenAlIds.has(alId)) return;
    if (malId && seenMalIds.has(malId)) return;
    const normTitleKey = title.toLowerCase().replace(/[^a-z0-9]+/g, '');
    if (normTitleKey && seenTitles.has(normTitleKey)) return;

    const yearRaw = Number(raw.season_year ?? raw.year ?? raw.releaseYear ?? raw.released);
    const year = Number.isFinite(yearRaw) && yearRaw >= 1960 && yearRaw <= 2100 ? Math.trunc(yearRaw) : undefined;
    const epsRaw = Number(raw.episodes?.eps ?? raw.episodes?.sub ?? raw.episodes ?? raw.totalEpisodes);
    const episodes = Number.isFinite(epsRaw) && epsRaw > 0 ? Math.trunc(epsRaw) : undefined;
    if (!isCurrentBase && (fmt === 'ONA' || fmt === 'TV_SHORT') && episodes !== undefined && episodes <= 3) {
      return;
    }
    if (!isCurrentBase && rel === 'SEQUEL' && !episodes && !year && status !== 'RELEASING' && status !== 'FINISHED') {
      return;
    }

    if (alId) seenAlIds.add(alId);
    if (malId) seenMalIds.add(malId);
    if (normTitleKey) seenTitles.add(normTitleKey);
    const meta = extractTitleMetadata(title);
    const relRank = isCurrentBase
      ? 0
      : rel === 'PREQUEL' || rel === 'PARENT'
      ? -1
      : 1;

    normalizedMap.set(targetId, {
      targetId,
      anilistId: alId,
      malId,
      title,
      format: fmt || 'TV',
      type: String(raw.type || 'TV'),
      episodes,
      poster: typeof raw.poster === 'string' ? raw.poster : undefined,
      banner: typeof raw.banner === 'string' ? raw.banner : undefined,
      year,
      seasonNumber: 1,
      label: 'Season 1',
      relRank,
      sortOrderTitleSeason: meta.season && meta.season >= 1 ? meta.season : 0,
    });
  };

  if (currentAnime) {
    registerEntry(currentAnime, true);
  }
  if (Array.isArray(seasons)) {
    for (const s of seasons) {
      registerEntry(s, false);
    }
  }

  const list = Array.from(normalizedMap.values());
  if (list.length < 2) {
    return [];
  }

  list.sort((a, b) => {
    if (a.year && b.year && a.year !== b.year) {
      return a.year - b.year;
    }
    if (a.relRank !== b.relRank) {
      return a.relRank - b.relRank;
    }
    if (a.sortOrderTitleSeason && b.sortOrderTitleSeason && a.sortOrderTitleSeason !== b.sortOrderTitleSeason) {
      return a.sortOrderTitleSeason - b.sortOrderTitleSeason;
    }
    const idA = a.anilistId || a.malId || Number.MAX_SAFE_INTEGER;
    const idB = b.anilistId || b.malId || Number.MAX_SAFE_INTEGER;
    if (idA !== idB) {
      return idA - idB;
    }
    return a.title.localeCompare(b.title);
  });

  return list.map((item, idx) => ({
    targetId: item.targetId,
    anilistId: item.anilistId,
    malId: item.malId,
    title: item.title,
    format: item.format,
    type: item.type,
    episodes: item.episodes,
    poster: item.poster,
    banner: item.banner,
    year: item.year,
    seasonNumber: idx + 1,
    label: `Season ${idx + 1}`,
  }));
}

export interface LanguageSelectionResult {
  chosen: any | null;
  pool: any[];
  matchedCategory: string | null;
  preferredLangOverride?: string;
  usedAlternateDub: boolean;
  shouldFallbackToSub: boolean;
  subPool: any[];
}

/**
 * Pure server selection resolver shared across Watch page state transitions and verification tests.
 * Ensures:
 *  - Preferred Dub category (e.g., hindiDub, bengaliDub) matches direct category OR Multi-Audio tracks containing that language OR matching embeds.
 *  - Never leaves a dead error if Dub is unavailable in the new season/episode while Sub exists.
 */
export function selectServerForAudioAndCategory(input: {
  categories: Record<string, any[]>;
  audio: 'sub' | 'dub' | 'raw';
  targetCategory: string;
  preferredServerName?: string;
}): LanguageSelectionResult {
  const cats = input.categories || {};
  const prefName = String(input.preferredServerName || '').trim().toLowerCase();
  const pickByNameOrFirst = (list: any[]) => {
    if (!Array.isArray(list) || list.length === 0) return null;
    if (prefName) {
      const exact = list.find((s: any) => String(s?.name || '').trim().toLowerCase() === prefName);
      if (exact) return exact;
    }
    return list[0];
  };

  const embedSubOnly = Array.isArray(cats.embed)
    ? cats.embed.filter(
        (s: any) =>
          s?.type === 'sub' ||
          s?.lang === 'japanese' ||
          (!s?.type && (!s?.lang || s?.lang === 'unknown' || s?.lang === 'japanese'))
      )
    : [];
  const subPool = [
    ...(Array.isArray(cats.sub) ? cats.sub : []),
    ...embedSubOnly,
  ];

  if (input.audio === 'raw') {
    const rawList = Array.isArray(cats.raw) ? cats.raw : [];
    return {
      chosen: pickByNameOrFirst(rawList),
      pool: rawList,
      matchedCategory: rawList.length > 0 ? 'raw' : null,
      usedAlternateDub: false,
      shouldFallbackToSub: false,
      subPool,
    };
  }

  if (input.audio === 'sub' || input.targetCategory === 'sub') {
    const chosen = pickByNameOrFirst(subPool);
    return {
      chosen,
      pool: subPool,
      matchedCategory: chosen ? 'sub' : null,
      usedAlternateDub: false,
      shouldFallbackToSub: false,
      subPool,
    };
  }

  const targetCat = input.targetCategory || 'englishDub';
  const targetLang = categoryToCanonicalLang(targetCat);

  // 1. Direct category match (e.g., cats.hindiDub, cats.bengaliDub, cats.englishDub, cats.multiAudio)
  const directList = Array.isArray(cats[targetCat]) ? cats[targetCat] : [];
  if (directList.length > 0) {
    return {
      chosen: pickByNameOrFirst(directList),
      pool: directList,
      matchedCategory: targetCat,
      preferredLangOverride: targetLang !== 'unknown' ? targetLang : undefined,
      usedAlternateDub: false,
      shouldFallbackToSub: false,
      subPool,
    };
  }

  // 2. Multi-Audio stream carrying the user's desired dub language (e.g., Multi-Audio [Hindi, English, Japanese])
  if (targetLang !== 'unknown' && targetLang !== 'multi') {
    const multiMatching = (Array.isArray(cats.multiAudio) ? cats.multiAudio : []).filter((s: any) =>
      multiAudioServerSupportsLang(s, targetLang)
    );
    if (multiMatching.length > 0) {
      return {
        chosen: pickByNameOrFirst(multiMatching),
        pool: multiMatching,
        matchedCategory: 'multiAudio',
        preferredLangOverride: targetLang,
        usedAlternateDub: false,
        shouldFallbackToSub: false,
        subPool,
      };
    }

    // 3. Embed server explicitly labeled with target language (e.g., Desidub/Hindi iframe)
    const embedMatching = (Array.isArray(cats.embed) ? cats.embed : []).filter((s: any) => {
      const sLang = String(s?.lang || '').toLowerCase().trim();
      return sLang === targetLang || multiAudioServerSupportsLang(s, targetLang);
    });
    if (embedMatching.length > 0) {
      return {
        chosen: pickByNameOrFirst(embedMatching),
        pool: embedMatching,
        matchedCategory: 'embed',
        preferredLangOverride: targetLang,
        usedAlternateDub: false,
        shouldFallbackToSub: false,
        subPool,
      };
    }
  }

  // 4. Fallback to other available Dub categories in this season/episode
  const sortedDubCats = sortClientDubCategories(
    Object.keys(cats).filter(
      (k) => k !== 'sub' && k !== 'raw' && k !== 'embed' && k !== 'hls' && Array.isArray(cats[k]) && cats[k].length > 0
    )
  );
  const dynamicDubFallback = sortedDubCats.flatMap((k: string) => cats[k] || []);
  const embedDubOnly = Array.isArray(cats.embed)
    ? cats.embed.filter(
        (s: any) =>
          s?.type === 'dub' ||
          (Boolean(s?.lang) && s.lang !== 'japanese' && s.lang !== 'unknown')
      )
    : [];
  const dubFallbackPool = dynamicDubFallback.length > 0 ? dynamicDubFallback : embedDubOnly;

  if (dubFallbackPool.length > 0) {
    return {
      chosen: pickByNameOrFirst(dubFallbackPool),
      pool: dubFallbackPool,
      matchedCategory: sortedDubCats[0] || 'embed',
      usedAlternateDub: true,
      shouldFallbackToSub: false,
      subPool,
    };
  }

  // 5. Clean Sub fallback when the current season/episode has zero dubs but valid Sub sources exist
  return {
    chosen: null,
    pool: [],
    matchedCategory: null,
    usedAlternateDub: false,
    shouldFallbackToSub: subPool.length > 0,
    subPool,
  };
}
