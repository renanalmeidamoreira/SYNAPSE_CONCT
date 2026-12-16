// Busca/validação de música e biblioteca do YouTube, compartilhadas entre
// server.ts e api/**. Usa o token OAuth do usuário ou a YOUTUBE_API_KEY
// própria; nunca reaproveita a GEMINI_API_KEY e nunca devolve resultado
// fictício disfarçado de busca real.
import { ApiError, youtubeApiKey } from './security';

export interface MusicResult {
  videoId: string;
  titulo: string;
  canal: string;
  thumbnail: string;
}

/**
 * Busca real no YouTube Data API. Ordem: token OAuth do usuário conectado
 * (youtube.readonly) e, se não houver, a YOUTUBE_API_KEY do servidor.
 * Sem nenhum dos dois — ou se a API falhar — lança erro honesto: NUNCA
 * devolve catálogo curado disfarçado de resultado da busca (regra de
 * confiança: nada fictício). Resultado vazio da API volta vazio.
 */
export async function searchMusic(
  query: string,
  oauthToken?: string | null
): Promise<{ results: MusicResult[]; isFallback: false }> {
  const ytKey = youtubeApiKey();
  if (!oauthToken && !ytKey) {
    throw new ApiError(
      503,
      'CONFIG_ERROR',
      'Busca do YouTube indisponível: conecte sua conta do YouTube no player ou configure a YOUTUBE_API_KEY no servidor.'
    );
  }
  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoEmbeddable: 'true',
    videoCategoryId: '10',
    maxResults: '10',
    q: query,
  });
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (oauthToken) {
    headers.Authorization = `Bearer ${oauthToken}`;
  } else {
    params.set('key', ytKey as string);
  }
  let ytRes: Response;
  try {
    ytRes = await fetch(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`, {
      headers,
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new ApiError(502, 'YOUTUBE_API_ERROR', 'Não foi possível falar com o YouTube agora. Tente novamente.');
  }
  const ytData: any = await ytRes.json().catch(() => ({}));
  if (!ytRes.ok) {
    if (ytRes.status === 401) {
      throw new ApiError(401, 'AUTH_EXPIRED', 'Sua sessão do YouTube expirou. Reconecte o YouTube no player.');
    }
    if (ytRes.status === 403) {
      throw new ApiError(
        403,
        'FORBIDDEN_SCOPE',
        'O YouTube recusou a busca (permissão ou cota). Reconecte o YouTube concedendo a permissão, ou tente mais tarde.'
      );
    }
    throw new ApiError(502, 'YOUTUBE_API_ERROR', 'O YouTube recusou a busca agora. Tente novamente.');
  }
  const results: MusicResult[] = (Array.isArray(ytData.items) ? ytData.items : [])
    .map((item: any) => ({
      videoId: item.id?.videoId,
      titulo: item.snippet?.title || 'Faixa de Estudo',
      canal: item.snippet?.channelTitle || 'YouTube',
      thumbnail:
        item.snippet?.thumbnails?.medium?.url ||
        item.snippet?.thumbnails?.default?.url ||
        `https://i.ytimg.com/vi/${item.id?.videoId}/hqdefault.jpg`,
    }))
    .filter((x: MusicResult) => Boolean(x.videoId));
  return { results, isFallback: false };
}


const YOUTUBE_READONLY_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';

/** Escopos reais do token segundo o Google (tokeninfo). null = não deu
 * para conferir; nesse caso quem decide é a resposta da API do YouTube. */
