import { GoogleGenAI } from '@google/genai';
import {
  ApiError,
  GEMINI_MODELS,
  RATE_LIMITS,
  applyCors,
  assertJsonBodySize,
  authenticate,
  enforceRateLimit,
  mapGeminiError,
  requireGeminiApiKey,
  requireMethod,
  sendApiError,
} from '../_lib/security';
import { buildSynthesisPrompt, parseSynthesisResponse } from '../_lib/synthesis';

// Síntese de estudo do SYNAPSE (Gemini). Rota cara: exige conta conectada.
// Mantém o caminho /api/notebooklm/synthesize por compatibilidade, mas não
// é uma API do NotebookLM do Google.
export default async function handler(req: any, res: any) {
  if (applyCors(req, res, 'POST, OPTIONS')) return;
  try {
    requireMethod(req, 'POST');
    assertJsonBodySize(req, 300_000);
    const auth = await authenticate(req, {
      required: true,
      reason: 'A síntese de estudo exige conta conectada. Conecte sua conta Google no SYNAPSE.',
    });
    enforceRateLimit(req, res, 'notebooklm-synthesize', auth, RATE_LIMITS.expensive);

    const prompt = buildSynthesisPrompt(req.body || {});
    const ai = new GoogleGenAI({ apiKey: requireGeminiApiKey() });
    let response: any;
    try {
      response = await ai.models.generateContent({
        model: GEMINI_MODELS.lite,
        contents: prompt,
        config: { responseMimeType: 'application/json', maxOutputTokens: 8192 },
      });
    } catch (err) {
      throw mapGeminiError(err);
    }
    if (!response.text) {
      throw new ApiError(502, 'AI_EMPTY_RESPONSE', 'A IA não retornou a síntese. Tente novamente.');
    }
    return res
      .status(200)
      .json({ success: true, notebook: parseSynthesisResponse(response.text) });
  } catch (err) {
    return sendApiError(res, err);
  }
}
