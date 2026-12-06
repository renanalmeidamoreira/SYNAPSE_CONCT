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
import { MusicResult, searchMusic } from './_lib/youtube';

// Busca de música com rate-limit (gasta cota da YouTube Data API).
// Cache de 24h só para resultado real da API, nunca para o fallback.
const musicSearchCache = new Map<string, { timestamp: number; results: MusicResult[] }>();

export default async function handler(req: any, res: any) {
  if (applyCors(req, res, 'POST, OPTIONS')) return;
  try {
    requireMethod(req, 'POST');
    assertJsonBodySize(req, 10_000);
    const auth = await authenticate(req, { required: false });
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

    const { results, isFallback } = await searchMusic(theme);
    if (!isFallback) {
      musicSearchCache.set(cacheKey, { timestamp: Date.now(), results });
    }
    return res.status(200).json({
      success: true,
      erro: false,
      results,
      isFallback,
      ...(isFallback
        ? {
            aviso:
              'Busca do YouTube indisponível ou sem YOUTUBE_API_KEY configurada; mostrando catálogo curado do SYNAPSE.',
          }
        : {}),
      title: results[0]?.titulo,
      url: results[0] ? `https://www.youtube.com/watch?v=${results[0].videoId}` : undefined,
    });
  } catch (err) {
    return sendApiError(res, err);
  }
}