async function fetchTokenScopes(token: string): Promise<string[] | null> {
  try {
    const res = await fetch('https://oauth2.googleapis.com/tokeninfo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ access_token: token }).toString(),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const data: any = await res.json().catch(() => ({}));
    return typeof data.scope === 'string' ? data.scope.split(/\s+/).filter(Boolean) : null;
  } catch {
    return null;
  }
}

/** Traduz o erro real do YouTube sem chamar tudo de falta de permissão:
 * 403 também é API desativada no projeto, cota ou conta sem canal. */
function youtubeApiError(status: number, data: any, fallback: string): ApiError {
  const reason = String(data?.error?.errors?.[0]?.reason || data?.error?.status || '');
  if (status === 401) return new ApiError(401, 'AUTH_EXPIRED', 'Sessão do YouTube expirada. Reconecte sua conta no player.');
  if (/accessNotConfigured|SERVICE_DISABLED|serviceDisabled/i.test(reason)) {
    return new ApiError(503, 'YOUTUBE_API_DISABLED', 'A YouTube Data API v3 não está ativada no projeto Google do SYNAPSE. Ative em Google Cloud Console > APIs & Services e tente de novo; a permissão da sua conta não é o problema.');
  }
  if (/quota|dailyLimit|rateLimit/i.test(reason)) {
    return new ApiError(429, 'YOUTUBE_QUOTA', 'Cota da YouTube Data API atingida por agora. Tente mais tarde; reconectar não resolve cota.');
  }
  if (/insufficientPermission/i.test(reason)) {
    return new ApiError(403, 'FORBIDDEN_SCOPE', 'Permissão insuficiente para ler sua biblioteca (escopo youtube.readonly necessário). Reconecte marcando a permissão de leitura do YouTube.');
  }
  if (/channelNotFound|youtubeSignupRequired|accountClosed/i.test(reason)) {
    return new ApiError(403, 'YOUTUBE_NO_CHANNEL', 'Esta conta Google não tem canal do YouTube para ler playlists e curtidas.');
  }
  return new ApiError(status >= 400 && status < 600 ? status : 502, 'YOUTUBE_API_ERROR', reason ? `${fallback} (YouTube: ${reason})` : fallback);
}

export interface YouTubeLibrary {
  playlists: any[];
  recentActivities: any[];
  totalPlaylists: number;
  totalRecents: number;
  channel: { title?: string | null; thumbnail?: string | null; subscriberCount?: string | null; videoCount?: string | null } | null;
}

/**
 * Biblioteca real do usuário (playlists mine=true, curtidas LL/LM e
 * atividades recentes) com o token OAuth dele. Compartilhada entre
 * server.ts e api/youtube-library.ts para os dois ambientes responderem
 * igual. Token expirado/sem escopo vira erro explícito, nunca lista vazia
 * disfarçada de sucesso.
 */
export async function fetchYouTubeLibrary(token: string): Promise<YouTubeLibrary> {
  const grantedScopes = await fetchTokenScopes(token);
  if (grantedScopes && !grantedScopes.includes(YOUTUBE_READONLY_SCOPE)) {
    throw new ApiError(403, 'FORBIDDEN_SCOPE', 'A autorização não incluiu youtube.readonly. Reconecte marcando a permissão de leitura do YouTube (playlists, curtidas e recentes).');
  }
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' };
  const get = async (url: string) => {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
    const data: any = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, data };
  };

  const [playlistsRes, channelRes, activitiesRes, likesRes] = await Promise.all([
    get('https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails,status&mine=true&maxResults=50'),
    get('https://www.googleapis.com/youtube/v3/channels?part=snippet,contentDetails,statistics&mine=true'),
    get('https://www.googleapis.com/youtube/v3/activities?part=snippet,contentDetails&mine=true&maxResults=30'),
    // Contagem real das curtidas (playlist especial LL).
    get('https://www.googleapis.com/youtube/v3/playlists?part=contentDetails&id=LL'),
  ]);

  const authFailure = [playlistsRes, channelRes].find((r) => r.status === 401 || r.status === 403);
  if (authFailure) {
    // Escopo já conferido no tokeninfo acima: 403 aqui é outra causa
    // (API desativada, cota, sem canal), traduzida pelo motivo real.
    throw youtubeApiError(authFailure.status, authFailure.data, 'O YouTube recusou a leitura da biblioteca.');
  }
  if (!playlistsRes.ok && !channelRes.ok) {
    throw new ApiError(502, 'YOUTUBE_API_ERROR', 'O YouTube não respondeu à leitura da biblioteca. Tente novamente.');
  }

  const channelItem = channelRes.data?.items?.[0];
  const channelThumbnail =
    channelItem?.snippet?.thumbnails?.medium?.url ||
    channelItem?.snippet?.thumbnails?.default?.url;
  const likesCount = likesRes.ok
    ? likesRes.data?.items?.[0]?.contentDetails?.itemCount
    : undefined;

  const playlists: any[] = [
    {
      id: 'LM',
      title: 'Músicas que gostei',
      description: 'Suas faixas curtidas no YouTube Music',
      thumbnail: channelThumbnail || '',
      itemCount: typeof likesCount === 'number' ? likesCount : null,
      privacyStatus: 'private',
      isLikedList: true,
      link: 'https://music.youtube.com/playlist?list=LM',
      deepLink: 'vnd.youtube.music://music.youtube.com/playlist?list=LM',
    },
  ];
  for (const item of Array.isArray(playlistsRes.data?.items) ? playlistsRes.data.items : []) {
    playlists.push({
      id: item.id,
      title: item.snippet?.title || 'Playlist sem título',
      description: item.snippet?.description || '',
      thumbnail:
        item.snippet?.thumbnails?.high?.url ||
        item.snippet?.thumbnails?.medium?.url ||
        item.snippet?.thumbnails?.default?.url ||
        '',
      itemCount: typeof item.contentDetails?.itemCount === 'number' ? item.contentDetails.itemCount : null,
      privacyStatus: item.status?.privacyStatus || null,
      publishedAt: item.snippet?.publishedAt || null,
      link: `https://music.youtube.com/playlist?list=${item.id}`,
      deepLink: `vnd.youtube.music://music.youtube.com/playlist?list=${item.id}`,
    });
  }

  const recentActivities: any[] = [];
  for (const act of Array.isArray(activitiesRes.data?.items) ? activitiesRes.data.items : []) {
    const videoId =
      act.contentDetails?.upload?.videoId ||
      act.contentDetails?.like?.resourceId?.videoId ||
      act.contentDetails?.playlistItem?.resourceId?.videoId ||
      act.contentDetails?.bulletin?.resourceId?.videoId;
    const playlistId = act.contentDetails?.playlistItem?.playlistId;
    if (!videoId && !playlistId) continue;
    recentActivities.push({
      id: act.id,
      title: act.snippet?.title || 'Música / Atividade recente',
      description: act.snippet?.description || '',
      publishedAt: act.snippet?.publishedAt,
      type: act.snippet?.type || 'activity',
      channelTitle: act.snippet?.channelTitle || 'YouTube Music',
      thumbnail:
        act.snippet?.thumbnails?.medium?.url ||
        act.snippet?.thumbnails?.default?.url ||
        (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : undefined),
      videoId: videoId || null,
      playlistId: playlistId || null,
      link: videoId
        ? `https://music.youtube.com/watch?v=${videoId}`
        : playlistId
          ? `https://music.youtube.com/playlist?list=${playlistId}`
          : 'https://music.youtube.com/library',
      deepLink: videoId
        ? `vnd.youtube.music://music.youtube.com/watch?v=${videoId}`
        : playlistId
          ? `vnd.youtube.music://music.youtube.com/playlist?list=${playlistId}`
          : 'vnd.youtube.music://music.youtube.com/library',
    });
  }

  return {
    playlists,
    recentActivities,
    totalPlaylists: playlists.length,
    totalRecents: recentActivities.length,
    channel: channelItem
      ? {
          title: channelItem.snippet?.title || null,
          thumbnail: channelThumbnail || null,
          subscriberCount: channelItem.statistics?.hiddenSubscriberCount ? null : channelItem.statistics?.subscriberCount || null,
          videoCount: channelItem.statistics?.videoCount || null,
        }
      : null,
  };
}


