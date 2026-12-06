import {
  ApiError,
  RATE_LIMITS,
  applyCors,
  authenticate,
  enforceRateLimit,
  requireMethod,
  sendApiError,
} from './_lib/security';
import { requireGoogleOAuthToken } from './_lib/youtube';

// Playlists do próprio usuário: exige token OAuth do Google/YouTube
// (Authorization) e tem rate-limit. O Firebase ID Token, se enviado, vai
// em X-Firebase-Id-Token e só serve para o limite por usuário.
export default async function handler(req: any, res: any) {
  if (applyCors(req, res, 'GET, OPTIONS')) return;
  try {
    requireMethod(req, 'GET');
    const auth = await authenticate(req, { required: false, allowAuthorization: false });
    enforceRateLimit(req, res, 'youtube-playlists', auth, RATE_LIMITS.youtube);
    const token = requireGoogleOAuthToken(req);

    const ytRes = await fetch(
      'https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&mine=true&maxResults=25',
      {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      }
    );
    const data: any = await ytRes.json().catch(() => ({}));
    if (!ytRes.ok) {
      const code =
        ytRes.status === 401 ? 'AUTH_EXPIRED' : ytRes.status === 403 ? 'FORBIDDEN_SCOPE' : 'YOUTUBE_API_ERROR';
      throw new ApiError(
        ytRes.status,
        code,
        ytRes.status === 401
          ? 'Sua sessão do YouTube expirou. Por favor, autorize novamente.'
          : ytRes.status === 403
            ? 'Acesso não autorizado para ler playlists. Conceda a permissão ao conectar.'
            : 'Erro ao consultar playlists no YouTube.'
      );
    }

    const playlists = (Array.isArray(data.items) ? data.items : []).map((item: any) => ({
      id: item.id,
      title: item.snippet?.title || 'Playlist sem título',
      description: item.snippet?.description || '',
      thumbnail:
        item.snippet?.thumbnails?.medium?.url ||
        item.snippet?.thumbnails?.default?.url ||
        `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`,
      itemCount: item.contentDetails?.itemCount || 0,
    }));
    return res.status(200).json({ success: true, playlists });
  } catch (err) {
    return sendApiError(res, err);
  }
}
