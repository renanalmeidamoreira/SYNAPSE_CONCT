import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, CircleHelp, FileText, Link2, ListChecks, Sparkles, X } from 'lucide-react';
import { btnGhost, btnPrimary, btnSecondary } from './ui';

/**
 * Tour animado leve (desenho 17/12/2026): cartão mobile-first, sem vídeo
 * nem biblioteca. Mostra só função que já roda; nunca prende o aluno.
 * Aparece uma vez por usuário (flag local) e pode ser revisto pelo
 * botão "Como funciona?". Animação só com motion-safe (respeita
 * prefers-reduced-motion).
 */
export interface TourStep {
  title: string;
  text: string;
  icon: React.ReactNode;
}

export const CREATE_STATION_TOUR: TourStep[] = [
  {
    title: 'Crie sua estação pelo edital',
    text: 'Toque em Nova Estação e informe concurso, cargo e banca. Se ainda não há edital, a estação nasce como prévia identificada.',
    icon: <Sparkles className="w-8 h-8" />,
  },
  {
    title: 'Envie o edital oficial',
    text: 'Anexe o PDF oficial ou cole o link da fonte oficial. A IA propõe disciplinas e TAF numa prévia editável: você confirma antes de salvar.',
    icon: <FileText className="w-8 h-8" />,
  },
  {
    title: 'Confira a grade',
    text: 'Nada entra inventado: se a leitura falhar, cadastre manualmente. A estação nasce em rascunho, visível só para você.',
    icon: <ListChecks className="w-8 h-8" />,
  },
  {
    title: 'Escolha o material',
    text: 'Solicite material original ou cole os links da plataforma que você já comprou (Focus, Monster), com login seu, sem copiar conteúdo pago.',
    icon: <Link2 className="w-8 h-8" />,
  },
  {
    title: 'Estude e publique quando quiser',
    text: 'Monte o plano pela sua rotina e comece. Para entrar no catálogo, a estação passa pela aprovação do Renan; seu progresso continua privado.',
    icon: <CircleHelp className="w-8 h-8" />,
  },
];

interface Props {
  tourId: string;
  userId?: string;
  steps?: TourStep[];
  /** Não abre sozinho para visitante em função de cadastrado. */
  autoOpen?: boolean;
}

export function GuidedTour({ tourId, userId, steps = CREATE_STATION_TOUR, autoOpen = true }: Props) {
  const storageKey = `synapse_tour_${tourId}_${userId || 'local'}`;
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!autoOpen) return;
    try {
      if (!localStorage.getItem(storageKey)) setOpen(true);
    } catch { /* armazenamento indisponível: tour só pelo botão */ }
  }, [autoOpen, storageKey]);

  const close = () => {
    setOpen(false);
    setIndex(0);
    try { localStorage.setItem(storageKey, 'seen'); } catch { /* ok */ }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const step = steps[index];
  const last = index === steps.length - 1;

  return (
    <>
      <button onClick={() => { setIndex(0); setOpen(true); }} className={btnGhost} aria-label="Como funciona criar estação">
        <CircleHelp className="w-4 h-4" /> Como funciona?
      </button>
      {open && (
        <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-slate-950/70 p-3" role="dialog" aria-modal="true" aria-label="Passo a passo: criar estação">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-5 shadow-2xl motion-safe:animate-[tourIn_.25s_ease-out]">
            <style>{`@keyframes tourIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}`}</style>
            <div className="flex items-start justify-between gap-3">
              <div key={index} className="text-indigo-500 motion-safe:animate-[tourIn_.25s_ease-out]">{step.icon}</div>
              <button onClick={close} className={btnGhost} aria-label="Fechar passo a passo"><X className="w-4 h-4" /></button>
            </div>
            <h3 className="mt-3 text-base font-bold text-slate-800 dark:text-white">{step.title}</h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{step.text}</p>
            <div className="mt-4 flex items-center justify-center gap-1.5" aria-label={`Passo ${index + 1} de ${steps.length}`}>
              {steps.map((_, i) => (
                <span key={i} className={`h-1.5 rounded-full transition-all motion-safe:duration-300 ${i === index ? 'w-6 bg-indigo-500' : 'w-1.5 bg-slate-300 dark:bg-slate-700'}`} />
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between gap-2">
              <button onClick={close} className={btnGhost}>Pular</button>
              <div className="flex gap-2">
                <button disabled={index === 0} onClick={() => setIndex(index - 1)} className={btnSecondary}>
                  <ChevronLeft className="w-4 h-4" /> Voltar
                </button>
                <button onClick={() => (last ? close() : setIndex(index + 1))} className={btnPrimary}>
                  {last ? 'Entendi' : 'Próximo'} {!last && <ChevronRight className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
