import {
  ApiError,
  RATE_LIMITS,
  applyCors,
  assertIdPattern,
  authenticate,
  enforceRateLimit,
  requireMethod,
  sendApiError,
  youtubeApiKey,
} from './_lib/security';
import { optionalGoogleOAuthToken } from './_lib/youtube';

// Faixas de uma playlist: usa o token OAuth do usuário ou, para playlist
// pública, a YOUTUBE_API_KEY própria. Sem nenhum dos dois, erro explícito
// de configuração (não reaproveita a GEMINI_API_KEY).
export default async function handler(req: any, res: any) {
  if (applyCors(req, res, 'GET, OPTIONS')) return;
  try {
    requireMethod(req, 'GET');
    const auth = await authenticate(req, { required: false, allowAuthorization: false });
    enforceRateLimit(req, res, 'youtube-playlist-items', auth, RATE_LIMITS.youtube);

    const playlistId = assertIdPattern(
      req.query?.playlistId,
      'playlistId',
      /^[A-Za-z0-9_-]{2,64}$/
    );
    const targetListId = playlistId === 'LM' ? 'LL' : playlistId;
    const headers: Record<string, string> = { Accept: 'application/json' };
    let url =
      'https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails' +
      `&maxResults=50&playlistId=${encodeURIComponent(targetListId)}`;

    const oauthToken = optionalGoogleOAuthToken(req);
    if (oauthToken) {
      headers.Authorization = `Bearer ${oauthToken}`;
    } else {
      const apiKey = youtubeApiKey();
      if (!apiKey) {
        throw new ApiError(
          503,
          'CONFIG_ERROR',
          'YOUTUBE_API_KEY não configurada no servidor e nenhuma conta YouTube conectada.'
        );
      }
      url += `&key=${encodeURIComponent(apiKey)}`;
    }

    const ytRes = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
    const data: any = await ytRes.json().catch(() => ({}));
    if (!ytRes.ok) {
      if (playlistId === 'LM' || playlistId === 'LL') {
        return res.status(200).json({
          success: true,
          useDirectEmbed: true,
          isFallback: true,
          directEmbedUrl: `https://www.youtube.com/embed/videoseries?list=${playlistId}&autoplay=1`,
          tracks: [],
        });
      }
      throw new ApiError(
        ytRes.status,
        ytRes.status === 401 ? 'AUTH_EXPIRED' : 'YOUTUBE_API_ERROR',
        ytRes.status === 401
          ? 'Sua sessão do YouTube expirou. Por favor, autorize novamente.'
          : 'Erro ao carregar faixas da playlist.'
      );
    }

    const tracks = (Array.isArray(data.items) ? data.items : [])
      .map((item: any) => ({
        id: item.id,
        videoId: item.snippet?.resourceId?.videoId || item.contentDetails?.videoId,
        title: item.snippet?.title || 'Faixa de Música',
        channel: item.snippet?.channelTitle || 'YouTube',
        thumbnail:
          item.snippet?.thumbnails?.medium?.url ||
          item.snippet?.thumbnails?.default?.url ||
          `https://i.ytimg.com/vi/${item.snippet?.resourceId?.videoId}/hqdefault.jpg`,
      }))
      .filter(
        (t: any) =>
          Boolean(t.videoId) && t.title !== 'Private video' && t.title !== 'Deleted video'
      );

    return res.status(200).json({
      success: true,
      tracks,
      directEmbedUrl: `https://www.youtube.com/embed/videoseries?list=${playlistId}&autoplay=1`,
    });
  } catch (err) {
    return sendApiError(res, err);
  }
}
