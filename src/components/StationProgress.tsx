import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { CourseData, Flashcard, SimuladoItem } from '../types';
import { countDueFlashcards } from '../utils/flashcardFsrs';

/**
 * Barra de progresso REAL da estação (19/12/2026).
 * Só conta o que já existe na base: materiais concluídos pelo aluno
 * (progresso privado users/{uid}/progress, já mesclado em
 * material.completed), simulados concluídos e flashcards vencidos
 * (meta privada do aluno). Nenhum percentual inventado: sem material,
 * a barra mostra 0 de 0 e o texto diz isso.
 */
export const StationProgress: React.FC<{
  course: CourseData;
  simulados: SimuladoItem[];
  flashcards: Flashcard[];
}> = ({ course, simulados, flashcards }) => {
  const [showDisciplines, setShowDisciplines] = useState(false);

  const materials = course.materials || [];
  const total = materials.length;
  const done = materials.filter((m) => m.completed).length;
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;

  const simuladosDone = simulados.filter((s) => s.status === 'completed').length;
  const dueCards = countDueFlashcards(flashcards);

  const byDiscipline = useMemo(() => {
    const map = new Map<string, { done: number; total: number }>();
    for (const m of materials) {
      const name = m.category?.trim() || 'Sem disciplina';
      const entry = map.get(name) || { done: 0, total: 0 };
      entry.total += 1;
      if (m.completed) entry.done += 1;
      map.set(name, entry);
    }
    return [...map.entries()]
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.total - a.total);
  }, [materials]);

  return (
    <div className="mb-4 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold mb-1.5">
        <span className="text-slate-600 dark:text-slate-400">
          Progresso da estação · {done} de {total} materiais concluídos
        </span>
        <span className="text-indigo-300 font-mono">{percent}%</span>
      </div>
      <div
        className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-md overflow-hidden p-0.5 border border-slate-300 dark:border-slate-700/50"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Progresso da estação: ${done} de ${total} materiais concluídos`}
      >
        <div
          className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400 rounded-sm transition-all duration-500"
          style={{ width: `${percent}%` }}
        />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
        <span className="rounded-full border border-slate-300 dark:border-slate-700 px-2 py-0.5">
          Simulados concluídos: {simuladosDone} de {simulados.length}
        </span>
        <span className="rounded-full border border-slate-300 dark:border-slate-700 px-2 py-0.5">
          Flashcards para revisar hoje: {dueCards} de {flashcards.length}
        </span>
        {byDiscipline.length > 1 && (
          <button
            type="button"
            onClick={() => setShowDisciplines((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full border border-slate-300 dark:border-slate-700 px-2 py-0.5 font-bold text-indigo-600 dark:text-indigo-300"
            aria-expanded={showDisciplines}
          >
            Por disciplina
            {showDisciplines ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        )}
      </div>
      {showDisciplines && (
        <ul className="mt-3 space-y-2">
          {byDiscipline.map((d) => {
            const p = d.total > 0 ? Math.round((d.done / d.total) * 100) : 0;
            return (
              <li key={d.name} className="min-w-0">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="min-w-0 truncate text-slate-700 dark:text-slate-300">{d.name}</span>
                  <span className="shrink-0 font-mono text-slate-500 dark:text-slate-400">
                    {d.done}/{d.total} · {p}%
                  </span>
                </div>
                <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-500"
                    style={{ width: `${p}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
