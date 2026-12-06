import React, { useState, useEffect, useRef } from 'react';
import { MaterialItem } from '../types';
import {
  extractEmbedUrl,
  openCoupledWindow,
  openFloatingNotebookWindow,
  buildKalturaEmbedUrl,
  embedSandbox,
  isHttpUrl,
  isValidFocusEntryId,
} from '../utils/media';
import { FloatingNotebook } from './FloatingNotebook';
import {
  X,
  ExternalLink,
  Globe,
  Save,
  BookOpen,
  FileText,
  Video,
  Pin,
  RotateCcw,
  Info,
  AlertTriangle,
} from 'lucide-react';

interface MediaPanelProps {
  material: MaterialItem;
  courseNotes: string;
  onSaveNotes: (notes: string) => void;
  onClose: () => void;
}

export const MediaPanel: React.FC<MediaPanelProps> = ({
  material,
  courseNotes,
  onSaveNotes,
  onClose,
}) => {
  const [localNotes, setLocalNotes] = useState(courseNotes);
  const [saveToast, setSaveToast] = useState(false);
  const [floatingWin, setFloatingWin] = useState<Window | null>(null);
  const [isPiP, setIsPiP] = useState(false);
  const [showSnapHelp, setShowSnapHelp] = useState(false);

  const notesDirtyRef = useRef(false);
  useEffect(() => {
    // Não reverte texto digitado (sidebar ou caderno flutuante) com a prop antiga.
    if (!notesDirtyRef.current) setLocalNotes(courseNotes);
  }, [courseNotes]);

  // Clean up floating window on unmount if open
  useEffect(() => {
    return () => {
      if (floatingWin && !floatingWin.closed) {
        try {
          floatingWin.close();
        } catch {}
      }
    };
  }, [floatingWin]);

  // Focus: Entry ID válido tem prioridade (embed oficial Kaltura).
  // Sem Entry ID, usa a URL cadastrada como link direto (janela acoplada).
  const focusEmbedUrl =
    material.type === 'focus' || material.entryId
      ? buildKalturaEmbedUrl(material.entryId, material.partnerId || '2608811')
      : null;
  const rawUrl = isHttpUrl(material.url) ? material.url!.trim() : '';
  const embedUrl = focusEmbedUrl || (rawUrl ? extractEmbedUrl(rawUrl, material.partnerId || '2608811') : null);
  const hasInvalidEntryId = !!material.entryId && !isValidFocusEntryId(material.entryId);
  const hasText = material.type === 'text' && !!material.data?.trim();

  const handleSaveNotes = (textToSave?: string) => {
    const text = textToSave !== undefined ? textToSave : localNotes;
    notesDirtyRef.current = false;
    setLocalNotes(text);
    // Uma única via: onSaveNotes(texto). Nada de reler DOM nem salvar em dobro.
    onSaveNotes(text);
    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 2500);
  };

  const handleCoupledOpen = () => {
    // Link direto da fonte; só com Entry ID (sem URL) abre o embed oficial.
    const target = rawUrl || embedUrl || '';
    if (!target) return;
    const success = openCoupledWindow(target);
    if (!success && (window as any).showToast) {
      (window as any).showToast('Não foi possível abrir: link inválido ou pop-ups bloqueados.', 'warning');
    }
  };

  const handleOpenFloatingNotebook = async () => {
    try {
      const res = await openFloatingNotebookWindow({
        title: material.title,
        width: 450,
        height: 620,
      });
      if (res && res.win) {
        setFloatingWin(res.win);
        setIsPiP(res.isPiP);

        // Listen for user closing the floating window to restore sidebar view
        const cleanupListener = () => {
          setFloatingWin(null);
          setIsPiP(false);
        };
        res.win.addEventListener('pagehide', cleanupListener);
        res.win.addEventListener('beforeunload', cleanupListener);

        if ((window as any).showToast) {
          (window as any).showToast(
            res.isPiP
              ? '📌 Caderno fixado sempre no topo!'
              : 'Caderno aberto em janela flutuante.',
            'success'
          );
        }
      }
    } catch (err) {
      console.error('Erro ao abrir caderno flutuante:', err);
    }
  };

  const handleCloseFloatingNotebook = () => {
    if (floatingWin && !floatingWin.closed) {
      try {
        floatingWin.close();
      } catch {}
    }
    setFloatingWin(null);
    setIsPiP(false);
  };

  // Abre tanto a janela da aula quanto o caderno fixado no topo em um clique!
  const handleOpenAulaWithFloatingNotes = async () => {
    handleCoupledOpen();
    setTimeout(() => {
      handleOpenFloatingNotebook();
    }, 300);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-50 dark:bg-slate-950/95 backdrop-blur-md animate-in fade-in duration-200">
      {/* Media Top Navigation Bar */}
      <div className="flex items-center justify-between px-3 sm:px-4 py-2.5 sm:py-3 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white shrink-0">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="w-8 h-8 rounded-lg bg-indigo-900/80 border border-indigo-700/60 flex items-center justify-center shrink-0">
            {material.type === 'focus' || material.type === 'link' ? (
              <Video className="w-4 h-4 text-cyan-400" />
            ) : (
              <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            )}
          </div>
          <div className="truncate">
            <h3 className="text-sm font-bold text-slate-800 dark:text-white truncate">{material.title}</h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
              {material.category || 'Leitor Acoplado SYNAPSE'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {(rawUrl || embedUrl) && (
            <>
              {/* Botão Conjugado: Aula + Caderno Flutuante Sempre no Topo */}
              <button
                onClick={handleOpenAulaWithFloatingNotes}
                className="flex items-center gap-1.5 bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white border border-indigo-400/40 text-xs font-bold px-3 py-1.5 rounded-xl shadow-md shadow-indigo-600/25 transition-all cursor-pointer"
                title="Abre a aula na Janela Acoplada e o Caderno flutuando fixado no topo (não some ao clicar!)"
              >
                <Pin className="w-3.5 h-3.5 text-amber-300" />
                <span className="hidden md:inline">Aula + Caderno Flutuante</span>
                <span className="md:hidden">Aula + Caderno</span>
              </button>

              <button
                onClick={handleCoupledOpen}
                className="flex items-center gap-1.5 bg-slate-200 dark:bg-slate-800 hover:bg-indigo-600 dark:hover:bg-indigo-600 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold px-2.5 py-1.5 rounded-xl transition-all cursor-pointer"
                title="Abrir conteúdo em janela suspensa acoplada (Atalho: Ctrl+Shift+F)"
              >
                <ExternalLink className="w-3.5 h-3.5 text-cyan-400" />
                <span>Janela Acoplada</span>
              </button>
            </>
          )}

          <button
            onClick={() => setShowSnapHelp((prev) => !prev)}
            className="p-1.5 text-slate-500 hover:text-slate-200 hover:bg-slate-800 rounded-xl transition-colors cursor-pointer hidden sm:block"
            title="Dica de organização de janelas (Win + Setas)"
          >
            <Info className="w-4 h-4 text-cyan-400" />
          </button>

          <button
            onClick={onClose}
            className="p-2 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white hover:bg-slate-200 dark:bg-slate-800 rounded-xl transition-colors cursor-pointer"
            title="Fechar leitor"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Snap / Split Screen Helper Banner (Dismissible) */}
      {showSnapHelp && (
        <div className="bg-indigo-950/90 border-b border-indigo-700/50 px-4 py-2 flex items-center justify-between text-xs text-indigo-200 animate-in fade-in">
          <div className="flex items-center gap-2">
            <span className="font-bold text-amber-300">💡 Dica de Tela Dividida 50/50:</span>
            <span>
              Pressione <kbd className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-[11px] text-white">Win</kbd> + <kbd className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-[11px] text-white">⬅</kbd> no SYNAPSE e <kbd className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-[11px] text-white">Win</kbd> + <kbd className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-[11px] text-white">➡</kbd> na janela da aula para encaixar as duas telas perfeitamente lado a lado sem sobreposição!
            </span>
          </div>
          <button
            onClick={() => setShowSnapHelp(false)}
            className="text-slate-400 hover:text-white text-xs px-2 py-0.5 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Split Layout: Media Viewer Left (2/3 or full), Notes Right (1/3) */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Container: Media Player / Bridge UI */}
        <div id="mp-container" className="relative flex-1 bg-slate-50 dark:bg-slate-950 flex flex-col overflow-hidden border-r border-slate-200 dark:border-slate-800">
          {hasText ? (
            <div className="p-6 overflow-y-auto max-w-4xl mx-auto w-full text-slate-800 dark:text-slate-200 leading-relaxed text-sm space-y-4">
              <div className="border-b border-slate-200 dark:border-slate-800 pb-4 mb-4">
                <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                  Documento de Leitura
                </span>
                <h2 className="text-2xl font-bold text-slate-800 dark:text-white mt-1">{material.title}</h2>
              </div>
              <div className="whitespace-pre-wrap font-sans text-slate-800 dark:text-slate-300">
                {material.data}
              </div>
            </div>
          ) : embedUrl ? (
            <iframe
              src={embedUrl}
              sandbox={embedSandbox(embedUrl)}
              referrerPolicy="strict-origin-when-cross-origin"
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
              allowFullScreen
              className="w-full h-full border-0 absolute inset-0"
              title={material.title}
            />
          ) : rawUrl ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-4">
              <Globe className="w-12 h-12 text-indigo-500" />
              <div className="space-y-1 max-w-md">
                <h4 className="text-base font-bold text-slate-800 dark:text-white">Fonte externa — abre fora do player</h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Este link não é um embed oficial permitido (YouTube, Drive preview ou Focus/Kaltura),
                  então o SYNAPSE não o embute. Abra por link direto em janela acoplada e faça login
                  direto no provedor (Drive/Focus), com a sua conta.
                </p>
                <p className="text-[11px] font-mono text-slate-500 break-all">{rawUrl}</p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  onClick={handleCoupledOpen}
                  className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition-all cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir em janela acoplada</span>
                </button>
                <button
                  onClick={() => window.open(rawUrl, '_blank', 'noopener,noreferrer')}
                  className="flex items-center gap-1.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold px-4 py-2.5 rounded-xl transition-all cursor-pointer"
                >
                  <span>Abrir em nova guia</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-4">
              <AlertTriangle className="w-12 h-12 text-amber-500" />
              <div className="space-y-1 max-w-md">
                <h4 className="text-base font-bold text-slate-800 dark:text-white">Material sem fonte cadastrada</h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {hasInvalidEntryId
                    ? `O Entry ID do Focus cadastrado ("${material.entryId}") é inválido e não há URL válida. Corrija o cadastro na Grade: informe um Entry ID válido (ex.: 1_abc12345) ou o link direto da aula no Focus.`
                    : material.type === 'text'
                      ? 'Este material de texto está vazio. Corrija o cadastro na Grade e cole o conteúdo.'
                      : 'Este material não tem URL nem Entry ID válido, por isso não há player para abrir. Corrija o cadastro na Grade informando o link (Drive/YouTube/Focus) ou o Entry ID.'}
                </p>
              </div>
              <button
                onClick={onClose}
                className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition-all cursor-pointer"
              >
                Fechar e corrigir na Grade
              </button>
            </div>
          )}
        </div>

        {/* Right Sidebar: Caderno de Anotações (#cv-notes) */}
        <div className="w-full lg:w-96 bg-slate-100 dark:bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 flex flex-col h-64 lg:h-full shrink-0">
          <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-100 dark:bg-slate-900/90">
            <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300 font-bold text-xs uppercase tracking-wider">
              <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Caderno de Notas</span>
            </div>

            <div className="flex items-center gap-1.5">
              {saveToast && (
                <span className="text-xs font-semibold text-emerald-400 animate-in fade-in mr-1">
                  Salvo!
                </span>
              )}

              {/* Botão Fixar no Topo (Always On Top PiP) */}
              {!floatingWin ? (
                <button
                  onClick={handleOpenFloatingNotebook}
                  className="flex items-center gap-1 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-[11px] font-bold px-2 py-1 rounded-lg transition-all cursor-pointer"
                  title="Fixar o caderno em uma janela flutuante sempre no topo sobre a aula (não some ao clicar!)"
                >
                  <Pin className="w-3 h-3 text-amber-400" />
                  <span>Fixar no Topo</span>
                </button>
              ) : (
                <button
                  onClick={handleCloseFloatingNotebook}
                  className="flex items-center gap-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-[11px] font-semibold px-2 py-1 rounded-lg transition-all cursor-pointer"
                  title="Trazer o caderno de volta para esta barra lateral"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Retornar</span>
                </button>
              )}
            </div>
          </div>

          {/* If floating is active, show docked feedback state */}
          {floatingWin && !floatingWin.closed ? (
            <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-4 bg-slate-900/40">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shadow-inner">
                <Pin className="w-7 h-7 animate-bounce text-amber-400" />
              </div>
              <div className="space-y-1 max-w-[260px]">
                <h4 className="text-sm font-bold text-white">Caderno Flutuando no Topo</h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  O caderno está ativo na janela suspensa. Você pode clicar na aula do Focus à vontade: o caderno não sumirá!
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-[11px] text-slate-300 max-w-[260px] text-left">
                ✨ <strong>Salvamento Ativo:</strong> Cada palavra digitada na janela flutuante é gravada diretamente no seu curso.
              </div>
              <button
                onClick={handleCloseFloatingNotebook}
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-semibold px-4 py-2 rounded-xl border border-slate-700 flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Trazer Caderno de Volta</span>
              </button>
            </div>
          ) : (
            <div className="flex-1 p-3 flex flex-col">
              <textarea
                id="cv-notes"
                value={localNotes}
                onChange={(e) => { notesDirtyRef.current = true; setLocalNotes(e.target.value); }}
                placeholder="Digite aqui suas anotações, mapas mentais ou pontos importantes deste material..."
                className="w-full flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 text-xs md:text-sm text-slate-800 dark:text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:focus:ring-indigo-500 resize-none font-mono"
              />
              <div className="mt-3 flex items-center justify-between">
                <span className="text-[11px] text-slate-500 dark:text-slate-500">
                  {localNotes.length} caracteres
                </span>
                <button
                  onClick={() => handleSaveNotes()}
                  className="flex items-center gap-1.5 bg-indigo-600 dark:bg-indigo-600 hover:bg-indigo-500 dark:hover:bg-indigo-500 text-white text-xs font-bold px-4 py-2 rounded-xl transition-all cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Salvar Caderno</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Floating Notebook Portal Window */}
      {floatingWin && (
        <FloatingNotebook
          targetWindow={floatingWin}
          isPiP={isPiP}
          title={material.title}
          category={material.category}
          notes={localNotes}
          onChange={(text) => { notesDirtyRef.current = true; setLocalNotes(text); }}
          onSave={(text) => handleSaveNotes(text)}
          onClose={handleCloseFloatingNotebook}
        />
      )}
    </div>
  );
};

