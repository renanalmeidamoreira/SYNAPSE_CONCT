import { buildSimuladoFgv2024 } from './simuladoFgv2024';

/**
 * Memória da Questão do Dia para o assistente (29/12/2026).
 * Lê só o histórico real já salvo neste aparelho pela Questão do Dia
 * (synapse_questao_do_dia_v1: data -> { qid, acertou }) e cruza com a
 * prova FGV 2024 real para saber a matéria. Nada inventado: sem
 * histórico, os totais são zero e a sugestão é responder a de hoje.
 * Sem notificação fora do app: o aviso é selo discreto no dock.
 */

export const QUESTAO_HISTORY_KEY = 'synapse_questao_do_dia_v1';
export const QUESTAO_EVENT = 'synapse-questao-do-dia';

export interface QuestaoDiaRegistro {
  qid: string;
  acertou: boolean;
}

export interface QuestaoDiaMemoria {
  hojeIso: string;
  pendenteHoje: boolean;
  hoje?: { numero: number; materia: string; acertou?: boolean };
  total: number;
  acertos: number;
  erros: number;
  sequencia: number;
  /** Matéria com mais erros reais neste aparelho, se houver erro. */
  materiaRevisar?: { materia: string; erros: number; total: number };
  ultimoErro?: { numero: number; materia: string; dataIso: string; qid: string };
}

function hojeLocal(): { iso: string; dayIndex: number } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  return {
    iso: `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    dayIndex: Math.floor(Date.UTC(y, m, d) / 86400000),
  };
}

function loadHistorico(): Record<string, QuestaoDiaRegistro> {
  try {
    const raw = localStorage.getItem(QUESTAO_HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function lerMemoriaQuestaoDoDia(): QuestaoDiaMemoria {
  const { iso: hojeIso, dayIndex } = hojeLocal();
  const historico = loadHistorico();
  const pool = buildSimuladoFgv2024().questoes.filter(
    (q) => !q.anulada && q.respostaCorreta !== null
  );
  const questaoHoje = pool[dayIndex % pool.length];
  const porId = new Map(pool.map((q) => [q.id, q]));

  const registroHoje =
    historico[hojeIso]?.qid === questaoHoje.id ? historico[hojeIso] : undefined;

  let acertos = 0;
  const porMateria = new Map<string, { erros: number; total: number }>();
  let ultimoErro: QuestaoDiaMemoria['ultimoErro'];
  for (const dataIso of Object.keys(historico).sort()) {
    const reg = historico[dataIso];
    const q = porId.get(reg.qid);
    const materia = q?.materia || 'PC MG';
    const agg = porMateria.get(materia) || { erros: 0, total: 0 };
    agg.total += 1;
    if (reg.acertou) {
      acertos += 1;
    } else {
      agg.erros += 1;
      ultimoErro = {
        numero: Number(reg.qid.replace(/\D/g, '')) || 0,
        materia,
        dataIso,
        qid: reg.qid,
      };
    }
    porMateria.set(materia, agg);
  }

  const total = Object.keys(historico).length;
  let materiaRevisar: QuestaoDiaMemoria['materiaRevisar'];
  for (const [materia, agg] of porMateria) {
    if (agg.erros > 0 && (!materiaRevisar || agg.erros > materiaRevisar.erros)) {
      materiaRevisar = { materia, erros: agg.erros, total: agg.total };
    }
  }

  let sequencia = 0;
  const cursor = new Date(`${hojeIso}T12:00:00`);
  if (!historico[hojeIso]) cursor.setDate(cursor.getDate() - 1);
  for (;;) {
    const iso = cursor.toISOString().slice(0, 10);
    if (!historico[iso]) break;
    sequencia += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return {
    hojeIso,
    pendenteHoje: !registroHoje,
    hoje: {
      numero: Number(questaoHoje.id.replace(/\D/g, '')) || 0,
      materia: questaoHoje.materia || 'PC MG',
      acertou: registroHoje?.acertou,
    },
    total,
    acertos,
    erros: total - acertos,
    sequencia,
    materiaRevisar,
    ultimoErro,
  };
}
