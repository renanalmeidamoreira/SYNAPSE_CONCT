/**
 * Cliente Gemini do SYNAPSE.
 * Fase 0 (confiança do dado): falha de IA é ERRO EXPLÍCITO. Não existe
 * resposta enlatada disfarçada de IA, nem JSON inválido salvo como sucesso.
 * Quem chama decide o que mostrar (erro, tentar de novo, banco local rotulado).
 */

import { apiAuthHeaders } from './apiAuth';

export interface GeminiRetryOptions {
  maxRetries?: number;
  initialDelayMs?: number;
  backoffFactor?: number;
  model?: 'gemini-3.1-flash-lite' | 'gemini-3.8-flash' | 'gemini-3.1-pro-preview' | string;
  useSearchGrounding?: boolean;
  useMapsGrounding?: boolean;
}

export interface ChatMessageItem {
  id?: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp?: number;
  groundingMetadata?: {
    webSearchQueries?: string[];
    searchEntryPoint?: { renderedContent?: string };
    groundingChunks?: Array<{
      web?: { uri: string; title: string };
      maps?: { uri: string; title: string; placeId?: string };
    }>;
  };
  modelUsed?: string;
}

export class GeminiUnavailableError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'GeminiUnavailableError';
    this.status = status;
  }
}

function describeFailure(status: number | undefined, serverMessage?: string): string {
  if (status === 429) {
    return 'IA indisponível: limite de uso (cota) atingido no servidor. Nenhuma resposta foi gerada; tente mais tarde.';
  }
  if (status === 401 || status === 403) {
    return 'IA indisponível: o servidor recusou a requisição (autenticação/permissão). Nenhuma resposta foi gerada.';
  }
  if (status && status >= 500) {
    return `IA indisponível: erro no servidor (HTTP ${status}). Nenhuma resposta foi gerada; tente novamente.`;
  }
  if (status) {
    return `IA indisponível: requisição recusada (HTTP ${status})${serverMessage ? ` — ${serverMessage}` : ''}. Nenhuma resposta foi gerada.`;
  }
  return 'IA indisponível: sem conexão com o servidor de IA. Nenhuma resposta foi gerada; verifique a internet e tente novamente.';
}

async function postJson(path: string, body: unknown, timeoutMs: number): Promise<{ res: Response; data: any }> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: await apiAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const contentType = res.headers.get('content-type') || '';
    let data: any = null;
    if (contentType.includes('application/json')) {
      data = await res.json().catch(() => null);
    } else {
      // Ex.: fallback SPA devolvendo HTML — não é resposta da IA.
      await res.text().catch(() => '');
      data = null;
    }
    return { res, data };
  } finally {
    clearTimeout(timeoutId);
  }
}

function extractText(data: any): string | null {
  const text = data?.data?.text || data?.text || data?.message;
  return typeof text === 'string' && text.trim().length > 0 ? text : null;
}

function serverErrorMessage(data: any): string | undefined {
  const msg = data?.error?.message || data?.error || data?.message;
  return typeof msg === 'string' && msg.trim() ? msg.trim() : undefined;
}

