import React, { useMemo, useState } from 'react';
import {
  BookOpenCheck,
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Flame,
  Layers,
  XCircle,
} from 'lucide-react';
import { Flashcard } from '../types';
import { buildSimuladoFgv2024 } from '../utils/simuladoFgv2024';
import { newFlashcardFsrs } from '../utils/flashcardFsrs';
import { getMeta, saveMeta } from '../utils/storage';

/**
 * Questão do Dia (pedido de Renan, 22/12/2026, inspirado no formato
 * certo/errado diário de grupos de estudo): uma questão por dia, em
 * rotação determinística pela data, tirada das 70 questões reais da
 * prova FGV 2024 já importadas na prévia PC MG, com gabarito oficial
 * definitivo. Nenhuma questão ou comentário copiado de grupo de
 * Telegram ou de terceiros; os grupos entram só como link externo
 * opcional identificado. Q59, anulada no gabarito oficial, fica fora
 * da rotação. Sequência e histórico ficam neste aparelho; errar vira
 * flashcard FSRS no baralho da estação prévia (aluno cadastrado).
 */

const PREVIEW_STATION_ID = 'estacao-pcmg-teste-042024';
const HISTORY_KEY = 'synapse_questao_do_dia_v1';
const LETRAS = ['A', 'B', 'C', 'D', 'E'];

type DiaRegistro = { qid: string; acertou: boolean };
type Historico = Record<string, DiaRegistro>;

function hojeLocal(): { iso: string; dayIndex: number } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const dayIndex = Math.floor(Date.UTC(y, m, d) / 86400000);
  return { iso, dayIndex };
}

function loadHistorico(): Historico {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as Historico) : {};
  } catch {
    return {};
  }
}

