// Busca/validação de música compartilhadas entre server.ts e api/**.
// Usa somente YOUTUBE_API_KEY (chave própria e restrita); nunca reaproveita
// a GEMINI_API_KEY. Sem chave/cota, o catálogo curado volta rotulado como
// fallback, nunca como resultado de busca.
import { ApiError, youtubeApiKey } from './security';

export interface MusicResult {
  videoId: string;
  titulo: string;
  canal: string;
  thumbnail: string;
}

export const FALLBACK_MUSIC_CATALOG: MusicResult[] = [
  { videoId: 'WPni755-Krg', titulo: 'Lofi Study Beats & Chill (Continuous Stream)', canal: 'Synapse Study Focus', thumbnail: 'https://i.ytimg.com/vi/WPni755-Krg/hqdefault.jpg' },
  { videoId: '5qap5aO4i9A', titulo: 'Música Clássica para Estudo & Concentração', canal: 'HALIDONMUSIC', thumbnail: 'https://i.ytimg.com/vi/5qap5aO4i9A/hqdefault.jpg' },
  { videoId: 'eKFTSSKCzWA', titulo: 'Sons da Chuva & Tempestade Suave para Foco', canal: 'Calm Sounds', thumbnail: 'https://i.ytimg.com/vi/eKFTSSKCzWA/hqdefault.jpg' },
  { videoId: '4xDzrJKXOOY', titulo: 'Synthwave / Retrô Beats para Foco e Produtividade', canal: 'Lofi Girl', thumbnail: 'https://i.ytimg.com/vi/4xDzrJKXOOY/hqdefault.jpg' },
  { videoId: 'f02gHuu5K2I', titulo: 'Coffee Shop BGM - Relaxing Jazz Music', canal: 'Cafe Music BGM', thumbnail: 'https://i.ytimg.com/vi/f02gHuu5K2I/hqdefault.jpg' },
  { videoId: 'TURbeWK2wwg', titulo: 'Bossa Nova Guitar Instrumental para Estudos', canal: 'Relaxing Bossa', thumbnail: 'https://i.ytimg.com/vi/TURbeWK2wwg/hqdefault.jpg' },
  { videoId: 'kgx4WGK0oNU', titulo: 'Jazz Hop & Lofi Beats Collection', canal: 'ChilledCow', thumbnail: 'https://i.ytimg.com/vi/kgx4WGK0oNU/hqdefault.jpg' },
  { videoId: 'lP26UCnoHso', titulo: 'Deep Focus Ambient Music for Work & Coding', canal: 'Music for Body and Spirit', thumbnail: 'https://i.ytimg.com/vi/lP26UCnoHso/hqdefault.jpg' },
];

export async function searchMusic(
  query: string
): Promise<{ results: MusicResult[]; isFallback: boolean }> {
  const ytKey = youtubeApiKey();
  if (ytKey) {
    try {
      const ytUrl =
        'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video' +
        `&videoEmbeddable=true&videoCategoryId=10&maxResults=10&q=${encodeURIComponent(query)}` +
        `&key=${encodeURIComponent(ytKey)}`;
      const ytRes = await fetch(ytUrl, { signal: AbortSignal.timeout(8000) });
      if (ytRes.ok) {
        const ytData: any = await ytRes.json();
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
        if (results.length > 0) return { results, isFallback: false };
      } else {
        console.warn('[Music Search] YouTube Data API respondeu', ytRes.status);
      }
    } catch (err) {
      console.warn('[Music Search] Busca no YouTube indisponível:', String(err).slice(0, 200));
    }
  }
  return { results: FALLBACK_MUSIC_CATALOG, isFallback: true };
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
