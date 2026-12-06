/**
 * Cabeçalhos de autenticação para a API do SYNAPSE (Fase 0).
 *
 * - Usuário Google conectado: envia o Firebase ID Token em
 *   `Authorization: Bearer ...` (o servidor valida assinatura/aud/iss/exp).
 *   É isso que libera rotas caras (grounding, transcrição, síntese, vídeo).
 * - Visitante local: sem token, só um ID de dispositivo estável para o
 *   rate-limit por dispositivo nas rotas baratas. Não é credencial.
 */
import { auth } from '../lib/firebase';

const DEVICE_ID_KEY = 'synapse-device-id';

export function getDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return 'dispositivo-desconhecido';
  }
}

export async function apiAuthHeaders(
  extra: Record<string, string> = {}
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'X-Synapse-Device-Id': getDeviceId(),
    ...extra,
  };
  try {
    const user = auth.currentUser;
    if (user) {
      headers.Authorization = `Bearer ${await user.getIdToken()}`;
    }
  } catch {
    // Sem token válido, a requisição segue como visitante e o servidor
    // decide (rota barata com limite, rota cara com 401 explícito).
  }
  return headers;
}