function sequenciaDias(historico: Historico, hojeIso: string): number {
  let streak = 0;
  const cursor = new Date(`${hojeIso}T12:00:00`);
  // Se hoje ainda não respondeu, a sequência conta até ontem.
  if (!historico[hojeIso]) cursor.setDate(cursor.getDate() - 1);
  for (;;) {
    const iso = cursor.toISOString().slice(0, 10);
    if (!historico[iso]) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** Alternativa que sustenta julgamento certo/errado sozinha. */
function afirmativaUtil(texto: string): boolean {
  const t = texto.trim();
  if (t.length < 20) return false;
  if (/^(apenas|somente|todas|nenhuma|i{1,3}[\s.,e]|iv[\s.,e]|v[\s.,e])/i.test(t)) return false;
  if (/^[\d\s.,%/-]+$/.test(t)) return false;
  return true;
}

interface QuestaoDoDiaProps {
  isGuest?: boolean;
  /** Dentro da estação: estado vivo dos flashcards. No Painel, grava direto no meta da prévia. */
  flashcards?: Flashcard[];
  onUpdateFlashcards?: (updated: Flashcard[]) => void;
  onOpenComentada?: () => void;
  comentadaLabel?: string;
}

export const QuestaoDoDia: React.FC<QuestaoDoDiaProps> = ({
  isGuest = false,
  flashcards,
  onUpdateFlashcards,
  onOpenComentada,
  comentadaLabel = 'Ver comentário completo',
}) => {
  const { iso: hoje, dayIndex } = useMemo(hojeLocal, []);
  const [historico, setHistorico] = useState<Historico>(loadHistorico);
  const [flashcardCriado, setFlashcardCriado] = useState(false);
  // Respondida recolhe para ocupar pouco espaço; expandir é escolha do aluno.
  const [expandidoManual, setExpandidoManual] = useState<boolean | null>(null);

  const questao = useMemo(() => {
    const pool = buildSimuladoFgv2024().questoes.filter(
      (q) => !q.anulada && q.respostaCorreta !== null
    );
    return pool[dayIndex % pool.length];
  }, [dayIndex]);

  const numero = Number(questao.id.replace(/\D/g, '')) || 0;
  const correta = questao.respostaCorreta as number;
  const registroHoje = historico[hoje]?.qid === questao.id ? historico[hoje] : undefined;
  const streak = sequenciaDias(historico, hoje);
  const totalRespondidas = Object.keys(historico).length;
  const totalAcertos = (Object.values(historico) as DiaRegistro[]).filter((r) => r.acertou).length;

  // Certo/errado leve quando uma alternativa sustenta o julgamento;
  // senão, múltipla escolha na forma original da questão.
  const afirmativa = useMemo(() => {
    const erradas = questao.opcoes
      .map((_, i) => i)
      .filter((i) => i !== correta && afirmativaUtil(questao.opcoes[i]));
    const querCorreta = dayIndex % 2 === 0;
    if (querCorreta && afirmativaUtil(questao.opcoes[correta])) {
      return { indice: correta, ehCorreta: true };
    }
    if (erradas.length > 0) {
      return { indice: erradas[dayIndex % erradas.length], ehCorreta: false };
    }
    if (afirmativaUtil(questao.opcoes[correta])) {
      return { indice: correta, ehCorreta: true };
    }
    return null;
  }, [questao, correta, dayIndex]);

  const responder = (acertou: boolean) => {
    if (registroHoje) return;
    const novo = { ...historico, [hoje]: { qid: questao.id, acertou } };
    setHistorico(novo);
    setExpandidoManual(false);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(novo));
      window.dispatchEvent(new CustomEvent('synapse-questao-do-dia'));
    } catch {
      /* histórico é deste aparelho; falhar aqui não trava a resposta */
    }
  };

  // Depois de errar, o aluno escolhe virar flashcard (nada automático).
  const virarFlashcard = () => {
    if (isGuest || flashcardCriado) return;
    const frente = `Questão do Dia · FGV 2024 Q${numero} (${questao.materia || 'PC MG'}): ${questao.enunciado}`;
    const card: Flashcard = {
      id: `questao-do-dia-${questao.id}-${Date.now()}`,
      frente,
      verso: `Gabarito oficial: alternativa ${LETRAS[correta]} — ${questao.opcoes[correta]}`,
      materia: questao.materia,
      createdAt: Date.now(),
      fsrs: newFlashcardFsrs(),
    };
    if (flashcards && onUpdateFlashcards) {
      if (!flashcards.some((c) => c.frente === frente)) {
        onUpdateFlashcards([...flashcards, card]);
      }
    } else {
      const meta = getMeta<{ list: Flashcard[] }>(PREVIEW_STATION_ID, 'flashcards', { list: [] });
      if (!meta.list.some((c) => c.frente === frente)) {
        saveMeta(PREVIEW_STATION_ID, 'flashcards', { list: [...meta.list, card] });
      }
    }
    setFlashcardCriado(true);
  };

  const temComentario = numero >= 1 && numero <= 30;
  const expandido = expandidoManual ?? !registroHoje;

  if (registroHoje && !expandido) {
    return (
      <section
        className={`syn-card syn-daily-compact min-w-0 p-3 shadow-xl sm:p-4 ${
          registroHoje.acertou ? 'syn-daily-hit' : 'syn-daily-miss'
        }`}
        aria-label="Questão do Dia respondida"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${
              registroHoje.acertou
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                : 'border-rose-400/40 bg-rose-500/15 text-rose-300'
            }`}
          >
            {registroHoje.acertou ? (
              <CheckCircle2 className="h-5 w-5" />
            ) : (
              <XCircle className="h-5 w-5" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm font-black text-white">
              <span>Questão do Dia {registroHoje.acertou ? '· acertou' : '· revisar'}</span>
              <span className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-cyan-200">
                Gabarito {LETRAS[correta]}
              </span>
            </p>
            <p className="mt-0.5 min-w-0 truncate text-xs text-slate-300">
              FGV 2024 · Q{numero} · {questao.materia || 'PC MG'}
              {streak > 0 ? ` · ${streak} ${streak === 1 ? 'dia' : 'dias'} seguidos` : ''}
              {totalRespondidas > 0 ? ` · ${totalAcertos}/${totalRespondidas} acertos` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setExpandidoManual(true)}
            aria-expanded={false}
            className="flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-indigo-400/40 bg-indigo-500/15 px-3 py-2 text-xs font-black text-indigo-100 transition-all hover:border-cyan-300/60 hover:bg-cyan-500/15"
          >
            Rever
            <ChevronDown className="h-4 w-4 shrink-0" />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="syn-card syn-daily min-w-0 p-4 shadow-xl sm:p-5">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <h3 className="flex min-w-0 items-center gap-2 text-base font-bold text-slate-800 dark:text-white">
          <CalendarCheck2 className="h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-400" />
          <span className="min-w-0 break-words">Questão do Dia</span>
        </h3>
        <span className="inline-flex items-center rounded-md border border-slate-300 bg-slate-100 px-2 py-1 text-[10px] font-bold uppercase leading-tight text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
          FGV 2024 · Q{numero} · {questao.materia || 'PC MG'}
        </span>
        {streak > 0 && (
          <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-100 px-2 py-1 text-[10px] font-bold uppercase leading-tight text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            <Flame className="h-3.5 w-3.5 shrink-0" />
            {streak} {streak === 1 ? 'dia' : 'dias'} seguidos
          </span>
        )}
        {registroHoje && (
          <button
            type="button"
            onClick={() => setExpandidoManual(false)}
            aria-expanded={true}
            className="ml-auto flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-indigo-400/40 bg-indigo-500/15 px-3 py-2 text-xs font-black text-indigo-100 transition-all hover:border-cyan-300/60 hover:bg-cyan-500/15"
          >
            Recolher
            <ChevronUp className="h-4 w-4 shrink-0" />
          </button>
        )}
      </div>

      <p className="mt-3 min-w-0 break-words text-sm leading-relaxed text-slate-800 dark:text-slate-100">
        {questao.enunciado}
      </p>

      {questao.imagem && (
        <figure className="mt-3 min-w-0">
          <img
            src={questao.imagem.src}
            alt={questao.imagem.alt}
            className="mx-auto max-h-72 w-auto max-w-full rounded-2xl border border-slate-200 bg-white object-contain dark:border-slate-700"
          />
          {questao.imagem.legenda && (
            <figcaption className="mt-1 text-center text-[11px] text-slate-500 dark:text-slate-400">
              {questao.imagem.legenda}
            </figcaption>
          )}
        </figure>
      )}

      {!registroHoje && afirmativa && (
        <>
          <div className="mt-3 min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Julgue a afirmativa
            </p>
            <p className="mt-1 min-w-0 break-words text-sm leading-relaxed text-slate-800 dark:text-slate-100">
              {questao.opcoes[afirmativa.indice]}
            </p>
          </div>
          <div className="mt-3 flex min-w-0 gap-2">
            <button
              type="button"
              onClick={() => responder(afirmativa.ehCorreta)}
              className="flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-emerald-500/20 transition-all hover:bg-emerald-500"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Certo
            </button>
            <button
              type="button"
              onClick={() => responder(!afirmativa.ehCorreta)}
              className="flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-rose-500/20 transition-all hover:bg-rose-500"
            >
              <XCircle className="h-4 w-4 shrink-0" />
              Errado
            </button>
          </div>
        </>
      )}

      {!registroHoje && !afirmativa && (
        <div className="mt-3 min-w-0 space-y-2">
          {questao.opcoes.map((opcao, i) => (
            <button
              key={i}
              type="button"
              onClick={() => responder(i === correta)}
              className="flex min-h-[44px] w-full min-w-0 items-start gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-left text-sm leading-relaxed text-slate-800 transition-all hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-indigo-600"
            >
              <span className="shrink-0 font-bold text-indigo-600 dark:text-indigo-400">
                {LETRAS[i]})
              </span>
              <span className="min-w-0 break-words">{opcao}</span>
            </button>
          ))}
        </div>
      )}

      {registroHoje && (
        <div
          className={`mt-3 min-w-0 rounded-2xl border p-3 ${
            registroHoje.acertou
              ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40'
              : 'border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/40'
          }`}
        >
          <p
            className={`flex items-center gap-2 text-sm font-bold ${
              registroHoje.acertou
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-rose-700 dark:text-rose-300'
            }`}
          >
            {registroHoje.acertou ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <XCircle className="h-4 w-4 shrink-0" />
            )}
            {registroHoje.acertou ? 'Acertou! Padrão.' : 'Não foi dessa vez.'}
          </p>
          <p className="mt-1 min-w-0 break-words text-sm leading-relaxed text-slate-800 dark:text-slate-100">
            Gabarito oficial: alternativa {LETRAS[correta]} — {questao.opcoes[correta]}
          </p>
          {!registroHoje.acertou && !isGuest && !flashcardCriado && (
            <button
              type="button"
              onClick={virarFlashcard}
              className="mt-3 flex min-h-[44px] min-w-0 items-center justify-center gap-2 rounded-2xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 transition-all hover:border-indigo-400 dark:border-slate-700 dark:text-slate-200 dark:hover:border-indigo-600"
            >
              <Layers className="h-4 w-4 shrink-0" />
              <span className="min-w-0 break-words">Virar flashcard para revisar depois</span>
            </button>
          )}
          {flashcardCriado && (
            <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
              <Layers className="h-3.5 w-3.5 shrink-0" />
              Flashcard criado no seu baralho para revisar depois.
            </p>
          )}
          <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
            {temComentario && onOpenComentada ? (
              <button
                type="button"
                onClick={onOpenComentada}
                className="flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-indigo-500/20 transition-all hover:bg-indigo-500 sm:flex-none"
              >
                <BookOpenCheck className="h-4 w-4 shrink-0" />
                <span className="min-w-0 break-words">{comentadaLabel}</span>
              </button>
            ) : (
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                {temComentario
                  ? 'Comentário completo na aba Prova Comentada da estação.'
                  : 'Comentário em produção.'}
              </span>
            )}
          </div>
        </div>
      )}

      <p className="mt-3 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        Uma questão real da prova FGV 2024 por dia, gabarito oficial definitivo
        {totalRespondidas > 0
          ? ` · neste aparelho: ${totalAcertos} de ${totalRespondidas} acertos`
          : ''}
        . Grupos externos de treino diário:{' '}
        <a
          href="https://t.me/FuturosPRFs"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-0.5 font-bold text-indigo-600 hover:underline dark:text-indigo-400"
        >
          Futuros PRFs <ExternalLink className="h-3 w-3" />
        </a>{' '}
        ·{' '}
        <a
          href="https://t.me/FuturosPFs"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-0.5 font-bold text-indigo-600 hover:underline dark:text-indigo-400"
        >
          Futuros PFs <ExternalLink className="h-3 w-3" />
        </a>
      </p>
    </section>
  );
};
