import { GoogleGenAI } from '@google/genai';
import {
  ApiError,
  RATE_LIMITS,
  applyCors,
  assertJsonBodySize,
  authenticate,
  buildGeminiRequest,
  enforceRateLimit,
  mapGeminiError,
  requireGeminiApiKey,
  requireMethod,
  sendApiError,
} from './_lib/security';

// Espelho serverless de POST /api/gemini do server.ts, com a mesma
// autenticação, rate-limit, allowlist de modelos e tetos de entrada.
let ai: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = requireGeminiApiKey();
  if (!ai) {
    ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return ai;
}

export default async function handler(req: any, res: any) {
  if (applyCors(req, res, 'POST, OPTIONS')) return;
  try {
    requireMethod(req, 'POST');
    assertJsonBodySize(req, 1_000_000);
    const auth = await authenticate(req, { required: false });
    const request = buildGeminiRequest(req.body || {}, auth);
    enforceRateLimit(
      req,
      res,
      `gemini-${request.tier}`,
      auth,
      request.tier === 'expensive' ? RATE_LIMITS.expensive : RATE_LIMITS.cheapText
    );

    let response: any;
    try {
      response = await getAiClient().models.generateContent({
        model: request.model,
        contents: request.contents,
        config: request.config,
      });
    } catch (err) {
      throw mapGeminiError(err);
    }

    const text = response.text || '';
    if (!text) {
      throw new ApiError(502, 'AI_EMPTY_RESPONSE', 'A IA não retornou texto. Tente novamente.');
    }
    const groundingMetadata = response.candidates?.[0]?.groundingMetadata;
    return res.status(200).json({
      success: true,
      text,
      message: text,
      groundingMetadata,
      data: { text, groundingMetadata },
    });
  } catch (err) {
    return sendApiError(res, err);
  }
}
