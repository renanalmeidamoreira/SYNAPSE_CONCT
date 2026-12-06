import { GoogleGenAI } from '@google/genai';
import {
  ApiError,
  GEMINI_MODELS,
  RATE_LIMITS,
  applyCors,
  assertJsonBodySize,
  authenticate,
  enforceRateLimit,
  fetchPublicText,
  mapGeminiError,
  requireGeminiApiKey,
  requireMethod,
  sendApiError,
} from './_lib/security';
import { buildSummarizePrompt, extractPageText } from './_lib/synthesis';

// Resumo de URL pública: exige conta conectada e passa pela guarda
// anti-SSRF (só http/https público, sem IP privado/metadata, redirect
// revalidado, tamanho e tipo de conteúdo limitados).
export default async function handler(req: any, res: any) {
  if (applyCors(req, res, 'POST, OPTIONS')) return;
  try {
    requireMethod(req, 'POST');
    assertJsonBodySize(req, 10_000);
    const auth = await authenticate(req, {
      required: true,
      reason: 'Resumir uma página exige conta conectada. Conecte sua conta Google no SYNAPSE.',
    });
    enforceRateLimit(req, res, 'summarize-url', auth, RATE_LIMITS.expensive);

    const targetUrl = req.body?.url;
    if (!targetUrl) {
      throw new ApiError(400, 'INVALID_PARAM', 'URL é obrigatória.');
    }
    const page = await fetchPublicText(targetUrl);
    if (page.status < 200 || page.status >= 300) {
      throw new ApiError(
        502,
        'URL_UNREACHABLE',
        `A página respondeu com erro (HTTP ${page.status}). Confira o link e tente novamente.`
      );
    }
    if (
      page.contentType &&
      !page.contentType.includes('text/html') &&
      !page.contentType.includes('text/plain') &&
      !page.contentType.includes('application/xhtml+xml')
    ) {
      throw new ApiError(
        415,
        'URL_UNSUPPORTED_TYPE',
        'Este link não é uma página de texto resumível (PDF/arquivo não é lido por esta rota).'
      );
    }
    const pageText = extractPageText(page.text);
    if (pageText.length < 200) {
      throw new ApiError(
        422,
        'URL_NO_TEXT',
        'Não foi possível extrair texto suficiente desta página para resumir sem inventar conteúdo.'
      );
    }

    const ai = new GoogleGenAI({ apiKey: requireGeminiApiKey() });
    let response: any;
    try {
      response = await ai.models.generateContent({
        model: GEMINI_MODELS.lite,
        contents: buildSummarizePrompt(page.finalUrl, pageText),
        config: { maxOutputTokens: 4096 },
      });
    } catch (err) {
      throw mapGeminiError(err);
    }
    const summary = (response.text || '').trim();
    if (!summary) {
      throw new ApiError(502, 'AI_EMPTY_RESPONSE', 'A IA não retornou o resumo. Tente novamente.');
    }
    return res.status(200).json({ erro: false, summary, fonte: page.finalUrl });
  } catch (err) {
    return sendApiError(res, err);
  }
}
