import React, { useEffect } from 'react';
import { X } from 'lucide-react';

/**
 * Sistema visual comum (prioridades 5 e 6 da auditoria visual):
 * três tipos de botão e uma casca de popup padronizada.
 * Alvo mínimo confortável no celular (44px) e texto legível (14px).
 */
export const btnPrimary =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-indigo-500 disabled:opacity-50 cursor-pointer';
export const btnSecondary =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer';
export const btnGhost =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white disabled:opacity-50 cursor-pointer';

interface ModalShellProps {
  onClose: () => void;
  children: React.ReactNode;
  /** sm = tarefa curta (folha no celular), md = formulário, lg = leitura/prova. */
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  zClass?: string;
}

const SIZE_CLASS: Record<NonNullable<ModalShellProps['size']>, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-3xl',
};

/**
 * Popup padronizado: fecha pelo fundo, pelo X e pela tecla Esc, sempre
 * do mesmo jeito. No celular vira folha inferior; em tela maior, cartão
 * centrado. O conteúdo interno mantém o próprio visual.
 */
export const ModalShell: React.FC<ModalShellProps> = ({
  onClose,
  children,
  size = 'md',
  label,
  zClass = 'z-50',
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className={`fixed inset-0 ${zClass} flex items-end justify-center bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200 sm:items-center sm:p-4`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      <div
        className={`relative max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-slate-100 shadow-2xl animate-in fade-in slide-in-from-bottom-4 duration-200 dark:bg-slate-900 sm:rounded-3xl ${SIZE_CLASS[size]}`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="absolute right-3 top-3 z-10 inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
        {children}
      </div>
    </div>
  );
};

/**
 * Fechamento padronizado para modais grandes já existentes (leitura,
 * tutor, workspace): Esc fecha e o clique no fundo fecha, igual ao
 * ModalShell, sem reescrever o conteúdo de cada modal.
 */
export function useModalDismiss(onClose: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return {
    backdropProps: {
      onClick: onClose,
      role: 'dialog' as const,
      'aria-modal': true,
    },
    panelProps: {
      onClick: (e: React.MouseEvent) => e.stopPropagation(),
    },
  };
}
