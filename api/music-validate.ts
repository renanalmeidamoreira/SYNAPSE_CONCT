import {
  RATE_LIMITS,
  applyCors,
  assertJsonBodySize,
  authenticate,
  enforceRateLimit,
  requireMethod,
  sendApiError,
} from './_lib/security';
import { extractVideoId, validateEmbeddable } from './_lib/youtube';

export default async function handler(req: any, res: any) {
  if (applyCors(req, res, 'POST, OPTIONS')) return;
  try {
    requireMethod(req, 'POST');
    assertJsonBodySize(req, 10_000);
    const auth = await authenticate(req, { required: false });
    enforceRateLimit(req, res, 'music-validate', auth, RATE_LIMITS.youtube);

    const videoId = extractVideoId(req.body?.videoId, req.body?.url);
    const { embeddable, title } = await validateEmbeddable(videoId);
    return res.status(200).json({
      erro: false,
      embeddable,
      videoId,
      title,
      ...(embeddable
        ? {}
        : {
            autoSearchQuery: title || 'lofi estudo foco',
            mensagem:
              'Este vídeo não permite reprodução incorporada ou não foi confirmado. Buscando alternativas parecidas...',
          }),
    });
  } catch (err) {
    return sendApiError(res, err);
  }
}
