import type { Request as ExpressRequest, Response as ExpressResponse } from 'express';
import {
  AI_LIMITS,
  ApiError,
  RATE_LIMITS,
  applyCors,
  assertJsonBodySize,
  authenticate,
  enforceRateLimit,
  sendApiError,
} from '../_lib/security';

export interface ChatRequestBody {
  messages: Array<{ role: string; content?: string; text?: string }>;
  temperature?: number;
  maxTokens?: number;
  model?: string;
}

// Chat com IA local (Llamafile) rodando na máquina do servidor.
// O endpoint NÃO vem do cliente (isso era SSRF: o servidor buscava qualquer
// URL enviada no corpo). Só a variável de servidor LLAMAFILE_ENDPOINT
// define o destino, com padrão na própria máquina.
function llamafileEndpoint(): string {
  const fromEnv = (process.env.LLAMAFILE_ENDPOINT || '').trim().replace(/\/+$/, '');
  if (!fromEnv) return 'http://127.0.0.1:8080';
  try {
    const parsed = new URL(fromEnv);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return 'http://127.0.0.1:8080';
    }
    return fromEnv;
  } catch {
    return 'http://127.0.0.1:8080';
  }
}

export async function handleAIChat(req: ExpressRequest, res: ExpressResponse) {
  if (applyCors(req, res, 'POST, OPTIONS')) return;
  try {
    if (req.method !== 'POST') {
      throw new ApiError(405, 'METHOD_NOT_ALLOWED', 'Método não permitido. Utilize POST.');
    }
    assertJsonBodySize(req, 200_000);
    const auth = await authenticate(req, { required: false });
    enforceRateLimit(req, res, 'ai-chat', auth, RATE_LIMITS.cheapText);

    const { messages, temperature, maxTokens } = (req.body || {}) as ChatRequestBody;
    if (!Array.isArray(messages) || messages.length === 0) {
      throw new ApiError(400, 'INVALID_PROMPT', 'A lista de mensagens é obrigatória.');
    }
    if (messages.length > AI_LIMITS.maxMessages) {
      throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Histórico longo demais. Comece uma nova conversa.');
    }
    let totalChars = 0;
    const formattedMessages = messages.map((m) => {
      const content = String(m?.content ?? m?.text ?? '');
      totalChars += content.length;
      return {
        role:
          m?.role === 'model' || m?.role === 'ai' || m?.role === 'assistant'
            ? 'assistant'
            : m?.role === 'system'
              ? 'system'
              : 'user',
        content,
      };
    });
    const inputCap = auth ? AI_LIMITS.authenticatedInputChars : AI_LIMITS.visitorInputChars;
    if (totalChars > inputCap) {
      throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Texto longo demais para uma única conversa.');
    }

    const safeTemperature =
      typeof temperature === 'number' && Number.isFinite(temperature)
        ? Math.min(2, Math.max(0, temperature))
        : 0.7;
    const safeMaxTokens =
      typeof maxTokens === 'number' && Number.isFinite(maxTokens)
        ? Math.min(4096, Math.max(1, Math.floor(maxTokens)))
        : 2048;

    let llamaRes: Response | null = null;
    try {
      llamaRes = await fetch(`${llamafileEndpoint()}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: formattedMessages,
          temperature: safeTemperature,
          max_tokens: safeMaxTokens,
          stream: false,
        }),
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      llamaRes = null;
    }

    if (!llamaRes || !llamaRes.ok) {
      // Erro explícito: nada de resposta enlatada disfarçada de sucesso.
      throw new ApiError(
        503,
        'LOCAL_AI_UNAVAILABLE',
        'A IA local (Llamafile) não está ativa no servidor.',
        { isLocal: false, fallbackAvailable: true }
      );
    }

    const data: any = await llamaRes.json().catch(() => null);
    const outputText = data?.choices?.[0]?.message?.content || data?.content || '';
    if (!outputText) {
      throw new ApiError(502, 'AI_EMPTY_RESPONSE', 'A IA local não retornou texto.');
    }
    return res.json({ success: true, text: outputText, isLocal: true, source: 'llamafile' });
  } catch (err) {
    return sendApiError(res, err);
  }
}

export default async function handler(req: any, res: any) {
  return handleAIChat(req, res);
}
