import {
  collection,
  doc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';

/**
 * Solicitação de criação de estação (19–20/12/2026).
 *
 * Caminho completo no código: aluno solicita → grava em
 * `stationRequests/{id}` com status visível → super admin aprova
 * (nasce estação rascunho do aluno) ou recusa no painel.
 *
 * Estado honesto: a regra Firestore de `stationRequests` está pronta
 * em firestore.rules, mas AINDA NÃO foi publicada — publicar regra é
 * decisão de Renan. Enquanto não publicar, a gravação no servidor é
 * recusada e a solicitação cai para rascunho neste aparelho, com a
 * tela dizendo isso. Nada finge que entrou na fila.
 */
export type StationRequestStatus =
  | 'preparada'
  | 'recebida'
  | 'em-producao'
  | 'entregue'
  | 'recusada';

export interface StationRequestDraft {
  id: string;
  concurso: string;
  cargo: string;
  banca?: string;
  editalUrl?: string;
  disciplinas?: string;
  observacoes?: string;
  /** 'preparada' = rascunho local; demais = fila no servidor. */
  status: StationRequestStatus;
  authorId?: string;
  authorEmail?: string;
  /** Estação rascunho criada na aprovação. */
  stationId?: string;
  adminNote?: string;
  createdAt: number;
  updatedAt?: number;
}

export const STATION_REQUEST_STATUS_LABEL: Record<StationRequestStatus, string> = {
  preparada: 'Preparada neste aparelho · fila ainda não abriu no servidor',
  recebida: 'Recebida · aguardando análise',
  'em-producao': 'Em produção',
  entregue: 'Entregue · estação criada em rascunho',
  recusada: 'Recusada',
};

const KEY = 'synapse_station_requests';

export function loadStationRequests(): StationRequestDraft[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistLocal(list: StationRequestDraft[]): StationRequestDraft[] {
  localStorage.setItem(KEY, JSON.stringify(list));
  return list;
}

export function saveStationRequest(
  input: Omit<StationRequestDraft, 'id' | 'status' | 'createdAt'>
): StationRequestDraft {
  const draft: StationRequestDraft = {
    ...input,
    id: `solicitacao-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    status: 'preparada',
    createdAt: Date.now(),
  };
  persistLocal([draft, ...loadStationRequests()]);
  return draft;
}

export function deleteStationRequest(id: string): StationRequestDraft[] {
  return persistLocal(loadStationRequests().filter((r) => r.id !== id));
}

/** Resumo em texto para o aluno copiar e enviar ao Renan. */
export function stationRequestSummary(r: StationRequestDraft): string {
  const lines = [
    'Solicitação de criação de estação no SYNAPSE',
    `Concurso/órgão: ${r.concurso}`,
    `Cargo: ${r.cargo}`,
  ];
  if (r.banca) lines.push(`Banca: ${r.banca}`);
  if (r.editalUrl) lines.push(`Edital (fonte oficial): ${r.editalUrl}`);
  if (r.disciplinas) lines.push(`Disciplinas que mais preciso: ${r.disciplinas}`);
  if (r.observacoes) lines.push(`Observações: ${r.observacoes}`);
  return lines.join('\n');
}

/**
 * Envia para a fila no servidor. Se a regra ainda não estiver
 * publicada (permissão negada) ou o aluno não estiver conectado,
 * guarda rascunho local e avisa o modo — nunca finge envio.
 */
export async function submitStationRequest(
  input: Omit<StationRequestDraft, 'id' | 'status' | 'createdAt' | 'authorId' | 'authorEmail'>,
  author?: { uid: string; email: string }
): Promise<{ request: StationRequestDraft; mode: 'servidor' | 'local' }> {
  if (!author?.uid) {
    return { request: saveStationRequest(input), mode: 'local' };
  }
  const now = Date.now();
  const record: StationRequestDraft = {
    ...input,
    id: `solicitacao-${now}-${Math.random().toString(36).slice(2, 8)}`,
    status: 'recebida',
    authorId: author.uid,
    authorEmail: author.email,
    createdAt: now,
    updatedAt: now,
  };
  try {
    const { status: _s, ...rest } = record;
    await setDoc(doc(db, 'stationRequests', record.id), { ...rest, status: 'recebida' });
    return { request: record, mode: 'servidor' };
  } catch {
    return { request: saveStationRequest(input), mode: 'local' };
  }
}

/** Solicitações do próprio aluno no servidor (vazio se regra fechada). */
export async function fetchMyStationRequests(uid: string): Promise<StationRequestDraft[]> {
  const snap = await getDocs(
    query(collection(db, 'stationRequests'), where('authorId', '==', uid))
  );
  return snap.docs
    .map((d) => ({ ...(d.data() as StationRequestDraft), id: d.id }))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

/** Fila completa para o super admin (só lê com a regra publicada). */
export async function fetchAllStationRequests(): Promise<StationRequestDraft[]> {
  const snap = await getDocs(collection(db, 'stationRequests'));
  return snap.docs
    .map((d) => ({ ...(d.data() as StationRequestDraft), id: d.id }))
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}

/** Super admin muda o status (em produção / recusada / entregue). */
export async function updateStationRequestStatus(
  id: string,
  status: Exclude<StationRequestStatus, 'preparada'>,
  extra?: { stationId?: string; adminNote?: string }
): Promise<void> {
  await updateDoc(doc(db, 'stationRequests', id), {
    status,
    updatedAt: Date.now(),
    ...(extra?.stationId ? { stationId: extra.stationId } : {}),
    ...(extra?.adminNote ? { adminNote: extra.adminNote } : {}),
  });
}

/**
 * Aprovação: cria a estação como RASCUNHO do aluno solicitante
 * (status draft, sem materiais inventados — disciplinas só as que ele
 * informou) e marca a solicitação como entregue. Exige a regra nova
 * publicada (super admin criando rascunho em nome do autor); sem ela,
 * o Firestore recusa e o erro sobe honesto para a tela.
 */
export async function approveStationRequest(
  request: StationRequestDraft
): Promise<string> {
  if (!request.authorId || !request.authorEmail) {
    throw new Error('Solicitação sem autor identificado; não dá para criar a estação.');
  }
  const stationId = `estacao-solicitada-${Date.now()}`;
  const now = Date.now();
  const disciplines = (request.disciplinas || '')
    .split(/[,;]/)
    .map((d) => d.trim())
    .filter(Boolean)
    .slice(0, 100)
    .map((name, i) => ({ id: `${stationId}-disc-${i + 1}`, name }));
  await setDoc(doc(db, 'stations', stationId), {
    id: stationId,
    title: `${request.concurso} — ${request.cargo}`.slice(0, 200),
    ...(request.banca ? { banca: request.banca.slice(0, 120) } : {}),
    requisitos:
      'Estação criada a partir de solicitação do aluno. Materiais entram conforme a biblioteca-base e a conferência do edital oficial.',
    ...(disciplines.length ? { disciplines } : {}),
    materials: [],
    status: 'draft',
    authorId: request.authorId,
    authorEmail: request.authorEmail,
    createdAt: now,
    updatedAt: now,
  });
  await updateStationRequestStatus(request.id, 'entregue', { stationId });
  return stationId;
}
