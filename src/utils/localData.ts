/**
 * Namespace de dados locais por usuário no mesmo navegador (Fase 0).
 *
 * O restante do app lê/grava chaves fixas `synapse_*` no localStorage
 * (cursos, agenda, chat, meta por estação etc.) e carrega esses dados na
 * montagem. Para não misturar usuários num aparelho compartilhado:
 *
 * - `synapse_local_owner_v1` registra de quem são as chaves ativas
 *   ('guest' = visitante/modo local, ou o uid do Google).
 * - Na troca de identidade, as chaves ativas do dono anterior são arquivadas
 *   em `synapse_archive_v1:<dono>:<chave>` e o arquivo do novo dono é
 *   restaurado para as chaves ativas (ou fica vazio honesto, sem arquivo).
 *   O arquivo restaurado é removido (move, não copia) para não duplicar o
 *   consumo de quota à toa.
 * - Tokens/identidade, segredos (chave Gemini própria) e caches públicos
 *   nunca entram no snapshot; segredo ativo é apagado na troca.
 * - Dados legados sem marcador de dono são tratados como do visitante:
 *   conectar o Google pela primeira vez NÃO adota silenciosamente esses
 *   dados para a conta; eles ficam arquivados no namespace do visitante e
 *   voltam ao sair. Migração visitante -> conta só com ação explícita
 *   futura, nunca automática.
 *
 * Limites: como o App e vários componentes leem o localStorage só na
 * montagem, quem chama deve recarregar a página após uma troca efetiva
 * (changed=true) para reler o namespace — ver AuthContext. Se o
 * localStorage estiver sem quota para arquivar, a troca é abortada com
 * rollback e erro retornado, em vez de apagar dados destrutivamente.
 */

export const GUEST_OWNER_ID = 'guest';
export const ACTIVE_OWNER_KEY = 'synapse_local_owner_v1';

const ARCHIVE_PREFIX = 'synapse_archive_v1:';

/** Chaves que nunca são dados de estudo do usuário. */
const EXCLUDED_KEYS = new Set([
  ACTIVE_OWNER_KEY,
  'synapse_auth_session_v2',
  'synapse_guest_session_active',
  'synapse_session_expired_msg',
  'synapse_custom_gemini_key',
  'synapse_concursos_index_v7',
]);

const EXCLUDED_PREFIXES = [
  ARCHIVE_PREFIX,
  'synapse_token_v1:',
  'synapse_google_',
  'synapse_youtube_',
  'synapse_concursos_index',
];

/** Segredos ativos apagados (não arquivados) na troca de identidade. */
const SECRET_KEYS = ['synapse_custom_gemini_key'];

function isPersonalLocalKey(key: string): boolean {
  if (!key.startsWith('synapse_')) return false;
  if (EXCLUDED_KEYS.has(key)) return false;
  return !EXCLUDED_PREFIXES.some((prefix) => key.startsWith(prefix));
}

function normalizeOwnerId(ownerId: string): string {
  const cleaned = (ownerId || GUEST_OWNER_ID).replace(/[^A-Za-z0-9_-]/g, '_');
  return cleaned || GUEST_OWNER_ID;
}

function archiveKey(ownerId: string, key: string): string {
  return `${ARCHIVE_PREFIX}${normalizeOwnerId(ownerId)}:${key}`;
}

function listKeys(): string[] {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key) keys.push(key);
  }
  return keys;
}

function snapshotActive(): Map<string, string> {
  const entries = new Map<string, string>();
  for (const key of listKeys()) {
    if (!isPersonalLocalKey(key)) continue;
    const value = localStorage.getItem(key);
    if (value !== null) entries.set(key, value);
  }
  return entries;
}

