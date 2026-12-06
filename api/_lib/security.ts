// Segurança compartilhada entre o backend Node (server.ts) e as funções
// serverless (api/**). A pasta _lib (prefixo "_") não vira rota na Vercel.
//
// - Autenticação: valida Firebase ID Token (JWT RS256) com os certificados
//   públicos do Google, sem nenhum segredo novo no servidor.
// - Rate-limit em memória por IP/dispositivo (visitante) e por uid
//   (autenticado), com teto global para proteger a cota da chave de IA.
//   Em serverless o limite é por instância; um limite distribuído
//   (WAF/Redis) continua recomendado antes de divulgar em escala.
// - Allowlist de modelos Gemini: o cliente nunca escolhe modelo livre.
// - Guarda anti-SSRF para buscar URL pública (summarize-url).
import crypto from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export interface AuthUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}

export class ApiError extends Error {
  status: number;
  code: string;
  extra?: Record<string, unknown>;
  constructor(status: number, code: string, message: string, extra?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const TIPO_BY_CODE: Record<string, string> = {
  QUOTA_EXCEEDED: 'quota_excedida',
  RATE_LIMITED: 'rate_limit',
  AUTH_REQUIRED: 'nao_autenticado',
  INVALID_TOKEN: 'nao_autenticado',
  CONFIG_ERROR: 'erro_config',
};

export function sendApiError(res: any, err: unknown): void {
  if (res.headersSent) return;
  const apiErr =
    err instanceof ApiError
      ? err
      : new ApiError(500, 'INTERNAL_ERROR', 'Erro interno do servidor. Tente novamente.');
  if (!(err instanceof ApiError)) console.error('[SYNAPSE API] Erro inesperado:', err);
  res.status(apiErr.status).json({
    success: false,
    erro: true,
    tipo: TIPO_BY_CODE[apiErr.code] || 'erro_temporario',
    error: { code: apiErr.code, message: apiErr.message },
    mensagem: apiErr.message,
    ...(apiErr.extra || {}),
  });
}

// ---------------------------------------------------------------------------
// Chaves de servidor (sem prefixo VITE_, sem reaproveitar chave entre APIs)
// ---------------------------------------------------------------------------
export function geminiApiKey(): string | null {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  return key || null;
}

export function youtubeApiKey(): string | null {
  const key = (process.env.YOUTUBE_API_KEY || '').trim();
  return key || null;
}

export function requireGeminiApiKey(): string {
  const key = geminiApiKey();
  if (!key) {
    throw new ApiError(
      500,
      'CONFIG_ERROR',
      'Chave GEMINI_API_KEY não configurada no ambiente do servidor.'
    );
  }
  return key;
}

// ---------------------------------------------------------------------------
// CORS: a API é same-origin. Só reflete Origin configurada (APP_URL) ou
// localhost de desenvolvimento; nada de Access-Control-Allow-Origin: *.
// ---------------------------------------------------------------------------
export function applyCors(req: any, res: any, methods = 'GET, POST, OPTIONS'): boolean {
  const origin = typeof req.headers?.origin === 'string' ? req.headers.origin : '';
  if (origin) {
    let allowed = false;
    try {
      const parsed = new URL(origin);
      const appUrl = (process.env.APP_URL || '').trim();
      if (appUrl && origin === new URL(appUrl).origin) allowed = true;
      if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') allowed = true;
    } catch {
      allowed = false;
    }
    if (allowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', methods);
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Firebase-Id-Token, X-Synapse-Device-Id'
      );
    }
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return true;
  }
  return false;
}

export function requireMethod(req: any, method: string): void {
  if (req.method !== method) {
    throw new ApiError(405, 'METHOD_NOT_ALLOWED', `Método não permitido. Utilize ${method}.`);
  }
}

// Teto de tamanho do corpo JSON (serverless não tem o parser do Express).
export function assertJsonBodySize(req: any, maxBytes: number): void {
  const declared = Number(req.headers?.['content-length'] || 0);
  let size = Number.isFinite(declared) ? declared : 0;
  if (!size && req.body != null) {
    try {
      size = Buffer.byteLength(JSON.stringify(req.body), 'utf8');
    } catch {
      size = maxBytes + 1;
    }
  }
  if (size > maxBytes) {
    throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Corpo da requisição acima do tamanho permitido.');
  }
}

// ---------------------------------------------------------------------------
// Firebase ID Token (RS256 via certificados públicos do securetoken)
// ---------------------------------------------------------------------------
const DEFAULT_FIREBASE_PROJECT_ID = 'gen-lang-client-0592683985';
const CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

function firebaseProjectId(): string {
  const fromEnv = (process.env.FIREBASE_PROJECT_ID || '').trim();
  return /^[a-z0-9][a-z0-9-]{4,62}$/.test(fromEnv) ? fromEnv : DEFAULT_FIREBASE_PROJECT_ID;
}

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
  fetchedAt: number;
}
let certCache: CertCache | null = null;

