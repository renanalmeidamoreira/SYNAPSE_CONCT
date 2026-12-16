import {
  RATE_LIMITS,
  applyCors,
  assertIdPattern,
  authenticate,
  enforceRateLimit,
  requireMethod,
  sendApiError,
} from './_lib/security';
import { fetchYouTubePlaylistItems, optionalGoogleOAuthToken } from './_lib/youtube';

// Faixas reais de uma playlist: token OAuth do aluno (inclui curtidas e
// playlists privadas) ou, para playlist pública, a YOUTUBE_API_KEY própria.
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
    const result = await fetchYouTubePlaylistItems(playlistId, optionalGoogleOAuthToken(req));
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    return sendApiError(res, err);
  }
}
