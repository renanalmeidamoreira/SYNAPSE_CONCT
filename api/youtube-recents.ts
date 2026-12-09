import {
  RATE_LIMITS,
  applyCors,
  authenticate,
  enforceRateLimit,
  requireMethod,
  sendApiError,
} from './_lib/security';
import { fetchYouTubeLibrary, requireGoogleOAuthToken } from './_lib/youtube';

// Atividades recentes do YouTube do próprio usuário (espelho serverless
// do handler de server.ts). Exige token OAuth (Authorization).
export default async function handler(req: any, res: any) {
  if (applyCors(req, res, 'GET, OPTIONS')) return;
  try {
    requireMethod(req, 'GET');
    const auth = await authenticate(req, { required: false, allowAuthorization: false });
    enforceRateLimit(req, res, 'youtube-recents', auth, RATE_LIMITS.youtube);
    const token = requireGoogleOAuthToken(req);
    const library = await fetchYouTubeLibrary(token);
    return res.status(200).json({ success: true, activities: library.recentActivities });
  } catch (err) {
    return sendApiError(res, err);
  }
}
