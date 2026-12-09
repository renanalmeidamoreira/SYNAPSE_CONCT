import {
  RATE_LIMITS,
  applyCors,
  authenticate,
  enforceRateLimit,
  requireMethod,
  sendApiError,
} from './_lib/security';
import { fetchYouTubeLibrary, requireGoogleOAuthToken } from './_lib/youtube';

// Biblioteca do YouTube do próprio usuário (playlists + curtidas + recentes).
// Espelho serverless do handler de server.ts: sem este arquivo, o player
// chamava /api/youtube-library num ambiente só com api/** e recebia 404,
// então playlists e "Músicas que gostei" nunca carregavam fora do server.ts.
// Exige token OAuth (Authorization); o Firebase ID Token, se enviado, vai
// em X-Firebase-Id-Token e só serve para o limite por usuário.
export default async function handler(req: any, res: any) {
  if (applyCors(req, res, 'GET, OPTIONS')) return;
  try {
    requireMethod(req, 'GET');
    const auth = await authenticate(req, { required: false, allowAuthorization: false });
    enforceRateLimit(req, res, 'youtube-library', auth, RATE_LIMITS.youtube);
    const token = requireGoogleOAuthToken(req);
    const library = await fetchYouTubeLibrary(token);
    return res.status(200).json({ success: true, ...library });
  } catch (err) {
    return sendApiError(res, err);
  }
}