async function fetchCerts(force: boolean): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && !force && certCache.expiresAt > now) return certCache.certs;
  // Evita martelar o endpoint de certificados com kids inventados.
  if (certCache && force && now - certCache.fetchedAt < 60_000) return certCache.certs;
  let response: Response;
  try {
    response = await fetch(CERTS_URL, { signal: AbortSignal.timeout(5000) });
  } catch {
    throw new ApiError(503, 'AUTH_UNAVAILABLE', 'Não foi possível validar a sessão agora.');
  }
  if (!response.ok) {
    throw new ApiError(503, 'AUTH_UNAVAILABLE', 'Não foi possível validar a sessão agora.');
  }
  const certs = (await response.json()) as Record<string, string>;
  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 60 * 60 * 1000;
  certCache = { certs, fetchedAt: now, expiresAt: now + Math.min(maxAgeMs, 24 * 60 * 60 * 1000) };
  return certs;
}

function decodeJsonSegment(segment: string): any {
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
}

export async function verifyFirebaseIdToken(token: string): Promise<AuthUser> {
  const invalid = () =>
    new ApiError(401, 'INVALID_TOKEN', 'Sessão inválida ou expirada. Conecte sua conta novamente.');
  if (!token || token.length > 8192) throw invalid();
  const parts = token.split('.');
  if (parts.length !== 3) throw invalid();

  let header: any;
  let payload: any;
  try {
    header = decodeJsonSegment(parts[0]);
    payload = decodeJsonSegment(parts[1]);
  } catch {
    throw invalid();
  }
  if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string') throw invalid();
  if (header.typ && header.typ !== 'JWT') throw invalid();

  const projectId = firebaseProjectId();
  const nowSec = Math.floor(Date.now() / 1000);
  const skewSec = 60;
  if (!payload || typeof payload !== 'object') throw invalid();
  if (payload.aud !== projectId) throw invalid();
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) throw invalid();
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) throw invalid();
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec - skewSec) throw invalid();
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + skewSec) throw invalid();
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + skewSec) {
    throw invalid();
  }

  let certs = await fetchCerts(false);
  let pem = certs[header.kid];
  if (!pem) {
    certs = await fetchCerts(true);
    pem = certs[header.kid];
  }
  if (!pem) throw invalid();

  let verified = false;
  try {
    const publicKey = new crypto.X509Certificate(pem).publicKey;
    verified = crypto.verify(
      'sha256',
      Buffer.from(`${parts[0]}.${parts[1]}`, 'utf8'),
      { key: publicKey, padding: crypto.constants.RSA_PKCS1_PADDING },
      Buffer.from(parts[2], 'base64url')
    );
  } catch {
    verified = false;
  }
  if (!verified) throw invalid();

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : null,
    emailVerified: payload.email_verified === true,
  };
}

// O frontend deve enviar o Firebase ID Token em Authorization: Bearer <token>
// (rotas de IA) ou X-Firebase-Id-Token (rotas em que Authorization já carrega
// o token OAuth do Google/YouTube). Token OAuth do Google não é JWT e nunca
// é aceito como sessão do SYNAPSE.
export function extractFirebaseToken(
  req: any,
  opts: { allowAuthorization: boolean }
): string | null {
  const dedicated = req.headers?.['x-firebase-id-token'];
  if (typeof dedicated === 'string' && dedicated.trim()) return dedicated.trim();
  if (!opts.allowAuthorization) return null;
  const authHeader = req.headers?.authorization;
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  // Só trata como ID Token se tiver formato de JWT; outro Bearer é ignorado
  // aqui (ex.: token OAuth do Google enviado para outra finalidade).
  return token.split('.').length === 3 ? token : null;
}

