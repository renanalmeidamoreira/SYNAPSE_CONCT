import React, { useMemo } from 'react';
import { ArrowRight, Layers, Scale, Gavel, Brain, BookOpen, HelpCircle } from 'lucide-react';
import type { CourseData, Flashcard } from '../types';
import { getMeta } from '../utils/storage';
import { countDueFlashcards } from '../utils/flashcardFsrs';
import { SynapseShield } from './SynapseShield';
import { StationTitle } from './StationTitle';

/**
 * Painel com a cara do cartaz (protótipo visual paralelo, 28/12/2026).
 * Só camada visual: todo número vem do dado real já existente —
 * materiais concluídos (progresso privado), disciplinas dos materiais
 * da estação e flashcards vencidos (FSRS). Sem dado, estado honesto
 * vazio; nenhum percentual fictício como o da arte.
 */
interface Props {
  courses: CourseData[];
  continueCourse?: CourseData;
  isGuest?: boolean;
  onOpenCourse: (id: string) => void;
  onOpenDiscipline?: (courseId: string, discipline: string) => void;
  onOpenPreview: () => void;
}

const DISCIPLINE_ICONS = [Scale, Gavel, Brain, BookOpen, Layers];

export const PosterDashboardHero: React.FC<Props> = ({
  courses,
  continueCourse,
  isGuest = false,
  onOpenCourse,
  onOpenDiscipline,
  onOpenPreview,
}) => {
  const { done, total, percent } = useMemo(() => {
    const materials = courses.flatMap((c) => c.materials || []);
    const d = materials.filter((m) => m.completed).length;
    return {
      done: d,
      total: materials.length,
      percent: materials.length > 0 ? Math.round((d / materials.length) * 100) : 0,
    };
  }, [courses]);

  const disciplines = useMemo(() => {
    // Todas as matérias com material cadastrado na estação atual.
    // A ordem cadastrada da estação manda; matéria nova criada só pelo
    // material entra automaticamente no fim, sem limite de exibição.
    const normalize = (value: string) => value.trim().toLocaleLowerCase('pt-BR');
    const map = new Map<string, { name: string; done: number; total: number; order: number }>();
    (continueCourse?.disciplines || []).forEach((disc, index) => {
      const name = disc.name?.trim();
      if (name) map.set(normalize(name), { name, done: 0, total: 0, order: index });
    });
    (continueCourse?.materials || []).forEach((m, index) => {
      const rawName = m.category?.trim() || 'Sem disciplina';
      const key = normalize(rawName);
      const entry = map.get(key) || {
        name: rawName,
        done: 0,
        total: 0,
        order: 10000 + index,
      };
      entry.total += 1;
      if (m.completed) entry.done += 1;
      map.set(key, entry);
    });
    return [...map.values()]
      .filter((d) => d.total > 0)
      .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'pt-BR'));
  }, [continueCourse]);

  const flashcards = useMemo(() => {
    let due = 0;
    let all = 0;
    for (const c of courses) {
      const list = getMeta<{ list: Flashcard[] }>(c.id, 'flashcards', { list: [] }).list || [];
      all += list.length;
      due += countDueFlashcards(list);
    }
    return { due, all };
  }, [courses]);

  const R = 34;
  const CIRC = 2 * Math.PI * R;

  return (
    <section className="relative flex min-h-[calc(100dvh-10.5rem)] w-full min-w-0 flex-col justify-center overflow-hidden bg-slate-950 px-5 py-8 text-slate-100 sm:px-8 sm:py-10 lg:min-h-[calc(100dvh-8rem)] lg:px-12">
      {/* brilho sináptico de fundo */}
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-indigo-600/25 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-16 h-72 w-72 rounded-full bg-cyan-500/15 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-35 [background-image:radial-gradient(circle_at_18%_22%,rgba(34,211,238,.55)_0_1.5px,transparent_2px),radial-gradient(circle_at_82%_18%,rgba(129,140,248,.6)_0_1.5px,transparent_2px),radial-gradient(circle_at_72%_72%,rgba(34,211,238,.45)_0_1.5px,transparent_2px),radial-gradient(circle_at_28%_84%,rgba(129,140,248,.5)_0_1.5px,transparent_2px)] [background-size:180px_180px]" />

      <div className="relative mx-auto w-full min-w-0 max-w-5xl">
        <div className="flex min-w-0 items-center gap-3">
          <SynapseShield className="h-16 w-16 shrink-0 sm:h-20 sm:w-20 drop-shadow-[0_0_14px_rgba(56,189,248,0.55)]" />
          <div className="min-w-0">
            <p className="truncate text-xl font-extrabold tracking-wide sm:text-2xl">
              SYNAPSE <span className="font-semibold text-cyan-300">Studeis</span>
            </p>
            <p className="text-xs font-semibold uppercase tracking-widest text-cyan-300/90">Centro de comando · estações pelo edital</p>
          </div>
        </div>

        <div className="mt-7 flex min-w-0 flex-wrap items-center justify-between gap-5">
          <div className="min-w-0">
            <h1 className="break-words text-3xl font-extrabold leading-tight sm:text-4xl">
              Olá, futuro policial
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              {total > 0
                ? `Sua jornada: ${done} de ${total} materiais concluídos`
                : 'Sua jornada começa pela estação prévia aberta'}
            </p>
            {continueCourse ? (
              <div className="mt-3 min-w-0">
                <StationTitle title={continueCourse.title} size="md" />
                <button
                  onClick={() => onOpenCourse(continueCourse.id)}
                  className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl sm:w-auto bg-gradient-to-r from-indigo-600 to-cyan-500 px-4 py-2.5 text-sm font-bold text-white shadow-[0_0_24px_rgba(56,189,248,0.35)] transition hover:brightness-110"
                >
                  Continuar estudando <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={onOpenPreview}
                className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl sm:w-auto bg-gradient-to-r from-indigo-600 to-cyan-500 px-4 py-2.5 text-sm font-bold text-white shadow-[0_0_24px_rgba(56,189,248,0.35)] transition hover:brightness-110"
              >
                Abrir estação prévia PC MG <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* anel de progresso real */}
          <div className="relative h-[92px] w-[92px] shrink-0" role="img" aria-label={total > 0 ? `${percent}% dos materiais concluídos` : 'Nenhum material concluído ainda'}>
            <svg viewBox="0 0 92 92" className="h-full w-full -rotate-90">
              <circle cx="46" cy="46" r={R} fill="none" stroke="#1e293b" strokeWidth="9" />
              <circle
                cx="46" cy="46" r={R} fill="none"
                stroke="url(#sy-ring)" strokeWidth="9" strokeLinecap="round"
                strokeDasharray={CIRC}
                strokeDashoffset={CIRC - (CIRC * percent) / 100}
                className="transition-all duration-700"
              />
              <defs>
                <linearGradient id="sy-ring" x1="0" y1="0" x2="92" y2="92" gradientUnits="userSpaceOnUse">
                  <stop offset="0" stopColor="#6366f1" />
                  <stop offset="1" stopColor="#22d3ee" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xl font-extrabold">{total > 0 ? `${percent}%` : '—'}</span>
              <span className="text-[10px] text-slate-400">{total > 0 ? 'concluído' : 'sem dados ainda'}</span>
            </div>
          </div>
        </div>

        {/* disciplinas da estação, progresso real */}
        {disciplines.length > 0 && (
          <div className="mt-6">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2"><p className="text-sm font-bold">Trilha das estações do edital</p><p className="text-[11px] font-semibold text-slate-400">{disciplines.length} {disciplines.length === 1 ? 'matéria com material' : 'matérias com materiais'} · toque para abrir</p></div>
            <ul className="relative grid min-w-0 gap-2 pl-5 lg:grid-cols-2"><span aria-hidden className="syn-trail absolute bottom-3 left-[7px] top-3 w-0.5 opacity-70" />
              {disciplines.map((d, i) => {
                const p = d.total > 0 ? Math.round((d.done / d.total) * 100) : 0;
                const Icon = DISCIPLINE_ICONS[i % DISCIPLINE_ICONS.length];
                return (
                  <li key={d.name} className="relative"><span aria-hidden className={`absolute -left-5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full border-2 ${p > 0 ? 'border-cyan-300 bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,.8)]' : 'border-indigo-500/60 bg-slate-950'}`} />
                    <button
                      onClick={() => continueCourse && (onOpenDiscipline ? onOpenDiscipline(continueCourse.id, d.name) : onOpenCourse(continueCourse.id))}
                      className="syn-lift flex min-h-16 w-full min-w-0 items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 px-3.5 py-3 text-left hover:border-indigo-500/50" aria-label={`Abrir materiais de ${d.name}`}
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-cyan-300">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-sm font-semibold leading-snug">{d.name}</span>
                        <span className="mt-0.5 block text-[11px] text-slate-400">{d.done} de {d.total} {d.total === 1 ? 'material concluído' : 'materiais concluídos'}</span>
                        <span className="mt-1.5 block h-1.5 w-full overflow-hidden rounded bg-slate-800">
                          <span
                            className="block h-full rounded bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-500"
                            style={{ width: `${p}%` }}
                          />
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-xs text-slate-300">{p}%</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* flashcards reais + questão do dia (cartão completo logo abaixo) */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            onClick={() => (continueCourse ? onOpenCourse(continueCourse.id) : onOpenPreview())}
            className="syn-lift min-w-0 rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5 text-left hover:border-indigo-500/50"
          >
            <span className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
              <Layers className="h-4 w-4 text-cyan-300" /> Flashcards
            </span>
            <span className="mt-2 block text-2xl font-extrabold">{flashcards.due}</span>
            <span className="block text-[11px] leading-snug text-slate-400">
              {flashcards.all > 0
                ? `para revisar hoje, de ${flashcards.all} cartões`
                : isGuest
                  ? 'crie os seus ao estudar na prévia'
                  : 'nenhum cartão ainda — crie na estação'}
            </span>
          </button>
          <a
            href="#questao-do-dia"
            className="syn-lift min-w-0 rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5 text-left hover:border-indigo-500/50"
          >
            <span className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
              <HelpCircle className="h-4 w-4 text-indigo-300" /> Questão do dia
            </span>
            <span className="mt-2 block text-sm font-bold leading-snug">Treino diário da prova anterior</span>
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-500 px-2.5 py-1 text-[11px] font-bold text-white">
              Responder <ArrowRight className="h-3 w-3" />
            </span>
          </a>
        </div>
      </div>
    </section>
  );
};
