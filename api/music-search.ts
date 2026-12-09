import {
  RATE_LIMITS,
  applyCors,
  assertJsonBodySize,
  assertShortString,
  authenticate,
  enforceRateLimit,
  requireMethod,
  sendApiError,
} from './_lib/security';
import { MusicResult, optionalGoogleOAuthToken, searchMusic } from './_lib/youtube';

// Busca de música real no YouTube: token OAuth do usuário conectado ou
// YOUTUBE_API_KEY do servidor. Sem nenhum dos dois, erro honesto de
// configuração — nunca catálogo curado disfarçado de resultado.
// Cache de 24h só para resultado real da API.
const musicSearchCache = new Map<string, { timestamp: number; results: MusicResult[] }>();

export default async function handler(req: any, res: any) {
  if (applyCors(req, res, 'POST, OPTIONS')) return;
  try {
    requireMethod(req, 'POST');
    assertJsonBodySize(req, 10_000);
    // Authorization aqui é o token OAuth do YouTube, não o Firebase ID Token.
    const auth = await authenticate(req, { required: false, allowAuthorization: false });
    enforceRateLimit(req, res, 'music-search', auth, RATE_LIMITS.youtube);

    const theme = assertShortString(req.body?.theme, 'theme', 120, true).trim();
    const cacheKey = theme.toLowerCase();
    const cached = musicSearchCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < 24 * 60 * 60 * 1000) {
      return res.status(200).json({
        success: true,
        erro: false,
        results: cached.results,
        isFallback: false,
        fromCache: true,
        title: cached.results[0]?.titulo,
        url: cached.results[0]
          ? `https://www.youtube.com/watch?v=${cached.results[0].videoId}`
          : undefined,
      });
    }

    const { results } = await searchMusic(theme, optionalGoogleOAuthToken(req));
    if (results.length > 0) {
      musicSearchCache.set(cacheKey, { timestamp: Date.now(), results });
    }
    return res.status(200).json({
      success: true,
      erro: false,
      results,
      isFallback: false,
      title: results[0]?.titulo,
      url: results[0] ? `https://www.youtube.com/watch?v=${results[0].videoId}` : undefined,
    });
  } catch (err) {
    return sendApiError(res, err);
  }
}