export async function authenticate(
  req: any,
  opts: { required: boolean; allowAuthorization?: boolean; reason?: string }
): Promise<AuthUser | null> {
  const token = extractFirebaseToken(req, {
    allowAuthorization: opts.allowAuthorization !== false,
  });
  if (!token) {
    if (opts.required) {
      throw new ApiError(
        401,
        'AUTH_REQUIRED',
        opts.reason ||
          'Conecte sua conta Google no SYNAPSE para usar este recurso.'
      );
    }
    return null;
  }
  // Token apresentado mas inválido/expirado é erro explícito, não visitante.
  return verifyFirebaseIdToken(token);
}

// ---------------------------------------------------------------------------
// Rate-limit (janela fixa, em memória por instância)
// ---------------------------------------------------------------------------
export interface RateLimitTier {
  perMinute: number;
  perHour: number;
}

export const RATE_LIMITS = {
  // Texto barato (chat/tutor sem grounding, modelo leve).
  cheapText: {
    visitor: { perMinute: 15, perHour: 100 },
    authenticated: { perMinute: 60, perHour: 600 },
    globalPerMinute: 300,
  },
  // Caro: grounding/busca, modelo Pro, prompt longo, síntese, resumo de URL.
  expensive: {
    visitor: { perMinute: 0, perHour: 0 },
    authenticated: { perMinute: 10, perHour: 60 },
    globalPerMinute: 120,
  },
  transcribe: {
    visitor: { perMinute: 0, perHour: 0 },
    authenticated: { perMinute: 6, perHour: 30 },
    globalPerMinute: 60,
  },
  videoGenerate: {
    visitor: { perMinute: 0, perHour: 0 },
    authenticated: { perMinute: 2, perHour: 10 },
    globalPerMinute: 20,
  },
  videoPoll: {
    visitor: { perMinute: 0, perHour: 0 },
    authenticated: { perMinute: 60, perHour: 600 },
    globalPerMinute: 300,
  },
  // Rotas que gastam cota da YouTube Data API ou chamam APIs do Google
  // com o token do próprio usuário.
  youtube: {
    visitor: { perMinute: 20, perHour: 200 },
    authenticated: { perMinute: 60, perHour: 600 },
    globalPerMinute: 300,
  },
  concursos: {
    visitor: { perMinute: 30, perHour: 300 },
    authenticated: { perMinute: 60, perHour: 600 },
    globalPerMinute: 300,
  },
} as const;

interface BucketEntry {
  windowStart: number;
  count: number;
}
const rateStore: Map<string, BucketEntry> = ((globalThis as any).__synapseRateStore ??=
  new Map<string, BucketEntry>());

export function clientIp(req: any): string {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    // Atrás de Vercel/Cloud Run o primeiro item é o IP do cliente visto
    // pela plataforma. Sem proxy confiável ele é forjável; por isso existe
    // também o teto global por rota.
    return forwarded.split(',')[0].trim().slice(0, 64) || 'unknown';
  }
  const remote = req.socket?.remoteAddress || req.connection?.remoteAddress || '';
  return String(remote).slice(0, 64) || 'unknown';
}

function deviceKey(req: any): string | null {
  const raw = req.headers?.['x-synapse-device-id'];
  if (typeof raw !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(raw.trim())) return null;
  return crypto.createHash('sha256').update(raw.trim()).digest('hex').slice(0, 16);
}

function hitBucket(key: string, windowMs: number, limit: number, now: number): number | null {
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const storeKey = `${key}:${windowMs}:${windowStart}`;
  const entry = rateStore.get(storeKey);
  const count = (entry?.count || 0) + 1;
  rateStore.set(storeKey, { windowStart, count });
  if (rateStore.size > 10000) {
    for (const [k, v] of rateStore) {
      if (now - v.windowStart > 2 * 60 * 60 * 1000) rateStore.delete(k);
    }
  }
  if (count > limit) return Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000));
  return null;
}