function snapshotArchive(ownerId: string): Map<string, string> {
  const prefix = `${ARCHIVE_PREFIX}${normalizeOwnerId(ownerId)}:`;
  const entries = new Map<string, string>();
  for (const key of listKeys()) {
    if (!key.startsWith(prefix)) continue;
    const originalKey = key.slice(prefix.length);
    if (!isPersonalLocalKey(originalKey)) continue;
    const value = localStorage.getItem(key);
    if (value !== null) entries.set(originalKey, value);
  }
  return entries;
}

function clearActivePersonal(): void {
  for (const key of listKeys()) {
    if (isPersonalLocalKey(key)) localStorage.removeItem(key);
  }
  for (const key of SECRET_KEYS) localStorage.removeItem(key);
}

function writeActive(entries: Map<string, string>): void {
  entries.forEach((value, key) => localStorage.setItem(key, value));
}

function replaceArchive(ownerId: string, entries: Map<string, string>): void {
  const prefix = `${ARCHIVE_PREFIX}${normalizeOwnerId(ownerId)}:`;
  for (const key of listKeys()) {
    if (key.startsWith(prefix)) localStorage.removeItem(key);
  }
  entries.forEach((value, key) => localStorage.setItem(archiveKey(ownerId, key), value));
}

export function getActiveOwnerId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_OWNER_KEY);
  } catch {
    return null;
  }
}

export interface NamespaceSwitchResult {
  ok: boolean;
  /** true quando as chaves ativas trocaram de dono (requer reload). */
  changed: boolean;
  previousOwnerId: string | null;
  ownerId: string;
  error?: string;
}

/**
 * Garante que as chaves ativas pertencem a `ownerId`, arquivando as do dono
 * anterior e restaurando as do novo dono. Idempotente para o mesmo dono.
 */
export function ensureLocalNamespace(ownerId: string): NamespaceSwitchResult {
  const owner = normalizeOwnerId(ownerId);
  let previous: string | null = null;
  try {
    previous = getActiveOwnerId();

    if (previous === owner) {
      return { ok: true, changed: false, previousOwnerId: previous, ownerId: owner };
    }

    if (previous === null && owner === GUEST_OWNER_ID) {
      // Primeira execução: dados legados são do visitante, sem reload.
      localStorage.setItem(ACTIVE_OWNER_KEY, owner);
      return { ok: true, changed: false, previousOwnerId: null, ownerId: owner };
    }

    // Sem marcador, o conteúdo ativo é legado do visitante — nunca adotado
    // silenciosamente pela conta Google que acabou de entrar.
    const previousOwner = previous === null ? GUEST_OWNER_ID : normalizeOwnerId(previous);
    const activeSnapshot = snapshotActive();
    const incomingSnapshot = snapshotArchive(owner);
    const previousArchiveSnapshot = snapshotArchive(previousOwner);

    try {
      // Libera o arquivo do novo dono (já em memória) antes de arquivar o
      // anterior, para reduzir o pico de quota.
      replaceArchive(owner, new Map());
      replaceArchive(previousOwner, activeSnapshot);
      clearActivePersonal();
      writeActive(incomingSnapshot);
      localStorage.setItem(ACTIVE_OWNER_KEY, owner);
    } catch (err) {
      // Rollback best-effort: volta ao estado anterior em vez de apagar.
      try {
        clearActivePersonal();
        writeActive(activeSnapshot);
        replaceArchive(previousOwner, previousArchiveSnapshot);
        replaceArchive(owner, incomingSnapshot);
        if (previous === null) localStorage.removeItem(ACTIVE_OWNER_KEY);
        else localStorage.setItem(ACTIVE_OWNER_KEY, previous);
      } catch {
        // Se nem o rollback couber, o erro original é o que importa relatar.
      }
      throw err;
    }

    return { ok: true, changed: true, previousOwnerId: previous, ownerId: owner };
  } catch (err) {
    return {
      ok: false,
      changed: false,
      previousOwnerId: previous,
      ownerId: owner,
      error:
        err instanceof Error
          ? err.message
          : 'Falha ao separar os dados locais por usuário.',
    };
  }
}
