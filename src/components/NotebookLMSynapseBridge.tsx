import React, { useState, useEffect } from 'react';
import { Sparkles, ExternalLink, X, ArrowRight, ShieldCheck } from 'lucide-react';

const NOTEBOOKLM_HOME = 'https://notebooklm.google.com';

/** Só aceita link profundo do próprio NotebookLM; qualquer outra coisa cai na home. */
function resolveNotebookUrl(candidate: string | null | undefined): string {
  if (!candidate) return NOTEBOOKLM_HOME;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' && parsed.hostname === 'notebooklm.google.com') {
      return parsed.toString();
    }
  } catch {
    // URL inválida: usa a home oficial.
  }
  return NOTEBOOKLM_HOME;
}

/**
 * NotebookLM como link profundo honesto (Fase 0): não há API pública nem
 * conexão embutida. O SYNAPSE apenas abre o NotebookLM em janela externa
 * acoplada; login e dados ficam na conta Google do próprio usuário, lá.
 */
export const NotebookLMSynapseBridge: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [targetUrl, setTargetUrl] = useState(NOTEBOOKLM_HOME);

  useEffect(() => {
    const handleOpenNotebook = (e: CustomEvent<{ url?: string }>) => {
      const stored = (() => {
        try {
          return localStorage.getItem('synapse_notebooklm_url');
        } catch {
          return null;
        }
      })();
      setTargetUrl(resolveNotebookUrl(e.detail?.url || stored));
      setIsOpen(true);
    };

    window.addEventListener('open-notebooklm-bridge' as any, handleOpenNotebook as any);
    return () => {
      window.removeEventListener('open-notebooklm-bridge' as any, handleOpenNotebook as any);
    };
  }, []);

  const handleLaunch = () => {
    const availW = window.screen?.availWidth || 1280;
    const availH = window.screen?.availHeight || 800;
    const width = Math.max(480, Math.floor(availW * 0.5));
    const win = window.open(
      targetUrl,
      'synapse_coupled_window',
      `popup=yes,width=${width},height=${availH},left=${Math.max(0, availW - width)},top=0`
    );
    if (win) {
      try {
        win.opener = null;
      } catch {}
      win.focus();
    } else {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    }
    setIsOpen(false);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        <div className="relative p-6 bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950 text-white overflow-hidden border-b border-slate-800">
          <div className="flex items-center justify-between relative z-10 mb-3">
            <div className="inline-flex items-center gap-1.5 bg-indigo-900/60 border border-indigo-500/30 text-cyan-300 text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              <Sparkles className="w-3 h-3 text-amber-400" />
              <span>Link externo</span>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="p-1 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800/60 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <h3 className="text-lg font-bold text-white leading-tight mb-1">
            Google NotebookLM
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            O NotebookLM abre direto no site do Google, em janela acoplada ao lado do
            SYNAPSE. Não há conexão ou sincronização embutida: o login e os cadernos
            ficam na sua conta Google, lá.
          </p>
        </div>

        <div className="p-5 space-y-3.5">
          <button
            onClick={handleLaunch}
            className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-bold text-xs py-3 px-4 rounded-xl shadow-lg shadow-indigo-500/25 transition-all cursor-pointer"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Abrir NotebookLM em janela externa</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="text-center">
            <span className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
              <ShieldCheck className="w-3 h-3 text-emerald-500" />
              Autenticação feita diretamente no Google, sem passar pelo SYNAPSE
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