export function enforceRateLimit(
  req: any,
  res: any,
  bucket: string,
  auth: AuthUser | null,
  tiers: {
    visitor: RateLimitTier;
    authenticated: RateLimitTier;
    globalPerMinute?: number;
  }
): void {
  const now = Date.now();
  const tier = auth ? tiers.authenticated : tiers.visitor;
  const identities = auth
    ? [`${bucket}:uid:${auth.uid}`]
    : [`${bucket}:ip:${clientIp(req)}`];
  if (!auth) {
    const device = deviceKey(req);
    if (device) identities.push(`${bucket}:device:${device}`);
  }
  let retryAfter: number | null = null;
  for (const identity of identities) {
    retryAfter ??= hitBucket(identity, 60_000, tier.perMinute, now);
    retryAfter ??= hitBucket(identity, 3_600_000, tier.perHour, now);
  }
  if (tiers.globalPerMinute) {
    retryAfter ??= hitBucket(`${bucket}:global`, 60_000, tiers.globalPerMinute, now);
  }
  if (retryAfter !== null) {
    res.setHeader('Retry-After', String(retryAfter));
    throw new ApiError(
      429,
      'RATE_LIMITED',
      'Muitas requisições em pouco tempo. Aguarde um instante e tente novamente.'
    );
  }
}

// ---------------------------------------------------------------------------
// Modelos Gemini: allowlist fechada, mapeamento de apelidos/legados
// ---------------------------------------------------------------------------
export const GEMINI_MODELS = {
  lite: 'gemini-3.1-flash-lite',
  flash: 'gemini-3.8-flash',
  pro: 'gemini-3.1-pro-preview',
} as const;

const MODEL_ALIASES: Record<string, keyof typeof GEMINI_MODELS> = {
  lite: 'lite',
  flash: 'flash',
  pro: 'pro',
  'gemini-3.1-flash-lite': 'lite',
  'gemini-3.8-flash': 'flash',
  'gemini-3.1-pro-preview': 'pro',
  'gemini-flash-latest': 'flash',
  // Modelos antigos citados por clientes velhos caem no leve, nunca num
  // modelo livre escolhido pelo cliente.
  'gemini-2.5-flash': 'lite',
  'gemini-2.0-flash': 'lite',
  'gemini-1.5-flash': 'lite',
  'gemini-3.5-flash': 'lite',
  'gemini-3.6-flash': 'lite',
  'gemini-3.7-flash': 'lite',
};

export interface ResolvedModel {
  model: string;
  tier: 'cheap' | 'expensive';
  downgradedForVisitor: boolean;
}

export function resolveGeminiModel(
  requested: unknown,
  auth: AuthUser | null
): ResolvedModel {
  if (requested == null || requested === '') {
    return { model: GEMINI_MODELS.lite, tier: 'cheap', downgradedForVisitor: false };
  }
  if (typeof requested !== 'string' || !(requested in MODEL_ALIASES)) {
    throw new ApiError(400, 'MODEL_NOT_ALLOWED', 'Modelo de IA não permitido.');
  }
  const kind = MODEL_ALIASES[requested];
  if (kind === 'pro') {
    if (!auth) {
      throw new ApiError(
        401,
        'AUTH_REQUIRED',
        'O modelo Pro exige conta conectada. Conecte sua conta Google no SYNAPSE.'
      );
    }
    return { model: GEMINI_MODELS.pro, tier: 'expensive', downgradedForVisitor: false };
  }
  if (kind === 'flash' && !auth) {
    // Visitante usa só o modelo leve; o chat continua funcionando.
    return { model: GEMINI_MODELS.lite, tier: 'cheap', downgradedForVisitor: true };
  }
  return { model: GEMINI_MODELS[kind], tier: 'cheap', downgradedForVisitor: false };
}

