import {
  RATE_LIMITS,
  applyCors,
  authenticate,
  enforceRateLimit,
  requireMethod,
  sendApiError,
} from './_lib/security';
import { fetchYouTubeLibrary, requireGoogleOAuthToken } from './_lib/youtube';

// Playlists do próprio usuário: mesma biblioteca de /api/youtube-library
// (inclui o card de curtidas LM), para os dois caminhos responderem igual.
// Exige token OAuth do Google/YouTube (Authorization) e tem rate-limit.
export default async function handler(req: any, res: any) {
  if (applyCors(req, res, 'GET, OPTIONS')) return;
  try {
    requireMethod(req, 'GET');
    const auth = await authenticate(req, { required: false, allowAuthorization: false });
    enforceRateLimit(req, res, 'youtube-playlists', auth, RATE_LIMITS.youtube);
    const token = requireGoogleOAuthToken(req);
    const library = await fetchYouTubeLibrary(token);
    return res.status(200).json({ success: true, playlists: library.playlists });
  } catch (err) {
    return sendApiError(res, err);
  }
}
