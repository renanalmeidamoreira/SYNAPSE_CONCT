import React, { useState, useEffect, memo } from 'react';
import {
  Globe,
  X,
  ExternalLink,
  RefreshCw,
  FileText,
  Save,
  Sparkles,
  Copy,
  Check,
  ChevronRight,
  ShieldCheck,
  PanelRightClose,
  PanelRightOpen,
  Loader2,
  BookOpen,
  Maximize2,
  Minimize2,
  AlertTriangle,
  Pin,
  RotateCcw,
} from 'lucide-react';
import { callGeminiAPI } from '../utils/gemini';
import { openCoupledWindow, openFloatingNotebookWindow, formatEmbeddableUrl } from '../utils/media';
import { FloatingNotebook } from './FloatingNotebook';
import { WindowSnapAnimation } from './WindowSnapAnimation';

interface InAppWebViewerModalProps {
  url: string;
  title?: string;
  notesText?: string;
  onSaveNotes?: (text: string) => void;
  onClose: () => void;
}

export const InAppWebViewerModalComponent: React.FC<InAppWebViewerModalProps> = ({
  url,
  title,
  notesText = '',
  onSaveNotes,
  onClose,
}) => {
  const [currentUrl, setCurrentUrl] = useState<string>(url || 'https://concursosnobrasil.com/concursos/mg/');
  const [inputUrl, setInputUrl] = useState<string>(url || 'https://concursosnobrasil.com/concursos/mg/');
  const [pageTitle, setPageTitle] = useState<string>(title || 'Portal do Concurso');
  
  const [notes, setNotes] = useState<string>(notesText);
  const [isSaved, setIsSaved] = useState<boolean>(false);
  const [showNotesSidebar, setShowNotesSidebar] = useState<boolean>(true);
  const [isMaximized, setIsMaximized] = useState<boolean>(false);
  const [iframeKey, setIframeKey] = useState<number>(0);
  const [hasCopied, setHasCopied] = useState<boolean>(false);
  const [isSummarizing, setIsSummarizing] = useState<boolean>(false);

  // Storage Access API state
  const [storageStatus, setStorageStatus] = useState<'idle' | 'granted' | 'requested' | 'notice'>('idle');
  const [storageMessage, setStorageMessage] = useState<string | null>(null);
  const [floatingWin, setFloatingWin] = useState<Window | null>(null);
  const [isPiP, setIsPiP] = useState<boolean>(false);

  // Clean up floating window on unmount
  useEffect(() => {
    return () => {
      if (floatingWin && !floatingWin.closed) {
        try {
          floatingWin.close();
        } catch {}
      }
    };
  }, [floatingWin]);

  // X-Frame-Options / CSP block detection state
  const [frameSupportNotice, setFrameSupportNotice] = useState<{
    blocked: boolean;
    reason?: string;
    message?: string;
  } | null>(null);

  const { formattedUrl, isDirectlyEmbeddable, domainName, isGoogleDriveFullApp } = formatEmbeddableUrl(currentUrl);

  // Checagem assíncrona não-bloqueante de suporte a X-Frame-Options / CSP
  useEffect(() => {
    let isMounted = true;
    const checkSupport = async () => {
      try {
        const res = await fetch(`/api/check-frame-support?url=${encodeURIComponent(currentUrl)}`);
        if (res.ok) {
          const data = await res.json();
          if (isMounted && data.embeddable === false) {
            setFrameSupportNotice({
              blocked: true,
              reason: data.reason,
              message: data.message,
            });
          } else if (isMounted) {
            setFrameSupportNotice(null);
          }
        }
      } catch {
        // Ignora erros de checagem para não impactar a exibição padrão
      }
    };
    checkSupport();
    return () => {
      isMounted = false;
    };
  }, [currentUrl]);

  // Solicitar acesso de armazenamento e cookies (Storage Access API)
  const handleRequestStorageAccess = async () => {
    try {
      let siteOrigin = '';
      try {
        siteOrigin = new URL(currentUrl).origin;
      } catch {
        siteOrigin = window.location.origin;
      }

      // 1. Tentar Document.requestStorageAccessFor (Chrome 119+ na janela de topo)
      if ('requestStorageAccessFor' in (document as any)) {
        try {
          await (document as any).requestStorageAccessFor(siteOrigin);
          setStorageStatus('granted');
          setStorageMessage(`Sessão autorizada para ${siteOrigin}`);
          setTimeout(() => setStorageMessage(null), 4500);
          return;
        } catch (err) {
          console.warn('[StorageAccess] requestStorageAccessFor falhou:', err);
        }
      }

      // 2. Tentar document.requestStorageAccess
      if ('requestStorageAccess' in document) {
        try {
          await (document as any).requestStorageAccess();
          setStorageStatus('granted');
          setStorageMessage('Permissão de sessão concedida pelo navegador.');
          setTimeout(() => setStorageMessage(null), 4500);
          return;
        } catch (err) {
          console.warn('[StorageAccess] requestStorageAccess falhou:', err);
        }
      }

      // 3. Notificar o usuário
      setStorageStatus('requested');
      setStorageMessage('Solicitação de sessão enviada. Se o portal bloquear cookies, use a Janela Acoplada.');
      setTimeout(() => setStorageMessage(null), 5000);
    } catch (err: any) {
      console.error('Erro ao solicitar Storage Access:', err);
      setStorageStatus('notice');
      setStorageMessage('Sessão restrita pelo navegador. Utilize a Janela Acoplada para login direto.');
      setTimeout(() => setStorageMessage(null), 5000);
    }
  };

  const handleNavigate = (e: React.FormEvent) => {
    e.preventDefault();
    let formatted = inputUrl.trim();
    if (formatted && !formatted.startsWith('http://') && !formatted.startsWith('https://')) {
      formatted = `https://${formatted}`;
    }

    try {
      const parsed = new URL(formatted);
      setPageTitle(parsed.hostname.replace('www.', ''));
    } catch {}

    setCurrentUrl(formatted);
    setInputUrl(formatted);
    // Só atualiza a key do iframe quando o usuário pede navegação direta
    setIframeKey((prev) => prev + 1);
  };

  const handleRefresh = () => {
    // Recarregamento explícito requisitado pelo usuário
    setIframeKey((prev) => prev + 1);
  };

  const handleSaveNotes = (textToSave?: string) => {
    const targetText = textToSave !== undefined ? textToSave : notes;
    setNotes(targetText);
    if (onSaveNotes) {
      onSaveNotes(targetText);
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 2500);
    }
  };

  const handleOpenFloatingNotebook = async () => {
    try {
      const res = await openFloatingNotebookWindow({
        title: pageTitle,
        width: 450,
        height: 620,
      });
      if (res && res.win) {
        setFloatingWin(res.win);
        setIsPiP(res.isPiP);

        const cleanupListener = () => {
          setFloatingWin(null);
          setIsPiP(false);
        };
        res.win.addEventListener('pagehide', cleanupListener);
        res.win.addEventListener('beforeunload', cleanupListener);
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

  const handleOpenExternal = () => {
    window.open(currentUrl, '_blank', 'noopener,noreferrer');
  };

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(currentUrl);
    setHasCopied(true);
    setTimeout(() => setHasCopied(false), 2000);
  };

  const handleSummarizeWithAI = async () => {
    setIsSummarizing(true);
    try {
      const prompt = `Analise e faça um resumo pedagógico estruturado do edital/concurso (${pageTitle} - ${currentUrl}):
- Órgão e Nível de Escolaridade
- Principais disciplinas a priorizar
- Dica de estratégia de estudo e resolução de questões`;

      const summary = await callGeminiAPI(prompt, 'Você é o tutor especialista em editais e concursos do SYNAPSE.');
      const header = `\n\n--- 🤖 RESUMO DO EDITAL (${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}) ---\n`;
      const newNotes = notes + header + summary + '\n-----------------------------------\n';
      setNotes(newNotes);
      if (onSaveNotes) {
        onSaveNotes(newNotes);
      }
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 3000);
    } catch (e) {
      console.error('Erro ao resumir edital:', e);
    } finally {
      setIsSummarizing(false);
    }
  };

  return (
    <div
      className={
        isMaximized
          ? 'fixed inset-0 z-[120] bg-slate-950 flex flex-col animate-in fade-in duration-200 overflow-hidden'
          : 'fixed top-0 right-0 bottom-0 z-[120] w-full md:w-1/2 lg:w-7/12 bg-slate-950 border-l border-slate-800 shadow-2xl flex flex-col animate-in slide-in-from-right duration-200 overflow-hidden'
      }
    >
      {/* Single Unified Header */}
      <div className="bg-slate-950 border-b border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-2.5 select-none shrink-0 shadow-lg">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="flex items-center gap-1.5 bg-indigo-950/80 border border-indigo-700/50 px-2 py-1 rounded-xl shrink-0">
            <Globe className="w-3.5 h-3.5 text-indigo-400" />
            <span className="text-xs font-bold text-indigo-200 truncate max-w-[140px] sm:max-w-[200px]">
              {pageTitle}
            </span>
          </div>

          <form onSubmit={handleNavigate} className="flex-1 max-w-md min-w-[140px]">
            <div className="relative flex items-center">
              <input
                type="text"
                value={inputUrl}
                onChange={(e) => setInputUrl(e.target.value)}
                placeholder="https://..."
                className="w-full bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 font-mono pr-7"
              />
              <button
                type="submit"
                className="absolute right-1.5 text-slate-400 hover:text-white p-0.5 cursor-pointer"
                title="Navegar"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Botão de Solicitação de Sessão / Storage Access API */}
          <button
            onClick={handleRequestStorageAccess}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
              storageStatus === 'granted'
                ? 'bg-emerald-950/80 border-emerald-600/60 text-emerald-300'
                : 'bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border-slate-800'
            }`}
            title="Solicitar permissão de cookies e sessão para este site (Storage Access API)"
          >
            {storageStatus === 'granted' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="hidden xl:inline">Sessão Ativa</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
                <span className="hidden lg:inline">Permitir sessão deste site</span>
                <span className="lg:hidden">Sessão</span>
              </>
            )}
          </button>

          {/* Refresh */}
          <button
            onClick={handleRefresh}
            className="p-1.5 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white rounded-xl border border-slate-800 transition-colors cursor-pointer"
            title="Recarregar página"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          {/* Copy link */}
          <button
            onClick={handleCopyUrl}
            className="p-1.5 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white rounded-xl border border-slate-800 transition-colors cursor-pointer hidden sm:block"
            title="Copiar URL"
          >
            {hasCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>

          {/* Coupled Window Option */}
          <button
            onClick={() => {
              if (currentUrl) {
                const ok = openCoupledWindow(currentUrl);
                if (!ok) {
                  window.open(currentUrl, '_blank', 'noopener,noreferrer');
                }
              }
            }}
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white rounded-xl text-xs font-semibold border border-slate-800 transition-colors cursor-pointer"
            title="Abrir em Janela Acoplada (posicionada ao lado do SYNAPSE)"
          >
            <span className="hidden md:inline">Janela Acoplada</span>
            <ExternalLink className="w-3.5 h-3.5 text-cyan-400" />
          </button>

          {/* Open Official Portal */}
          <button
            onClick={handleOpenExternal}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-sm shadow-indigo-600/30 cursor-pointer"
            title="Abrir no portal oficial em nova aba"
          >
            <span className="hidden sm:inline">Portal Oficial</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>

          {/* Toggle Sidebar */}
          <button
            onClick={() => setShowNotesSidebar(!showNotesSidebar)}
            className={`p-1.5 rounded-xl border transition-colors cursor-pointer ${
              showNotesSidebar
                ? 'bg-indigo-950/80 border-indigo-600/60 text-indigo-300'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
            title={showNotesSidebar ? 'Ocultar Caderno' : 'Exibir Caderno'}
          >
            {showNotesSidebar ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
          </button>

          {/* Toggle Maximize / Side Panel */}
          <button
            onClick={() => setIsMaximized(!isMaximized)}
            className="p-1.5 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white rounded-xl border border-slate-800 transition-colors cursor-pointer"
            title={isMaximized ? 'Restaurar para Painel Lateral' : 'Maximizar Tela Cheia'}
          >
            {isMaximized ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          {/* Close Panel */}
          <button
            onClick={onClose}
            className="p-1.5 bg-slate-900 hover:bg-rose-950/80 text-slate-400 hover:text-rose-300 rounded-xl border border-slate-800 hover:border-rose-700/50 transition-colors ml-0.5 cursor-pointer"
            title="Fechar Painel Lateral"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Feedback de Storage Access se ativo */}
      {storageMessage && (
        <div className="bg-indigo-950/90 border-b border-indigo-700/50 px-3.5 py-1.5 flex items-center justify-between text-indigo-200 text-xs shrink-0 animate-in fade-in">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
            <span>{storageMessage}</span>
          </div>
          <button onClick={() => setStorageMessage(null)} className="text-indigo-400 hover:text-white p-0.5">
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Aviso de X-Frame-Options / CSP para portais que bloqueiam embutimento */}
      {frameSupportNotice?.blocked && (
        <div className="bg-amber-950/95 border-b border-amber-600/50 px-3.5 py-2 flex items-center justify-between gap-3 text-amber-200 text-xs shrink-0 z-10 animate-in fade-in">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="truncate">
              Este site possui políticas estritas ({frameSupportNotice.reason || 'X-Frame-Options / CSP'}). Para evitar logout ou tela em branco, recomendamos abrir em <strong>Janela Acoplada</strong> ao lado do SYNAPSE.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => openCoupledWindow(currentUrl)}
              className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer flex items-center gap-1"
            >
              <span>Janela Acoplada</span>
              <ExternalLink className="w-3 h-3" />
            </button>
            <button
              onClick={() => setFrameSupportNotice(null)}
              className="text-amber-400 hover:text-white p-1"
              title="Dispensar aviso"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area: Split Workspace (Portal Info / Embed + Side Notes) */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left Side: Embed or Interactive Animated Window Snap Station */}
        <div className="flex-1 flex flex-col bg-slate-900 relative overflow-hidden">
          {isDirectlyEmbeddable && !frameSupportNotice?.blocked ? (
            <iframe
              key={`web-frame-${iframeKey}`}
              src={formattedUrl}
              className="w-full h-full border-none bg-white"
              title={pageTitle}
              sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-storage-access-by-user-activation"
              referrerPolicy="no-referrer-when-downgrade"
              allow="storage-access *; clipboard-read; clipboard-write; autoplay; encrypted-media; fullscreen; picture-in-picture; publickey-credentials-get *; identity-credentials-get *; camera; microphone"
              allowFullScreen
            />
          ) : (
            <WindowSnapAnimation
              url={currentUrl}
              title={pageTitle}
              onOpenCoupled={() => {
                const ok = openCoupledWindow(currentUrl);
                if (!ok) {
                  window.open(currentUrl, '_blank', 'noopener,noreferrer');
                }
              }}
              onOpenExternal={handleOpenExternal}
            />
          )}
        </div>

        {/* Right Side: Notes & AI Synthesis Panel */}
        {showNotesSidebar && (
          <div className="w-80 md:w-96 border-l border-slate-800 bg-slate-950 flex flex-col shrink-0 animate-in slide-in-from-right-4 duration-200">
            <div className="p-3.5 border-b border-slate-800 flex items-center justify-between bg-slate-900/60">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-400" />
                <span className="text-xs font-bold text-white">Caderno</span>
              </div>
              <div className="flex items-center gap-1.5">
                {!floatingWin ? (
                  <button
                    onClick={handleOpenFloatingNotebook}
                    className="bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-[11px] font-bold px-2 py-1 rounded-lg flex items-center gap-1 transition-all cursor-pointer"
                    title="Fixar caderno em janela flutuante sempre no topo sobre o navegador/documento"
                  >
                    <Pin className="w-3 h-3 text-amber-400" />
                    <span>Fixar no Topo</span>
                  </button>
                ) : (
                  <button
                    onClick={handleCloseFloatingNotebook}
                    className="bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold px-2 py-1 rounded-lg flex items-center gap-1 transition-all cursor-pointer"
                    title="Restaurar caderno na barra lateral"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Retornar</span>
                  </button>
                )}

                <button
                  onClick={handleSummarizeWithAI}
                  disabled={isSummarizing}
                  className="bg-indigo-950 hover:bg-indigo-900 text-indigo-300 border border-indigo-700/60 text-[11px] font-bold px-2 py-1 rounded-lg flex items-center gap-1 transition-all disabled:opacity-50 cursor-pointer"
                  title="Resumir edital com IA"
                >
                  {isSummarizing ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3 text-cyan-400" />
                  )}
                  <span>IA</span>
                </button>

                <button
                  onClick={() => handleSaveNotes()}
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 transition-all cursor-pointer ${
                    isSaved
                      ? 'bg-emerald-600 text-white'
                      : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                  }`}
                >
                  {isSaved ? <Check className="w-3 h-3" /> : <Save className="w-3 h-3" />}
                  <span>{isSaved ? 'Salvo!' : 'Salvar'}</span>
                </button>
              </div>
            </div>

            {floatingWin && !floatingWin.closed ? (
              <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-3 bg-slate-900/40">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center">
                  <Pin className="w-6 h-6 animate-bounce text-amber-400" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-xs font-bold text-white">Caderno Flutuante Ativo</h4>
                  <p className="text-[11px] text-slate-400 max-w-[220px]">
                    O caderno está fixado sobre a tela e salva suas notas em tempo real.
                  </p>
                </div>
                <button
                  onClick={handleCloseFloatingNotebook}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs px-3 py-1.5 rounded-xl border border-slate-700 flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Trazer de Volta</span>
                </button>
              </div>
            ) : (
              <div className="flex-1 p-3 flex flex-col">
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Anote aqui requisitos, prazos, banca, matérias de maior peso e observações do edital..."
                  className="flex-1 w-full bg-slate-900 border border-slate-800 rounded-2xl p-3 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500 resize-none font-sans leading-relaxed"
                />
                <div className="pt-2 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Salvo na Estação</span>
                  <span>{new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Floating Notebook Portal */}
      {floatingWin && (
        <FloatingNotebook
          targetWindow={floatingWin}
          isPiP={isPiP}
          title={pageTitle}
          category="SYNAPSE Navegador"
          notes={notes}
          onChange={(text) => setNotes(text)}
          onSave={(text) => handleSaveNotes(text)}
          onClose={handleCloseFloatingNotebook}
        />
      )}
    </div>
  );
};

// Evita re-renderizações desnecessárias por timers externos do App (ex: Pomodoro)
export const InAppWebViewerModal = memo(InAppWebViewerModalComponent);