// ---------------------------------------------------------------------------
// Entrada de texto da IA: tetos de prompt/histórico e classificação de custo
// ---------------------------------------------------------------------------
export const AI_LIMITS = {
  maxMessages: 100,
  visitorInputChars: 24_000,
  authenticatedInputChars: 170_000,
  expensiveInputChars: 20_000,
  systemInstructionChars: 8_000,
  responseSchemaChars: 20_000,
} as const;

export interface GeminiRequest {
  contents: any;
  config: Record<string, any>;
  model: string;
  tier: 'cheap' | 'expensive';
  totalInputChars: number;
}

export function buildGeminiRequest(body: any, auth: AuthUser | null): GeminiRequest {
  const {
    prompt,
    history,
    messages,
    systemInstruction,
    responseMimeType,
    responseSchema,
    model,
    useSearchGrounding,
    useMapsGrounding,
  } = body || {};

  const resolved = resolveGeminiModel(model, auth);
  const grounding = useSearchGrounding === true || useMapsGrounding === true;
  if (grounding && !auth) {
    throw new ApiError(
      401,
      'AUTH_REQUIRED',
      'Busca fundamentada (grounding) exige conta conectada. Conecte sua conta Google no SYNAPSE.'
    );
  }

  let contents: any;
  let totalInputChars = 0;
  const list = Array.isArray(history) && history.length > 0 ? history : messages;
  if (Array.isArray(list) && list.length > 0) {
    if (list.length > AI_LIMITS.maxMessages) {
      throw new ApiError(
        413,
        'PAYLOAD_TOO_LARGE',
        'Histórico longo demais. Comece uma nova conversa.'
      );
    }
    contents = list.map((msg: any) => {
      const text = String(msg?.text ?? msg?.content ?? '');
      totalInputChars += text.length;
      return {
        role: msg?.role === 'ai' || msg?.role === 'model' || msg?.sender === 'ai' ? 'model' : 'user',
        parts: [{ text }],
      };
    });
    if (typeof prompt === 'string' && prompt.trim()) {
      const last = list[list.length - 1];
      if (!last || (last.text ?? last.content) !== prompt) {
        totalInputChars += prompt.trim().length;
        contents.push({ role: 'user', parts: [{ text: prompt.trim() }] });
      }
    }
  } else if (typeof prompt === 'string' && prompt.trim()) {
    totalInputChars = prompt.trim().length;
    contents = prompt.trim();
  } else {
    throw new ApiError(400, 'INVALID_PROMPT', 'Prompt ou histórico de mensagens é obrigatório.');
  }

  const inputCap = auth ? AI_LIMITS.authenticatedInputChars : AI_LIMITS.visitorInputChars;
  if (totalInputChars > inputCap) {
    throw new ApiError(
      413,
      'PAYLOAD_TOO_LARGE',
      auth
        ? 'Texto longo demais para uma única análise. Divida em partes menores.'
        : 'Texto longo demais para o modo visitante. Conecte sua conta ou reduza o texto.'
    );
  }

  const config: Record<string, any> = {
    maxOutputTokens: auth ? 8192 : 4096,
  };
  if (systemInstruction != null && systemInstruction !== '') {
    if (
      typeof systemInstruction !== 'string' ||
      systemInstruction.length > AI_LIMITS.systemInstructionChars
    ) {
      throw new ApiError(400, 'INVALID_PROMPT', 'Instrução de sistema inválida ou longa demais.');
    }
    config.systemInstruction = systemInstruction;
  }
  if (responseMimeType != null && responseMimeType !== '') {
    if (responseMimeType !== 'application/json' && responseMimeType !== 'text/plain') {
      throw new ApiError(400, 'INVALID_PROMPT', 'Formato de resposta não permitido.');
    }
    config.responseMimeType = responseMimeType;
  }
  if (responseSchema != null) {
    if (typeof responseSchema !== 'object' || Array.isArray(responseSchema)) {
      throw new ApiError(400, 'INVALID_PROMPT', 'Schema de resposta inválido.');
    }
    if (JSON.stringify(responseSchema).length > AI_LIMITS.responseSchemaChars) {
      throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Schema de resposta grande demais.');
    }
    config.responseSchema = responseSchema;
  }
  if (useSearchGrounding === true) config.tools = [{ googleSearch: {} }];
  else if (useMapsGrounding === true) config.tools = [{ googleMaps: {} }];

  const tier: 'cheap' | 'expensive' =
    resolved.tier === 'expensive' ||
    grounding ||
    totalInputChars > AI_LIMITS.expensiveInputChars
      ? 'expensive'
      : 'cheap';
  if (tier === 'expensive' && !auth) {
    throw new ApiError(
      401,
      'AUTH_REQUIRED',
      'Análises longas exigem conta conectada. Conecte sua conta Google no SYNAPSE.'
    );
  }

  return { contents, config, model: resolved.model, tier, totalInputChars };
}