export async function callGeminiAPI(
  prompt: string,
  systemInstruction?: string,
  responseMimeType?: string,
  responseSchema?: any,
  options: GeminiRetryOptions = {}
): Promise<string> {
  const maxRetries = options.maxRetries ?? 2;
  let delay = options.initialDelayMs ?? 1000;
  const factor = options.backoffFactor ?? 2;
  let lastError: Error = new GeminiUnavailableError(describeFailure(undefined));

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const { res, data } = await postJson(
        '/api/gemini',
        {
          prompt,
          systemInstruction,
          responseMimeType,
          responseSchema,
          model: options.model || 'gemini-3.1-flash-lite',
          useSearchGrounding: options.useSearchGrounding,
          useMapsGrounding: options.useMapsGrounding,
        },
        25000
      );

      if (res.ok) {
        const generatedText = extractText(data);
        if (generatedText) {
          if (responseMimeType === 'application/json') {
            // JSON inválido não é sucesso: quem pediu JSON recebe erro.
            try {
              JSON.parse(generatedText.replace(/```json/g, '').replace(/```/g, '').trim());
            } catch {
              throw new GeminiUnavailableError(
                'IA respondeu, mas o conteúdo não é JSON válido. Nada foi salvo; tente gerar novamente.'
              );
            }
          }
          return generatedText;
        }
        throw new GeminiUnavailableError(
          'IA indisponível: o servidor respondeu sem texto utilizável. Nenhuma resposta foi gerada.'
        );
      }

      lastError = new GeminiUnavailableError(describeFailure(res.status, serverErrorMessage(data)), res.status);
      const retryable = res.status >= 500;
      if (!retryable || attempt >= maxRetries) throw lastError;
    } catch (err: any) {
      if (err instanceof GeminiUnavailableError) {
        const retryable = (err.status ?? 0) >= 500;
        if (!retryable || attempt >= maxRetries) throw err;
        lastError = err;
      } else {
        // Rede/timeout: pode tentar de novo; no fim, erro explícito.
        lastError = new GeminiUnavailableError(describeFailure(undefined));
        if (attempt >= maxRetries) throw lastError;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
    delay *= factor;
  }
  throw lastError;
}

export const DEFAULT_NATURAL_SYSTEM_PROMPT =
  'Você é a Inteligência Artificial do SYNAPSE, um tutor e companheiro de estudos caloroso, amigável, altamente capacitado e natural. ' +
  'Converse com o estudante de forma natural, acolhedora, inteligente e motivadora, exatamente como as melhores IAs (ChatGPT, Gemini). ' +
  'Se o estudante cumprimentar ("oi", "olá", "boa tarde"), responda com simpatia e disposição. ' +
  'Explique conteúdos difíceis com didática impecável, exemplos do cotidiano, mnemônicos e analogias fáceis de memorizar. ' +
  'Organize respostas longas com formatação Markdown (negrito, tópicos, listas limpas), sempre priorizando clareza e ritmo de leitura.';

/**
 * Chat com streaming (SSE). Se o stream falhar, tenta uma vez o endpoint
 * comum; se ele também falhar, lança erro explícito (sem texto enlatado).
 */
export async function callGeminiStream(
  messages: ChatMessageItem[],
  onChunk: (accumulatedText: string, chunk: string) => void,
  systemInstruction?: string,
  options: GeminiRetryOptions = {}
): Promise<string> {
  const formattedHistory = messages.map((m) => ({
    role: m.sender === 'user' ? 'user' : 'model',
    text: m.text,
  }));
  const activeSystemPrompt = systemInstruction || DEFAULT_NATURAL_SYSTEM_PROMPT;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 40000);
    let res: Response;
    try {
      res = await fetch('/api/gemini/stream', {
        method: 'POST',
        headers: await apiAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          history: formattedHistory,
          systemInstruction: activeSystemPrompt,
          model: options.model || 'gemini-3.1-flash-lite',
          useSearchGrounding: options.useSearchGrounding,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!res.ok || !res.body) {
      throw new GeminiUnavailableError(describeFailure(res.status), res.status);
    }

    const raw = await res.text();
    let accumulated = '';
    let streamError: string | null = null;
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data: ')) continue;
      try {
        const parsed = JSON.parse(trimmed.slice(6));
        if (parsed.text) {
          accumulated += parsed.text;
          onChunk(accumulated, parsed.text);
        } else if (typeof parsed.error === 'string' && parsed.error) {
          streamError = parsed.error;
        }
      } catch {
        // Linha SSE parcial/inválida é ignorada; o total é validado abaixo.
      }
    }

    if (accumulated.trim().length > 0) return accumulated;
    throw new GeminiUnavailableError(
      streamError
        ? `IA indisponível: ${streamError}. Nenhuma resposta foi gerada.`
        : 'IA indisponível: o servidor respondeu sem texto utilizável. Nenhuma resposta foi gerada.'
    );
  } catch {
    // Uma tentativa pelo endpoint comum; se falhar, o erro dele é o resultado.
    const fallback = await callGeminiChat(messages, activeSystemPrompt, options);
    onChunk(fallback.text, fallback.text);
    return fallback.text;
  }
}

/**
 * Chat multi-turno. Falha = exceção explícita (sem resposta de contingência).
 */
