import {
  applyCors,
  geminiApiKey,
  requireMethod,
  sendApiError,
  youtubeApiKey,
} from './_lib/security';

// Espelho serverless de GET /api/health do server.ts. Só informa se as
// chaves de servidor estão configuradas, nunca os valores.
export default async function handler(req: any, res: any) {
  if (applyCors(req, res, 'GET, OPTIONS')) return;
  try {
    requireMethod(req, 'GET');
    return res.status(200).json({
      status: 'ok',
      hasGeminiKey: Boolean(geminiApiKey()),
      hasYouTubeKey: Boolean(youtubeApiKey()),
    });
  } catch (err) {
    return sendApiError(res, err);
  }
}