export interface YouTubePlaylistTrack {
  id: string | null;
  videoId: string;
  title: string | null;
  channel: string | null;
  thumbnail: string | null;
  publishedAt: string | null;
}

/** Faixas reais de uma playlist, paginadas até 200. Sem título/canal
 * inventados: campos ausentes voltam null para a UI dizer que não vieram. */
export async function fetchYouTubePlaylistItems(
  playlistId: string,
  oauthToken?: string | null
): Promise<{ tracks: YouTubePlaylistTrack[]; totalResults: number | null; truncated: boolean }> {
  const targetListId = playlistId === 'LM' ? 'LL' : playlistId;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (oauthToken) headers.Authorization = `Bearer ${oauthToken}`;
  const apiKey = oauthToken ? null : youtubeApiKey();
  if (!oauthToken && !apiKey) {
    throw new ApiError(503, 'CONFIG_ERROR', 'Conecte o YouTube para ler esta playlist ou configure a YOUTUBE_API_KEY no servidor.');
  }
  const tracks: YouTubePlaylistTrack[] = [];
  let pageToken: string | null = null;
  let totalResults: number | null = null;
  do {
    const params = new URLSearchParams({ part: 'snippet,contentDetails', maxResults: '50', playlistId: targetListId });
    if (pageToken) params.set('pageToken', pageToken);
    if (apiKey) params.set('key', apiKey);
    let res: Response;
    try {
      res = await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?${params}`, { headers, signal: AbortSignal.timeout(10000) });
    } catch {
      throw new ApiError(502, 'YOUTUBE_API_ERROR', 'Não foi possível falar com o YouTube agora. Tente novamente.');
    }
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw youtubeApiError(res.status, data, 'Erro ao carregar faixas da playlist.');
    }
    if (typeof data.pageInfo?.totalResults === 'number') totalResults = data.pageInfo.totalResults;
    for (const item of Array.isArray(data.items) ? data.items : []) {
      const videoId = item.snippet?.resourceId?.videoId || item.contentDetails?.videoId;
      const title = item.snippet?.title || null;
      if (!videoId || title === 'Private video' || title === 'Deleted video') continue;
      tracks.push({
        id: item.id || null,
        videoId,
        title,
        channel: item.snippet?.videoOwnerChannelTitle || item.snippet?.channelTitle || null,
        thumbnail: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || null,
        publishedAt: item.contentDetails?.videoPublishedAt || item.snippet?.publishedAt || null,
      });
      if (tracks.length >= 200) break;
    }
    pageToken = typeof data.nextPageToken === 'string' ? data.nextPageToken : null;
  } while (pageToken && tracks.length < 200);
  return { tracks, totalResults, truncated: Boolean(pageToken) || (totalResults !== null && totalResults > tracks.length) };
}

export function extractVideoId(videoId: unknown, url: unknown): string {
  if (typeof videoId === 'string' && /^[A-Za-z0-9_-]{11}$/.test(videoId)) return videoId;
  if (typeof url === 'string' && url.length <= 2048) {
    const match = url.match(/(?:v=|\/embed\/|\/watch\?v=|youtu\.be\/|\/shorts\/|\/live\/)([A-Za-z0-9_-]{11})/);
    if (match) return match[1];
  }
  throw new ApiError(400, 'INVALID_PARAM', 'ID de vídeo ou URL do YouTube inválida.');
}

export async function validateEmbeddable(
  videoId: string
): Promise<{ embeddable: boolean; title: string }> {
  const ytKey = youtubeApiKey();
  if (ytKey) {
    try {
      const apiRes = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=status,snippet&id=${encodeURIComponent(videoId)}&key=${encodeURIComponent(ytKey)}`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (apiRes.ok) {
        const apiData: any = await apiRes.json();
        const item = Array.isArray(apiData.items) ? apiData.items[0] : null;
        if (item) {
          return {
            embeddable: item.status?.embeddable === true,
            title: item.snippet?.title || '',
          };
        }
        return { embeddable: false, title: '' };
      }
    } catch {
      // Cai para o oEmbed público abaixo.
    }
  }
  try {
    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (oembedRes.ok) {
      const oembedData: any = await oembedRes.json();
      return { embeddable: true, title: oembedData.title || '' };
    }
  } catch {
    // Sem confirmação, responde não incorporável em vez de fingir sucesso.
  }
  return { embeddable: false, title: '' };
}

// Token OAuth do Google (YouTube/Classroom/Slides): formato opaco, só
// repassado ao Google; quem valida escopo/expiração é a API do Google.
export function requireGoogleOAuthToken(req: any): string {
  const authHeader = req.headers?.authorization;
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    throw new ApiError(
      401,
      'UNAUTHORIZED',
      'Token de autorização do Google ausente. Conecte sua conta Google/YouTube.'
    );
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 4096 || /\s/.test(token) || token === 'undefined' || token === 'null') {
    throw new ApiError(401, 'UNAUTHORIZED', 'Token de autorização do Google inválido.');
  }
  return token;
}

export function optionalGoogleOAuthToken(req: any): string | null {
  try {
    return requireGoogleOAuthToken(req);
  } catch {
    return null;
  }
}
