/**
 * Armazenamento de access tokens do Google por ferramenta/escopo (Fase 0).
 *
 * Regras:
 * - Um registro por ferramenta ('google' = profile+email, 'youtube' =
 *   youtube.readonly). Token de uma ferramenta NUNCA é copiado para outra:
 *   o login base não marca o YouTube como conectado.
 * - Cada registro guarda escopos concedidos (os pedidos no fluxo), identidade
 *   (uid/e-mail), obtainedAt e expiresAt. O Firebase não expõe expires_in do
 *   access token, então assumimos ~1h (validade típica do Google) e
 *   registramos isso em `expiryAssumed`.
 * - Leitura ignora (e apaga) token expirado, sem o escopo exigido ou de
 *   outro usuário.
 * - Persistência em sessionStorage (+ memória como fallback): sobrevive ao
 *   redirect de login na mesma aba, mas não fica gravado no disco como o
 *   localStorage. Se sessionStorage estiver bloqueado, fica só em memória e
 *   um redirect pode perder o token — o status então aparece desconectado,
 *   nunca fingido. Chaves legadas em localStorage são apagadas na leitura.
 * - Desconectar apaga todas as chaves de token/identidade Google/YouTube/
 *   Music (novas e legadas) e revoga no Google em best-effort (keepalive,
 *   sem travar a UI).
 */

export type TokenTool = 'google' | 'youtube' | 'classroom';

export const GOOGLE_PROFILE_SCOPES = [
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/userinfo.email',
] as const;

export const YOUTUBE_SCOPES = [
  'https://www.googleapis.com/auth/youtube.readonly',
] as const;

export interface StoredToken {
  tool: TokenTool;
  accessToken: string;
  scopes: string[];
  uid: string | null;
  email: string | null;
  obtainedAt: number;
  expiresAt: number;
  /** true quando expiresAt foi assumido (~1h) por falta de expires_in. */
  expiryAssumed: boolean;
}

export interface TokenStatus {
  connected: boolean;
  expiresAt: number | null;
  scopes: string[];
  email: string | null;
}

export const TOKEN_CHANGED_EVENT = 'synapse:tokens-changed';

const STORAGE_PREFIX = 'synapse_token_v1:';
const ASSUMED_TTL_MS = 60 * 60 * 1000;
const EXPIRY_SKEW_MS = 30 * 1000;

/** Chaves antigas (localStorage) que guardavam token/identidade sem escopo. */
const LEGACY_KEYS = [
  'synapse_google_access_token',
  'synapse_google_id_token',
  'synapse_youtube_token',
  'synapse_google_music_token',
  'synapse_google_music_email',
  'synapse_auth_session_v2',
  'synapse_guest_session_active',
];

const memoryStore = new Map<TokenTool, StoredToken>();

const storageKey = (tool: TokenTool) => `${STORAGE_PREFIX}${tool}`;

function emitChanged(tool: TokenTool | 'all') {
  try {
    window.dispatchEvent(new CustomEvent(TOKEN_CHANGED_EVENT, { detail: { tool } }));
  } catch {
    // Ambiente sem window: nada a notificar.
  }
}

/** Apaga as chaves legadas de token/identidade dos dois storages. */
export function purgeLegacyTokenKeys(): void {
  for (const store of [safeLocalStorage(), safeSessionStorage()]) {
    if (!store) continue;
    for (const key of LEGACY_KEYS) {
      try {
        store.removeItem(key);
      } catch {
        // Storage indisponível: segue sem travar.
      }
    }
  }
}

function safeLocalStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function safeSessionStorage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function readRecord(tool: TokenTool): StoredToken | null {
  const fromMemory = memoryStore.get(tool);
  if (fromMemory) return fromMemory;
  const store = safeSessionStorage();
  if (!store) return null;
  try {
    const raw = store.getItem(storageKey(tool));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredToken;
    if (!parsed || typeof parsed.accessToken !== 'string' || !parsed.accessToken) {
      store.removeItem(storageKey(tool));
      return null;
    }
    memoryStore.set(tool, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function writeRecord(record: StoredToken): void {
  memoryStore.set(record.tool, record);
  const store = safeSessionStorage();
  if (store) {
    try {
      store.setItem(storageKey(record.tool), JSON.stringify(record));
    } catch {
      // Sem sessionStorage, o registro vive só em memória nesta aba.
    }
  }
}

function removeRecord(tool: TokenTool): StoredToken | null {
  const existing = readRecord(tool);
  memoryStore.delete(tool);
  const store = safeSessionStorage();
  if (store) {
    try {
      store.removeItem(storageKey(tool));
    } catch {
      // Ignora: memória já foi limpa.
    }
  }
  return existing;
}

export interface StoreTokenInput {
  accessToken: string;
  scopes: readonly string[];
  uid?: string | null;
  email?: string | null;
  /** expires_in do provedor, quando ele informar. */
  expiresInSeconds?: number | null;
}

export function storeToken(tool: TokenTool, input: StoreTokenInput): StoredToken | null {
  if (!input.accessToken) return null;
  purgeLegacyTokenKeys();
  const obtainedAt = Date.now();
  const hasProviderExpiry =
    typeof input.expiresInSeconds === 'number' && input.expiresInSeconds > 0;
  const record: StoredToken = {
    tool,
    accessToken: input.accessToken,
    scopes: [...input.scopes],
    uid: input.uid || null,
    email: input.email || null,
    obtainedAt,
    expiresAt: obtainedAt + (hasProviderExpiry ? input.expiresInSeconds! * 1000 : ASSUMED_TTL_MS),
    expiryAssumed: !hasProviderExpiry,
  };
  writeRecord(record);
  emitChanged(tool);
  return record;
}

export interface GetTokenOptions {
  /** Se informado, token de outro usuário é descartado. */
  uid?: string | null;
  /** Escopos que o registro precisa conter para ser aceito. */
  requiredScopes?: readonly string[];
}

/**
 * Retorna o registro somente se estiver válido: não expirado, com os escopos
 * exigidos e pertencente ao usuário informado. Registro inválido é apagado.
 */
export function getTokenRecord(tool: TokenTool, options: GetTokenOptions = {}): StoredToken | null {
  purgeLegacyTokenKeys();
  const record = readRecord(tool);
  if (!record) return null;

  const expired = Date.now() >= record.expiresAt - EXPIRY_SKEW_MS;
  const wrongUser = Boolean(options.uid && record.uid && record.uid !== options.uid);
  const missingScope = (options.requiredScopes || []).some(
    (scope) => !record.scopes.includes(scope)
  );
  if (expired || wrongUser || missingScope) {
    removeRecord(tool);
    emitChanged(tool);
    return null;
  }
  return record;
}

export interface GrantedScopesResult {
  /** null quando o tokeninfo não respondeu (rede/CORS): não inventar concessão. */
  scopes: string[] | null;
  expiresInSeconds: number | null;
}

/**
 * Confere no Google os escopos REALMENTE concedidos ao access token.
 * No consentimento granular o usuário pode desmarcar youtube.readonly e o
 * Firebase ainda devolve um token válido (só profile/email): gravar os
 * escopos pedidos como se fossem concedidos fazia o player dizer conectado
 * e a biblioteca responder 403. Tokeninfo é a fonte da verdade.
 */
export async function fetchGrantedScopes(accessToken: string): Promise<GrantedScopesResult> {
  try {
    const res = await fetch('https://oauth2.googleapis.com/tokeninfo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ access_token: accessToken }).toString(),
    });
    if (!res.ok) return { scopes: null, expiresInSeconds: null };
    const data: any = await res.json().catch(() => ({}));
    const scopes = typeof data.scope === 'string' ? data.scope.split(/\s+/).filter(Boolean) : null;
    const expires = Number(data.expires_in);
    return { scopes, expiresInSeconds: Number.isFinite(expires) && expires > 0 ? expires : null };
  } catch {
    return { scopes: null, expiresInSeconds: null };
  }
}

export function getValidToken(tool: TokenTool, options: GetTokenOptions = {}): string | null {
  return getTokenRecord(tool, options)?.accessToken || null;
}

export function getTokenStatus(tool: TokenTool, options: GetTokenOptions = {}): TokenStatus {
  const record = getTokenRecord(tool, options);
  if (!record) return { connected: false, expiresAt: null, scopes: [], email: null };
  return {
    connected: true,
    expiresAt: record.expiresAt,
    scopes: record.scopes,
    email: record.email,
  };
}

/** Revogação best-effort no Google; nunca rejeita nem trava a UI. */
export function revokeAccessToken(accessToken: string): void {
  if (!accessToken) return;
  try {
    void fetch('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: accessToken }).toString(),
      // Sobrevive ao reload controlado da troca de identidade.
      keepalive: true,
    }).catch(() => {
      // Best-effort: o token local já foi apagado de qualquer forma.
    });
  } catch {
    // Idem.
  }
}

/** Apaga o token de uma ferramenta (e as chaves legadas relacionadas). */
export function clearToken(tool: TokenTool, options: { revoke?: boolean } = {}): void {
  const existing = removeRecord(tool);
  purgeLegacyTokenKeys();
  emitChanged(tool);
  if (options.revoke && existing) revokeAccessToken(existing.accessToken);
}

/**
 * Desconexão completa: apaga TODOS os registros de token e chaves legadas de
 * identidade Google/YouTube/Music, revogando cada token distinto.
 */
export function clearAllTokens(options: { revoke?: boolean } = {}): void {
  const tokens = new Set<string>();
  const tools = new Set<TokenTool>(memoryStore.keys());
  const store = safeSessionStorage();
  if (store) {
    try {
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (key && key.startsWith(STORAGE_PREFIX)) {
          tools.add(key.slice(STORAGE_PREFIX.length) as TokenTool);
        }
      }
    } catch {
      // Segue com o que está em memória.
    }
  }
  for (const tool of tools) {
    const existing = removeRecord(tool);
    if (existing) tokens.add(existing.accessToken);
  }
  memoryStore.clear();
  purgeLegacyTokenKeys();
  emitChanged('all');
  if (options.revoke) {
    tokens.forEach((token) => revokeAccessToken(token));
  }
}