export function mapGeminiError(err: any): ApiError {
  const message = String(err?.message || err || '');
  const status = err?.status || err?.statusCode || err?.response?.status;
  const isQuota =
    status === 429 ||
    message.includes('429') ||
    message.includes('RESOURCE_EXHAUSTED') ||
    message.includes('Quota exceeded') ||
    message.includes('rateLimitExceeded');
  if (isQuota) {
    return new ApiError(
      429,
      'QUOTA_EXCEEDED',
      'Limite de consultas de IA atingido no momento. Tente novamente em alguns minutos.'
    );
  }
  const isUnavailable =
    status === 503 ||
    status === 500 ||
    message.includes('503') ||
    message.includes('UNAVAILABLE') ||
    message.includes('high demand') ||
    message.includes('overloaded');
  if (isUnavailable) {
    return new ApiError(
      503,
      'AI_UNAVAILABLE',
      'Serviço de IA temporariamente indisponível. Tente novamente em instantes.'
    );
  }
  console.error('[SYNAPSE API] Erro do provedor de IA:', message.slice(0, 300));
  return new ApiError(502, 'AI_PROVIDER_ERROR', 'Não foi possível consultar a IA agora.');
}

// ---------------------------------------------------------------------------
// Anti-SSRF: só http/https público, sem credenciais, sem porta customizada,
// sem localhost/IP privado/reservado/metadata. Redirect é seguido manualmente
// revalidando cada destino. Risco residual conhecido: rebinding de DNS entre
// a resolução e a conexão (TOCTOU) — mitigado exigindo autenticação na rota.
// ---------------------------------------------------------------------------
function isPublicIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return false;
  if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
  if (a === 169 && b === 254) return false; // link-local / metadata
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 0) return false; // 192.0.0.0/24 e TEST-NET-1
  if (a === 198 && (b === 18 || b === 19 || b === 51)) return false;
  if (a === 203 && b === 0) return false; // TEST-NET-3
  if (a >= 224) return false; // multicast/reservado/broadcast
  return true;
}

function expandIpv6(ip: string): number[] | null {
  let addr = ip.toLowerCase();
  const mapped = addr.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) {
    const v4 = mapped[1].split('.').map(Number);
    addr = `::ffff:${((v4[0] << 8) | v4[1]).toString(16)}:${((v4[2] << 8) | v4[3]).toString(16)}`;
  }
  const halves = addr.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  if (halves.length === 1 && left.length !== 8) return null;
  const missing = 8 - left.length - right.length;
  if (missing < 0) return null;
  const groups = [...left, ...Array(missing).fill('0'), ...right].map((g) => parseInt(g, 16));
  return groups.length === 8 && groups.every((g) => Number.isInteger(g) && g >= 0 && g <= 0xffff)
    ? groups
    : null;
}

function isPublicIp(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return isPublicIpv4(ip);
  if (kind !== 6) return false;
  const g = expandIpv6(ip);
  if (!g) return false;
  if (g.every((n) => n === 0)) return false; // ::
  if (g.slice(0, 7).every((n) => n === 0) && g[7] === 1) return false; // ::1
  if (g[0] >= 0xfe80 && g[0] <= 0xfebf) return false; // link-local
  if (g[0] >= 0xfc00 && g[0] <= 0xfdff) return false; // unique local
  if (g[0] >= 0xff00) return false; // multicast
  if (g[0] === 0x2001 && g[1] === 0x0db8) return false; // documentação
  if (g[0] === 0x0100 && g[1] === 0 && g[2] === 0 && g[3] === 0) return false; // discard
  // IPv4 mapeado ::ffff:a.b.c.d precisa ser público também.
  if (g.slice(0, 5).every((n) => n === 0) && g[5] === 0xffff) {
    return isPublicIpv4(`${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`);
  }
  if (g[0] === 0x0064 && g[1] === 0xff9b) return false; // NAT64
  return true;
}

