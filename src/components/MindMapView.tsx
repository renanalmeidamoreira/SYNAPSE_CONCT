import React, { useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, Circle, ExternalLink, Network } from 'lucide-react';
import type { CourseData, MaterialItem } from '../types';
import { openCoupledWindow } from '../utils/media';

/**
 * Mapa mental nativo da estação (v1, 19/12/2026).
 *
 * Montado SOMENTE da grade real já cadastrada: disciplinas da estação
 * (course.disciplines / category dos materiais), questões por disciplina
 * quando o edital declarou (course.questoes) e os materiais de cada
 * disciplina, com o concluído privado do aluno. Nenhum tópico é
 * inventado: mapa de tópicos gerado por IA/NotebookLM exigiria campo
 * novo na base + conferência antes de publicar (ver documento de
 * organização de 19/12) — por isso o NotebookLM entra aqui só como
 * apoio externo opcional, sem integração fingida.
 *
 * Leve no celular: árvore expansível em HTML, sem canvas nem biblioteca.
 */
export const MindMapView: React.FC<{
  course: CourseData;
  onOpenMedia: (item: MaterialItem) => void;
}> = ({ course, onOpenMedia }) => {
  const [open, setOpen] = useState<Set<string>>(new Set());

  const nodes = useMemo(() => {
    const materials = course.materials || [];
    const names: string[] = [];
    for (const d of course.disciplines || []) {
      if (d.name && !names.includes(d.name)) names.push(d.name);
    }
    for (const m of materials) {
      const name = m.category?.trim() || 'Sem disciplina';
      if (!names.includes(name)) names.push(name);
    }
    return names.map((name) => {
      const items = materials.filter(
        (m) => (m.category?.trim() || 'Sem disciplina') === name
      );
      const questao = (course.questoes || []).find(
        (q) => q.materia?.trim().toLowerCase() === name.trim().toLowerCase()
      );
      return {
        name,
        items,
        done: items.filter((m) => m.completed).length,
        questoes: questao?.questoes,
      };
    });
  }, [course]);

  const toggle = (name: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  if (nodes.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900/50 p-8 text-center">
        <Network className="mx-auto mb-3 h-10 w-10 text-slate-500" />
        <p className="text-sm font-bold text-slate-800 dark:text-white">
          Ainda não há grade para montar o mapa desta estação.
        </p>
        <p className="mx-auto mt-1 max-w-md text-xs text-slate-600 dark:text-slate-400">
          Quando as disciplinas e os materiais forem cadastrados (pelo edital
          confirmado ou manualmente), o mapa nasce da grade real — sem tópico
          inventado.
        </p>
      </div>
    );
  }

  return (
    <div className="min-w-0 rounded-3xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-white">
            <Network className="h-4 w-4 shrink-0 text-indigo-500" />
            Mapa da estação
          </h3>
          <p className="mt-1 max-w-xl text-xs text-slate-600 dark:text-slate-400">
            Montado da grade real desta estação: toque numa disciplina para abrir
            os materiais dela. O check é o seu progresso privado.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!openCoupledWindow('https://notebooklm.google.com')) {
              alert('Não foi possível abrir o NotebookLM: pop-ups bloqueados. Permita pop-ups e tente de novo.');
            }
          }}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-[11px] font-bold text-slate-700 dark:text-slate-200"
          title="O NotebookLM abre no Google, em janela externa. Não há integração embutida."
        >
          <ExternalLink className="h-3.5 w-3.5" />
          NotebookLM (externo)
        </button>
      </div>

      <div className="mb-3 inline-flex max-w-full items-center gap-2 rounded-2xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white">
        <span className="min-w-0 truncate">{course.title}</span>
      </div>

      <ul className="ml-2 space-y-2 border-l border-slate-300 dark:border-slate-700 pl-3 sm:ml-4 sm:pl-5">
        {nodes.map((node) => {
          const isOpen = open.has(node.name);
          const percent =
            node.items.length > 0 ? Math.round((node.done / node.items.length) * 100) : 0;
          return (
            <li key={node.name} className="relative min-w-0">
              <span className="absolute -left-3 top-4 h-px w-3 bg-slate-300 dark:bg-slate-700 sm:-left-5 sm:w-5" aria-hidden />
              <button
                type="button"
                onClick={() => toggle(node.name)}
                aria-expanded={isOpen}
                className="flex w-full min-w-0 items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2.5 text-left"
              >
                {isOpen ? (
                  <ChevronDown className="h-4 w-4 shrink-0 text-indigo-500" />
                ) : (
                  <ChevronRight className="h-4 w-4 shrink-0 text-indigo-500" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-bold text-slate-800 dark:text-white">
                    {node.name}
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    {node.items.length} materiais · {node.done} concluídos
                    {node.questoes ? ` · ${node.questoes} questões na prova` : ''}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-[11px] text-indigo-300">{percent}%</span>
              </button>
              {isOpen && (
                <ul className="ml-3 mt-2 space-y-1.5 border-l border-slate-300 dark:border-slate-700 pl-3 sm:ml-5 sm:pl-4">
                  {node.items.length === 0 && (
                    <li className="py-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Nenhum material cadastrado nesta disciplina ainda.
                    </li>
                  )}
                  {node.items.map((item) => (
                    <li key={item.id} className="relative min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenMedia(item)}
                        className="flex w-full min-w-0 items-center gap-2 rounded-xl px-2 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        {item.completed ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                        ) : (
                          <Circle className="h-4 w-4 shrink-0 text-slate-400" />
                        )}
                        <span className="min-w-0 flex-1 truncate">{item.title}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};