export async function callGeminiChat(
  messages: ChatMessageItem[],
  systemInstruction?: string,
  options: GeminiRetryOptions = {}
): Promise<{ text: string; groundingMetadata?: any }> {
  const formattedHistory = messages.map((m) => ({
    role: m.sender === 'user' ? 'user' : 'model',
    text: m.text,
  }));
  const activeSystemPrompt = systemInstruction || DEFAULT_NATURAL_SYSTEM_PROMPT;

  let res: Response;
  let data: any;
  try {
    ({ res, data } = await postJson(
      '/api/gemini',
      {
        history: formattedHistory,
        systemInstruction: activeSystemPrompt,
        model: options.model || 'gemini-3.8-flash',
        useSearchGrounding: options.useSearchGrounding,
        useMapsGrounding: options.useMapsGrounding,
      },
      40000
    ));
  } catch {
    throw new GeminiUnavailableError(describeFailure(undefined));
  }

  if (!res.ok) {
    throw new GeminiUnavailableError(describeFailure(res.status, serverErrorMessage(data)), res.status);
  }
  const text = extractText(data);
  if (!text) {
    throw new GeminiUnavailableError(
      'IA indisponível: o servidor respondeu sem texto utilizável. Nenhuma resposta foi gerada.'
    );
  }
  return {
    text,
    groundingMetadata: data.groundingMetadata || data.data?.groundingMetadata,
  };
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:${blob.type || 'audio/webm'};base64,${btoa(binary)}`;
}

/**
 * Transcrição de áudio. Falha = exceção explícita.
 */
export async function transcribeAudioWithGemini(
  audioBlob: Blob,
  prompt?: string
): Promise<string> {
  const base64Data = await blobToDataUrl(audioBlob);
  let res: Response;
  let data: any;
  try {
    ({ res, data } = await postJson(
      '/api/gemini/transcribe-audio',
      {
        audioBase64: base64Data,
        mimeType: audioBlob.type || 'audio/webm',
        prompt:
          prompt ||
          'Transcreva com precisão o áudio em português, pontuando e destacando conceitos-chave para estudo.',
      },
      60000
    ));
  } catch {
    throw new GeminiUnavailableError(
      'Transcrição indisponível: sem conexão com o servidor de IA. Nada foi transcrito.'
    );
  }
  const text = data?.text || data?.transcription;
  if (res.ok && typeof text === 'string' && text.trim()) return text;
  throw new GeminiUnavailableError(
    `Transcrição indisponível: ${serverErrorMessage(data) || `servidor respondeu HTTP ${res.status}`}. Nada foi transcrito.`,
    res.status
  );
}

/**
 * Veo: início de geração. Falha = exceção explícita.
 */
export async function startVeoVideoGeneration(
  prompt: string,
  aspectRatio: '16:9' | '9:16' = '16:9',
  resolution: '720p' | '1080p' = '720p'
): Promise<{ operationName: string }> {
  const { res, data } = await postJson('/api/generate-video', { prompt, aspectRatio, resolution }, 60000);
  if (!res.ok || !data?.operationName) {
    throw new Error(serverErrorMessage(data) || `Falha ao iniciar geração de vídeo (HTTP ${res.status}).`);
  }
  return { operationName: data.operationName };
}

export async function pollVeoVideoStatus(
  operationName: string
): Promise<{ done: boolean; error?: any }> {
  const { res, data } = await postJson('/api/video-status', { operationName }, 30000);
  if (!res.ok) {
    throw new Error(serverErrorMessage(data) || `Falha ao consultar status do vídeo (HTTP ${res.status}).`);
  }
  return { done: !!data.done, error: data.error };
}

export async function downloadVeoVideoBlob(operationName: string): Promise<Blob> {
  const res = await fetch('/api/video-download', {
    method: 'POST',
    headers: await apiAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ operationName }),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(serverErrorMessage(errorData) || `Falha ao baixar vídeo gerado (HTTP ${res.status}).`);
  }
  return await res.blob();
}

// Global hook for integration
if (typeof window !== 'undefined') {
  (window as any).callGeminiAPI = callGeminiAPI;
  (window as any).callGeminiChat = callGeminiChat;
}