export async function assertPublicHttpUrl(raw: unknown): Promise<URL> {
  const reject = () =>
    new ApiError(
      400,
      'URL_NOT_ALLOWED',
      'URL não permitida. Use um endereço público http/https de edital ou página oficial.'
    );
  if (typeof raw !== 'string' || !raw.trim() || raw.length > 2048) throw reject();
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw reject();
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw reject();
  if (url.username || url.password) throw reject();
  if (url.port && url.port !== '80' && url.port !== '443') throw reject();
  const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw reject();
  }
  if (isIP(hostname)) {
    if (!isPublicIp(hostname)) throw reject();
    return url;
  }
  if (!hostname.includes('.')) throw reject(); // nome interno de um rótulo só
  let addresses: Array<{ address: string }>;
  try {
    addresses = await lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new ApiError(422, 'URL_UNREACHABLE', 'Não foi possível resolver o endereço informado.');
  }
  if (!addresses.length || addresses.some((a) => !isPublicIp(a.address))) throw reject();
  return url;
}

export interface PublicFetchResult {
  status: number;
  contentType: string;
  text: string;
  finalUrl: string;
  truncated: boolean;
}

export async function fetchPublicText(
  rawUrl: unknown,
  opts: { timeoutMs?: number; maxBytes?: number; maxRedirects?: number } = {}
): Promise<PublicFetchResult> {
  const maxBytes = opts.maxBytes ?? 512_000;
  const maxRedirects = opts.maxRedirects ?? 3;
  let current = await assertPublicHttpUrl(rawUrl);

  for (let hop = 0; hop <= maxRedirects; hop++) {
    let response: Response;
    try {
      response = await fetch(current, {
        redirect: 'manual',
        signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
        headers: {
          'User-Agent': 'SYNAPSE/1.0 (+resumo de edital solicitado pelo estudante)',
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9',
        },
      });
    } catch {
      throw new ApiError(502, 'URL_UNREACHABLE', 'Não foi possível acessar a página informada.');
    }

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      if (!location || hop === maxRedirects) {
        throw new ApiError(502, 'URL_UNREACHABLE', 'A página redirecionou demais ou sem destino.');
      }
      current = await assertPublicHttpUrl(new URL(location, current).toString());
      continue;
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    const chunks: Uint8Array[] = [];
    let received = 0;
    let truncated = false;
    if (response.body) {
      const reader = response.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        received += value.byteLength;
        if (received > maxBytes) {
          truncated = true;
          await reader.cancel().catch(() => undefined);
          break;
        }
        chunks.push(value);
      }
    }
    const text = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
    return { status: response.status, contentType, text, finalUrl: current.toString(), truncated };
  }
  throw new ApiError(502, 'URL_UNREACHABLE', 'Não foi possível acessar a página informada.');
}

// Validações curtas reutilizadas pelas rotas.
export function assertShortString(
  value: unknown,
  field: string,
  maxLength: number,
  required = false
): string {
  if (value == null || value === '') {
    if (required) throw new ApiError(400, 'INVALID_PARAM', `Parâmetro "${field}" é obrigatório.`);
    return '';
  }
  if (typeof value !== 'string' || value.length > maxLength) {
    throw new ApiError(400, 'INVALID_PARAM', `Parâmetro "${field}" inválido.`);
  }
  return value;
}

export function assertIdPattern(value: unknown, field: string, pattern: RegExp): string {
  if (typeof value !== 'string' || !pattern.test(value)) {
    throw new ApiError(400, 'INVALID_PARAM', `Parâmetro "${field}" inválido.`);
  }
  return value;
}
