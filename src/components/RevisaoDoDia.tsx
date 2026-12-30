import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  Layers,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { CourseData, Flashcard } from '../types';
import { getMeta } from '../utils/storage';
import { isFlashcardDue, sortFlashcardsForReview } from '../utils/flashcardFsrs';
import { buildSimuladoFgv2024 } from '../utils/simuladoFgv2024';
import type { StationCreationTab } from './StationCreationSystem';
import { goToDestination } from '../utils/navigationFeedback';

/**
 * Revisão do Dia (28/12/2026): fila curta e real no Início.
 * Junta só o que já existe neste aparelho/estação — flashcards FSRS
 * vencidos, Questão do Dia e páginas do Resumo Relâmpago quando a
 * estação prévia PC MG existe. Nada de tarefa ou dado inventado:
 * sem vencido, estado honesto e sugestão de continuar a matéria.
 */

const QUESTAO_HISTORY_KEY = 'synapse_questao_do_dia_v1';
const REVISAO_KEY = 'synapse_revisao_dia_v1';

// Resumos prontos da prévia PC MG (mesma fonte do ResumoRelampagoView).
const RESUMOS_PRONTOS = [
  { id: 'direito-penal', disciplina: 'Direito Penal', paginas: 5 },
  { id: 'lei-organica', disciplina: 'Lei Orgânica da PCMG', paginas: 4 },
  { id: 'medicina-legal', disciplina: 'Medicina Legal', paginas: 5 },
  { id: 'lingua-portuguesa', disciplina: 'Língua Portuguesa', paginas: 4 },
  { id: 'informatica-basica', disciplina: 'Informática Básica', paginas: 4 },
  { id: 'raciocinio-logico-matematico', disciplina: 'Raciocínio Lógico-Matemático', paginas: 4 },
  { id: 'direito-administrativo', disciplina: 'Direito Administrativo', paginas: 3 },
  { id: 'direito-constitucional', disciplina: 'Direito Constitucional', paginas: 3 },
  { id: 'direito-processual-penal', disciplina: 'Direito Processual Penal', paginas: 3 },
  { id: 'legislacao-extravagante', disciplina: 'Legislação Extravagante', paginas: 3 },
  { id: 'direitos-humanos', disciplina: 'Direitos Humanos', paginas: 3 },
  { id: 'criminologia', disciplina: 'Criminologia', paginas: 3 },
] as const;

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

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

interface Props {
  courses: CourseData[];
  continueCourse?: CourseData;
  isGuest?: boolean;
  onOpenCourseTab: (courseId: string, tab: StationCreationTab) => void;
  onOpenPreviewTab: (tab: StationCreationTab) => void;
}

