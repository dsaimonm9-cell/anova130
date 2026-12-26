export function hasDistinctPlayableAudioLanguages(tracks: any[]): boolean {
  const languages = new Set(
    (Array.isArray(tracks) ? tracks : [])
      .map((track) => String(track?.lang || track?.language || '').trim().toLowerCase())
      .filter((language) => language && !['und', 'unknown', 'undefined', 'n/a'].includes(language))
  );
  return languages.size >= 2;
}

export function isMultiAudioSourceEligible(source: any, tracks: any[], verifiedSwitchUrls: string[]): boolean {
  const url = String(source?.url || source?.streamUrl || source?.embedUrl || '');
  return Boolean(url && verifiedSwitchUrls.includes(url) && hasDistinctPlayableAudioLanguages(tracks));
}


export function embedInventoryCategory(server: any): 'sub' | 'dub' | 'embed' {
  const category = String(server?.category || '').trim().toLowerCase();
  if (category !== 'embed' && server?.playbackType !== 'iframe') return 'embed';
  const type = String(server?.type || '').trim().toLowerCase();
  const lang = String(server?.lang || server?.language || '').trim().toLowerCase();
  if (type === 'sub' || lang === 'japanese' || lang === 'ja' || lang === 'jpn') return 'sub';
  if (type === 'dub' && lang && !['unknown', 'undefined', 'und', 'n/a'].includes(lang)) return 'dub';
  return 'embed';
}

/** AniFlow multi/audio-track sources stay in Embed until Watch verifies switching. */
export function aniFlowInventoryCategory(source: any): 'sub' | 'dub' | 'embed' {
  const audio = String(source?.audio || '').trim().toLowerCase();
  const type = String(source?.type || '').trim().toLowerCase();
  const tracks = Array.isArray(source?.audioTracks) ? source.audioTracks : [];
  if (audio === 'multi' || type === 'multi' || tracks.length > 1) return 'embed';
  if (audio === 'sub' || type === 'sub') return 'sub';
  if (audio === 'dub' || type === 'dub') return 'dub';
  const track = tracks[0] || {};
  const language = String(track?.lang || track?.language || track?.code || '').trim().toLowerCase();
  if (['ja', 'jpn', 'japanese'].includes(language)) return 'sub';
  if (language && !['und', 'unknown', 'n/a'].includes(language)) return 'dub';
  return 'embed';
}

/** AniFlow omits season on some records; only infer the default season. */
export function aniFlowSeasonMatches(requestedSeason: unknown, sourceSeason: unknown): boolean {
  const requested = Number(requestedSeason) || 0;
  if (requested <= 0) return true;
  const returned = Number(sourceSeason) || 0;
  return returned > 0 ? returned === requested : requested === 1;
}
