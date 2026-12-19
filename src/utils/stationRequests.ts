/**
 * Solicitação de criação de estação/material (19/12/2026).
 *
 * Estado honesto de hoje: ainda NÃO existe coleção nem regra publicada
 * para a fila de solicitações, e a capacidade/prazo da fila dependem de
 * decisão do Renan. Por isso a solicitação é guardada como RASCUNHO
 * neste aparelho (status 'preparada'), com resumo copiável para o aluno
 * enviar ao Renan — nada aqui finge que já entrou numa fila no servidor.
 *
 * Quando o Renan decidir (capacidade, prazo, preço), o caminho é:
 * coleção `stationRequests/{id}` + regra proposta no documento
 * organizacao-aluno-mapa-progresso-estacao.md, e esta função passa a
 * gravar no Firestore mantendo o mesmo formato.
 */
export interface StationRequestDraft {
  id: string;
  concurso: string;
  cargo: string;
  banca?: string;
  editalUrl?: string;
  disciplinas?: string;
  observacoes?: string;
  /** 'preparada' = rascunho local, ainda não enviada a nenhuma fila. */
  status: 'preparada';
  createdAt: number;
}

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

export function saveStationRequest(
  input: Omit<StationRequestDraft, 'id' | 'status' | 'createdAt'>
): StationRequestDraft {
  const draft: StationRequestDraft = {
    ...input,
    id: `solicitacao-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    status: 'preparada',
    createdAt: Date.now(),
  };
  const list = [draft, ...loadStationRequests()];
  localStorage.setItem(KEY, JSON.stringify(list));
  return draft;
}

export function deleteStationRequest(id: string): StationRequestDraft[] {
  const list = loadStationRequests().filter((r) => r.id !== id);
  localStorage.setItem(KEY, JSON.stringify(list));
  return list;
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