export const RevisaoDoDia: React.FC<Props> = ({
  courses,
  continueCourse,
  isGuest = false,
  onOpenCourseTab,
  onOpenPreviewTab,
}) => {
  const { iso: hoje, dayIndex } = useMemo(hojeLocal, []);
  const [tick, setTick] = useState(0);
  const [resumoMarcado, setResumoMarcado] = useState<boolean>(() => {
    const saved = loadJson<{ date?: string }>(REVISAO_KEY, {});
    return saved.date === hoje;
  });

  // Questão respondida logo abaixo atualiza a fila sem recarregar.
  useEffect(() => {
    const refresh = () => setTick((t) => t + 1);
    window.addEventListener('synapse-questao-do-dia', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('synapse-questao-do-dia', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const previewCourse = courses.find((c) => c.demoType === 'pcmg-teste');
  // Visitante só estuda na prévia; aluno vê as próprias estações.
  const studyCourses = isGuest
    ? courses.filter((c) => c.demoType === 'pcmg-teste')
    : courses;

  const flashcards = useMemo(() => {
    void tick;
    let due = 0;
    let all = 0;
    let reviewedToday = 0;
    let target: CourseData | undefined;
    let nextCard: Flashcard | undefined;
    // Estação de continuar primeiro; depois a com vencido mais antigo.
    const ordered = [...studyCourses].sort((a, b) =>
      a.id === continueCourse?.id ? -1 : b.id === continueCourse?.id ? 1 : 0
    );
    for (const course of ordered) {
      const list = getMeta<{ list: Flashcard[] }>(course.id, 'flashcards', { list: [] }).list || [];
      all += list.length;
      const dueList = sortFlashcardsForReview(list.filter((c) => isFlashcardDue(c)));
      due += dueList.length;
      reviewedToday += list.filter((c) => {
        if (!c.fsrs?.lastReview) return false;
        const d = new Date(c.fsrs.lastReview);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        return iso === hoje;
      }).length;
      if (!target && dueList.length > 0) {
        target = course;
        nextCard = dueList[0];
      }
    }
    return { due, all, reviewedToday, target, nextCard };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courses, continueCourse?.id, isGuest, hoje, tick]);

  const questao = useMemo(() => {
    void tick;
    const pool = buildSimuladoFgv2024().questoes.filter(
      (q) => !q.anulada && q.respostaCorreta !== null
    );
    const q = pool[dayIndex % pool.length];
    const historico = loadJson<Record<string, { qid: string; acertou: boolean }>>(
      QUESTAO_HISTORY_KEY,
      {}
    );
    const registro = historico[hoje]?.qid === q.id ? historico[hoje] : undefined;
    return {
      numero: Number(q.id.replace(/\D/g, '')) || 0,
      materia: q.materia || 'PC MG',
      registro,
    };
  }, [dayIndex, hoje, tick]);

  const resumoDoDia = RESUMOS_PRONTOS[dayIndex % RESUMOS_PRONTOS.length];
  const paginasHoje = Math.min(3, resumoDoDia.paginas);
  const hasResumo = Boolean(previewCourse) || isGuest;

  const flashDone = flashcards.all > 0 && flashcards.due === 0;
  const questaoDone = Boolean(questao.registro);
  const resumoDone = hasResumo && resumoMarcado;

  const itemsTotal = (flashcards.all > 0 ? 1 : 0) + 1 + (hasResumo ? 1 : 0);
  const flashFraction =
    flashcards.all === 0
      ? 0
      : flashDone
        ? 1
        : flashcards.reviewedToday + flashcards.due > 0
          ? flashcards.reviewedToday / (flashcards.reviewedToday + flashcards.due)
          : 0;
  const progress =
    itemsTotal > 0
      ? Math.round(
          ((flashcards.all > 0 ? flashFraction : 0) +
            (questaoDone ? 1 : 0) +
            (hasResumo && resumoDone ? 1 : 0)) /
            itemsTotal *
            100
        )
      : 0;
  const pendingCount =
    (flashcards.due > 0 ? 1 : 0) + (questaoDone ? 0 : 1) + (hasResumo && !resumoDone ? 1 : 0);
  const allDone = pendingCount === 0;

  const nextMaterial = (continueCourse?.materials || []).find((m) => !m.completed);

  const markResumo = () => {
    try {
      localStorage.setItem(
        REVISAO_KEY,
        JSON.stringify({ date: hoje, resumoId: resumoDoDia.id })
      );
    } catch {
      /* marcação é deste aparelho */
    }
    setResumoMarcado(true);
  };

  const openResumo = () => {
    if (previewCourse) onOpenCourseTab(previewCourse.id, 'resumo-relampago');
    else onOpenPreviewTab('resumo-relampago');
  };

  const openFlashcards = () => {
    const target = flashcards.target || continueCourse || previewCourse;
    if (target) onOpenCourseTab(target.id, 'flashcards');
    else onOpenPreviewTab('flashcards');
  };

  const scrollQuestao = () => {
    goToDestination('questao-do-dia', 'Questão do Dia');
  };

  const rowClass =
    'flex min-w-0 flex-col gap-3 rounded-3xl border border-indigo-500/25 bg-slate-900/80 p-4 sm:flex-row sm:items-center';
  const actionClass =
    'inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-4 py-2.5 text-xs font-black text-white shadow-[0_0_18px_rgba(56,189,248,0.25)] transition hover:brightness-110';

  return (
    <section aria-label="Revisão do Dia" className="syn-card min-w-0 p-4 shadow-xl sm:p-6">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-cyan-300">
            Fila curta · dado real deste aparelho
          </p>
          <h2 className="mt-1 flex min-w-0 items-center gap-2 text-xl font-extrabold text-white">
            <Sparkles className="h-5 w-5 shrink-0 text-cyan-300" />
            <span className="min-w-0 break-words">Revisão do Dia</span>
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            {allDone
              ? 'Revisão de hoje fechada. Continue a matéria quando quiser.'
              : `${pendingCount} ${pendingCount === 1 ? 'item pendente' : 'itens pendentes'} para fechar hoje.`}
          </p>
        </div>
        <div className="shrink-0 text-right" role="img" aria-label={`Progresso da revisão de hoje: ${progress}%`}>
          <span className="block text-2xl font-extrabold text-white">{progress}%</span>
          <span className="block text-[11px] text-slate-400">revisão hoje</span>
        </div>
      </div>

      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-800" aria-hidden>
        <div
          className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="mt-4 space-y-3">
        {/* Flashcards FSRS vencidos */}
        <div className={rowClass}>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-indigo-400/40 bg-indigo-500/15 text-cyan-300">
            <Layers className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-black text-white">
              Flashcards FSRS
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  flashcards.due > 0
                    ? 'border-amber-400/40 bg-amber-500/10 text-amber-200'
                    : 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
                }`}
              >
                {flashcards.all === 0
                  ? 'nenhum cartão ainda'
                  : flashcards.due > 0
                    ? `${flashcards.due} vencido${flashcards.due === 1 ? '' : 's'}`
                    : 'em dia'}
              </span>
            </p>
            <p className="mt-1 min-w-0 break-words text-xs leading-relaxed text-slate-400">
              {flashcards.all === 0
                ? 'Crie cartões da matéria em estudo e eles entram nesta fila pelo vencimento real.'
                : flashcards.due > 0
                  ? `Próximo: ${flashcards.nextCard?.materia || flashcards.target?.title || 'sua estação'} — ${flashcards.nextCard?.frente || ''}`
                  : `${flashcards.all} cartões no baralho, nenhum vencido agora${flashcards.reviewedToday > 0 ? ` · ${flashcards.reviewedToday} revisado${flashcards.reviewedToday === 1 ? '' : 's'} hoje` : ''}.`}
            </p>
          </div>
          <button type="button" onClick={openFlashcards} className={actionClass}>
            {flashcards.due > 0 ? 'Revisar agora' : flashcards.all > 0 ? 'Ver baralho' : 'Criar na estação'}
            <ArrowRight className="h-4 w-4 shrink-0" />
          </button>
        </div>

        {/* Questão do Dia */}
        <div className={rowClass}>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-indigo-400/40 bg-indigo-500/15 text-cyan-300">
            {questaoDone ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-300" />
            ) : (
              <CalendarCheck2 className="h-5 w-5" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-black text-white">
              Questão do Dia
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  questaoDone
                    ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
                    : 'border-amber-400/40 bg-amber-500/10 text-amber-200'
                }`}
              >
                {questaoDone
                  ? questao.registro?.acertou
                    ? 'respondida · acertou'
                    : 'respondida · revisar'
                  : 'pendente'}
              </span>
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              FGV 2024 · Q{questao.numero} · {questao.materia}
              {questaoDone ? ' · recolhida logo abaixo, rever quando quiser.' : ' · uma questão real, gabarito oficial.'}
            </p>
          </div>
          <button type="button" onClick={scrollQuestao} className={actionClass}>
            {questaoDone ? 'Rever abaixo' : 'Responder'}
            <ArrowRight className="h-4 w-4 shrink-0" />
          </button>
        </div>

        {/* Resumo Relâmpago */}
        {hasResumo && (
          <div className={rowClass}>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-indigo-400/40 bg-indigo-500/15 text-amber-300">
              <Zap className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-black text-white">
                Resumo Relâmpago
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                    resumoDone
                      ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
                      : 'border-amber-400/40 bg-amber-500/10 text-amber-200'
                  }`}
                >
                  {resumoDone ? 'lido hoje' : `${paginasHoje} páginas hoje`}
                </span>
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                {resumoDoDia.disciplina} · resumo pronto de {resumoDoDia.paginas} páginas na
                prévia PC MG, ritmo de 2 a 3 páginas por dia.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <button type="button" onClick={openResumo} className={actionClass}>
                Ler na estação
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>
              {!resumoDone && (
                <button
                  type="button"
                  onClick={markResumo}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-indigo-400/40 bg-indigo-500/15 px-4 py-2.5 text-xs font-black text-indigo-100 transition hover:border-cyan-300/60"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Marcar lido
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {allDone && (
        <div className="mt-4 flex min-w-0 flex-col gap-3 rounded-3xl border border-emerald-400/30 bg-emerald-500/10 p-4 sm:flex-row sm:items-center">
          <BookOpen className="h-5 w-5 shrink-0 text-emerald-300" />
          <p className="min-w-0 flex-1 break-words text-sm text-slate-200">
            Nada vencido agora.
            {nextMaterial
              ? ` Sugestão real: continuar em “${nextMaterial.title}”.`
              : ' Sugestão: abrir a estação e seguir a trilha do edital.'}
          </p>
          <button
            type="button"
            onClick={() =>
              continueCourse
                ? onOpenCourseTab(continueCourse.id, 'grade')
                : onOpenPreviewTab('grade')
            }
            className={actionClass}
          >
            Continuar matéria
            <ArrowRight className="h-4 w-4 shrink-0" />
          </button>
        </div>
      )}
    </section>
  );
};
