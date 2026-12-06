import type { Request as ExpressRequest, Response as ExpressResponse } from 'express';
import {
  ApiError,
  RATE_LIMITS,
  applyCors,
  assertJsonBodySize,
  authenticate,
  enforceRateLimit,
  sendApiError,
  youtubeApiKey,
} from './_lib/security';
import { optionalGoogleOAuthToken } from './_lib/youtube';

export interface PlaylistItemSnippet {
  title: string;
  channelTitle?: string;
  resourceId: { videoId: string };
  thumbnails?: {
    default?: { url: string };
    medium?: { url: string };
    high?: { url: string };
  };
}

export interface PlaylistItemResponse {
  id: string;
  snippet: PlaylistItemSnippet;
}

// Catálogo curado de contingência, sempre rotulado como fallback.
export const DEFAULT_STUDY_PLAYLIST = [
  {
    title: 'Lofi Study Beats & Relax (Continuous HQ)',
    url: 'WPni755-Krg',
    channel: 'Synapse Study Focus',
    thumbnail: 'https://i.ytimg.com/vi/WPni755-Krg/hqdefault.jpg',
  },
  {
    title: 'Música Clássica para Foco e Alta Concentração',
    url: '5qap5aO4i9A',
    channel: 'Classical Study Records',
    thumbnail: 'https://i.ytimg.com/vi/5qap5aO4i9A/hqdefault.jpg',
  },
  {
    title: 'Sons da Chuva & Tempestade Suave para Foco Profundo',
    url: 'eKFTSSKCzWA',
    channel: 'Nature Ambient Sound',
    thumbnail: 'https://i.ytimg.com/vi/eKFTSSKCzWA/hqdefault.jpg',
  },
  {
    title: 'Synthwave & Retrô Beats para Produtividade',
    url: '4xDzrJKXOOY',
    channel: 'Lofi Girl Focus',
    thumbnail: 'https://i.ytimg.com/vi/4xDzrJKXOOY/hqdefault.jpg',
  },
  {
    title: 'Coffee Shop BGM - Relaxing Instrumental Jazz',
    url: 'f02gHuu5K2I',
    channel: 'Cafe Music BGM',
    thumbnail: 'https://i.ytimg.com/vi/f02gHuu5K2I/hqdefault.jpg',
  },
];

export function extractPlaylistId(rawInput: string): string | null {
  if (!rawInput || typeof rawInput !== 'string' || rawInput.length > 2048) return null;
  const trimmed = rawInput.trim();
  if (/^[A-Za-z0-9_-]{2,64}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(/[?&]list=([A-Za-z0-9_-]{2,64})/);
  if (match) return match[1];
  const embedMatch = trimmed.match(/\/videoseries\?list=([A-Za-z0-9_-]{2,64})/);
  if (embedMatch) return embedMatch[1];
  return null;
}

// Faixas de playlist via YouTube Data API (token OAuth do usuário ou
// YOUTUBE_API_KEY própria). Sem acesso à API, devolve o embed direto
// rotulado como fallback — nunca finge que listou as faixas.
export async function handleYouTubeProxy(req: ExpressRequest, res: ExpressResponse) {
  if (applyCors(req, res, 'GET, POST, OPTIONS')) return;
  try {
    if (req.method !== 'GET' && req.method !== 'POST') {
      throw new ApiError(405, 'METHOD_NOT_ALLOWED', 'Método não permitido. Utilize GET ou POST.');
    }
    assertJsonBodySize(req, 10_000);
    const auth = await authenticate(req, { required: false, allowAuthorization: false });
    enforceRateLimit(req, res, 'youtube-proxy', auth, RATE_LIMITS.youtube);

    const rawPlaylist =
      (req.query?.playlistId as string) || req.body?.playlistId || req.body?.url;
    const playlistId = typeof rawPlaylist === 'string' ? extractPlaylistId(rawPlaylist) : null;
    if (!playlistId) {
      throw new ApiError(
        400,
        'INVALID_PARAM',
        'Link de playlist inválido. Use o formato: https://music.youtube.com/playlist?list=PL...',
        { fallback: true, defaultPlaylist: DEFAULT_STUDY_PLAYLIST }
      );
    }

    const directEmbedUrl = `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(playlistId)}&autoplay=1`;
    const effectivePlaylistId = playlistId === 'LM' ? 'LL' : playlistId;
    const headers: Record<string, string> = { Accept: 'application/json' };
    let ytApiUrl =
      'https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails' +
      `&maxResults=50&playlistId=${encodeURIComponent(effectivePlaylistId)}`;

    const oauthToken = optionalGoogleOAuthToken(req);
    if (oauthToken) {
      headers.Authorization = `Bearer ${oauthToken}`;
    } else {
      const apiKey = youtubeApiKey();
      if (!apiKey) {
        return res.status(200).json({
          success: true,
          useDirectEmbed: true,
          isFallback: true,
          directEmbedUrl,
          playlistId,
          items: [],
          message:
            'YOUTUBE_API_KEY não configurada e nenhuma conta YouTube conectada; reproduzindo a playlist direto no player.',
        });
      }
      ytApiUrl += `&key=${encodeURIComponent(apiKey)}`;
    }

    let ytData: any = null;
    try {
      const ytRes = await fetch(ytApiUrl, { headers, signal: AbortSignal.timeout(10000) });
      if (ytRes.ok) ytData = await ytRes.json().catch(() => null);
    } catch {
      ytData = null;
    }

    if (ytData && Array.isArray(ytData.items) && ytData.items.length > 0) {
      const formattedItems = ytData.items
        .map((item: any) => ({
          id: item.id,
          snippet: {
            title: item.snippet?.title || 'Música da Playlist',
            channelTitle: item.snippet?.channelTitle || 'YouTube',
            resourceId: {
              videoId: item.snippet?.resourceId?.videoId || item.contentDetails?.videoId,
            },
            thumbnails: item.snippet?.thumbnails || {
              default: {
                url: `https://i.ytimg.com/vi/${item.snippet?.resourceId?.videoId}/hqdefault.jpg`,
              },
            },
          },
        }))
        .filter(
          (t: any) =>
            Boolean(t.snippet?.resourceId?.videoId) &&
            t.snippet.title !== 'Private video' &&
            t.snippet.title !== 'Deleted video'
        );
      return res.status(200).json({
        success: true,
        playlistId,
        directEmbedUrl,
        items: formattedItems,
        totalResults: formattedItems.length,
      });
    }

    return res.status(200).json({
      success: true,
      useDirectEmbed: true,
      isFallback: true,
      directEmbedUrl,
      playlistId,
      items: [],
      message: 'Não foi possível listar as faixas; reproduzindo a playlist direto no player.',
    });
  } catch (err) {
    return sendApiError(res, err);
  }
}

export default async function handler(req: any, res: any) {
  return handleYouTubeProxy(req, res);
}
