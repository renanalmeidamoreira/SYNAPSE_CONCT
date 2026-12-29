import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Download, ExternalLink, Globe, RefreshCw, Save, Check } from 'lucide-react';
import { StudyCreationActions, type StudyCreationContext, type StudyCreationKind } from './StationCreationSystem';
import { MaterialItem } from '../types';
import {
  buildKalturaEmbedUrl,
  embedSandbox,
  extractEmbedUrl,
  isHttpUrl,
} from '../utils/media';
import { getEditalDownloadUrl } from '../utils/editalLinks';

/**
 * Asset estático do próprio SYNAPSE (ex.: PDF da Prova Comentada em
 * public/): caminho da mesma origem, sem host. Só PDF local entra;
 * qualquer outra coisa continua seguindo a regra de fonte externa.
 */
function isLocalPdfPath(rawUrl: string | undefined | null): boolean {
  if (!rawUrl) return false;
  const u = rawUrl.trim();
  // Blob criado pelo próprio app (ex.: PDF da Prova Comentada).
  if (u.startsWith('blob:')) return true;
  return (
    u.startsWith('/') &&
    !u.startsWith('//') &&
    !u.includes('\\') &&
    /\.pdf(?:[?#].*)?$/i.test(u)
  );
}

interface ExternalSourceWindowProps {
  title: string;
  url?: string;
  material?: MaterialItem | null;
  notesText?: string;
  onSaveNotes?: (text: string) => void;
  onBack: () => void;
  /** Criar mapa/flashcards deste material, voltando para a aba da estação. */
  onCreateFromStudy?: (kind: StudyCreationKind, context: StudyCreationContext) => void;
}

/**
 * Janela interna de fontes externas (decisão de Renan, 12/12/2026).
 * Renderizada no campo principal do SYNAPSE, com a barra lateral visível.
 * Iframe só para embed oficial da allowlist (Drive/Docs/Slides preview,
 * YouTube nocookie, Vimeo, Kaltura/Focus com Entry ID validado), com
 * sandbox mínimo. Fonte que não permite incorporação ou exige login
 * (ex.: Focus comum) não é forçada nem passa por proxy: mostra aviso
 * honesto e botão para abrir em janela externa do navegador.
 */
export const ExternalSourceWindow: React.FC<ExternalSourceWindowProps> = ({
  title,
  url,
  material,
  notesText = '',
  onSaveNotes,
  onBack,
  onCreateFromStudy,
}) => {
  const initialUrl = (material?.url && (isHttpUrl(material.url) || isLocalPdfPath(material.url)) ? material.url.trim() : url || '').trim();
  const [currentUrl, setCurrentUrl] = useState(initialUrl);
  const [inputUrl, setInputUrl] = useState(initialUrl);
  const [pageTitle, setPageTitle] = useState(title);
  const [iframeKey, setIframeKey] = useState(0);
  const [showNotes, setShowNotes] = useState(false);
  const [notes, setNotes] = useState(notesText);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  const textContent = material?.type === 'text' && material.data?.trim() ? material.data : null;

  const embedUrl = useMemo(() => {
    if (textContent) return null;
    // Focus: Entry ID validado tem prioridade (embed oficial Kaltura),
    // só enquanto a URL exibida é a do material original.
    if (material && currentUrl === initialUrl) {
      const focusEmbed =
        material.type === 'focus' || material.entryId
          ? buildKalturaEmbedUrl(material.entryId, material.partnerId || '2608811')
          : null;
      if (focusEmbed) return focusEmbed;
    }
    if (isLocalPdfPath(currentUrl)) return currentUrl;
    return currentUrl ? extractEmbedUrl(currentUrl, material?.partnerId || '2608811') : null;
  }, [currentUrl, initialUrl, material, textContent]);

  const isLocalPdf = isLocalPdfPath(currentUrl);
  const externalUrl = isHttpUrl(currentUrl) || isLocalPdf ? currentUrl : embedUrl;
  // Download direto só de PDF em domínio oficial reconhecível, sem proxy:
  // o navegador baixa da própria fonte.
  const pdfDownloadUrl = getEditalDownloadUrl({ linkOficial: currentUrl });
  const provider = useMemo(() => {
    if (isLocalPdfPath(currentUrl)) return 'SYNAPSE · arquivo da estação';
    try {
      return new URL(currentUrl).hostname.replace(/^www\./, '');
    } catch {
      return 'Fonte externa';
    }
  }, [currentUrl]);

  const handleNavigate = (e: React.FormEvent) => {
    e.preventDefault();
    let formatted = inputUrl.trim();
    if (formatted && !formatted.startsWith('http://') && !formatted.startsWith('https://')) {
      formatted = `https://${formatted}`;
    }
    if (!isHttpUrl(formatted)) return;
    try {
      setPageTitle(new URL(formatted).hostname.replace(/^www\./, ''));
    } catch {}
    setCurrentUrl(formatted);
    setInputUrl(formatted);
    setIframeKey((k) => k + 1);
  };

  const handleOpenExternal = () => {
    if (externalUrl) window.open(externalUrl, '_blank', 'noopener,noreferrer');
  };

  const handleSaveNotes = () => {
    onSaveNotes?.(notes);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <section
      aria-label={`Fonte externa: ${pageTitle}`}
      className="flex flex-col h-[calc(100dvh-10.5rem)] min-h-[420px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden animate-in fade-in duration-200"
    >
      {/* Barra da janela interna: voltar, título, endereço, janela externa */}
      <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold cursor-pointer shrink-0"
          title="Voltar (Esc)"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Voltar</span>
        </button>

        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold text-slate-800 dark:text-white truncate">{pageTitle}</h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {material?.category || provider}
          </p>
        </div>

        {!isLocalPdf && (
        <form onSubmit={handleNavigate} className="hidden md:block flex-1 max-w-md">
          <input
            type="text"
            value={inputUrl}
            onChange={(e) => setInputUrl(e.target.value)}
            placeholder="https://..."
            aria-label="Endereço da fonte externa"
            className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </form>
        )}

        {embedUrl && (
          <button
            onClick={() => setIframeKey((k) => k + 1)}
            className="p-2.5 min-h-[44px] rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
            title="Recarregar"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        )}

        {onSaveNotes && (
          <button
            onClick={() => setShowNotes((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl text-sm font-semibold cursor-pointer shrink-0 ${
              showNotes
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100'
            }`}
            title={showNotes ? 'Ocultar caderno' : 'Mostrar caderno'}
          >
            <BookOpen className="w-4 h-4" />
            <span className="hidden sm:inline">Caderno</span>
          </button>
        )}

        {pdfDownloadUrl && (
          <a
            href={pdfDownloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            download
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold cursor-pointer shrink-0"
            title="Baixar o PDF direto do domínio oficial, sem intermediário"
          >
            <Download className="w-4 h-4" />
            <span className="hidden lg:inline">Baixar PDF</span>
          </a>
        )}

        {externalUrl && (
          <button
            onClick={handleOpenExternal}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold cursor-pointer shrink-0"
            title="Abrir em janela externa do navegador"
          >
            <ExternalLink className="w-4 h-4" />
            <span className="hidden lg:inline">Janela externa</span>
          </button>
        )}
      </div>

      {material && onCreateFromStudy && (
        <div className="shrink-0 border-b border-indigo-500/25 bg-slate-950/80 px-3 py-2.5">
          <p className="mb-2 truncate text-[11px] font-bold text-slate-300">
            Estudando {material.category?.trim() || 'esta matéria'} · transforme em revisão
          </p>
          <StudyCreationActions
            context={{
              discipline: material.category?.trim() || 'Sem disciplina',
              materialId: material.id,
              materialTitle: material.title,
              materialExcerpt:
                material.type === 'text' && material.data?.trim()
                  ? material.data.trim().slice(0, 4000)
                  : undefined,
            }}
            onCreate={onCreateFromStudy}
          />
        </div>
      )}

      <div className="flex-1 flex overflow-hidden">
        <div className="flex-1 min-w-0 flex flex-col bg-white dark:bg-slate-950 relative">
          {textContent ? (
            <div className="p-6 overflow-y-auto max-w-4xl mx-auto w-full text-slate-800 dark:text-slate-200 leading-relaxed text-sm">
              <h2 className="text-2xl font-bold text-slate-800 dark:text-white mb-4">{pageTitle}</h2>
              <div className="whitespace-pre-wrap">{textContent}</div>
            </div>
          ) : embedUrl ? (
            <iframe
              key={`external-frame-${iframeKey}`}
              src={embedUrl}
              title={pageTitle}
              sandbox={isLocalPdf ? undefined : embedSandbox(embedUrl)}
              referrerPolicy="strict-origin-when-cross-origin"
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
              allowFullScreen
              className="w-full h-full border-0 flex-1 bg-white"
            />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-4 bg-slate-50 dark:bg-slate-950">
              <Globe className="w-12 h-12 text-indigo-500" />
              <div className="space-y-2 max-w-md">
                <h4 className="text-base font-bold text-slate-800 dark:text-white">
                  {pdfDownloadUrl ? 'Edital em PDF na fonte oficial' : 'Esta fonte abre fora do SYNAPSE'}
                </h4>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {pdfDownloadUrl
                    ? `Este PDF está em domínio oficial (${provider}). Baixe direto da fonte, sem intermediário do SYNAPSE, ou abra em janela externa para ler no navegador.`
                    : externalUrl
                      ? `${provider} não permite incorporação oficial aqui ou exige login direto no site. O SYNAPSE não força essa abertura nem usa intermediário: abra em janela externa, faça login lá com a sua conta e volte para esta aba quando terminar.`
                      : 'Este material não tem link válido cadastrado. Volte e corrija o cadastro na Grade.'}
                </p>
                {externalUrl && (
                  <p className="text-[11px] font-mono text-slate-500 break-all">{externalUrl}</p>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {pdfDownloadUrl && (
                  <a
                    href={pdfDownloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    download
                    className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold px-4 py-2.5 min-h-[44px] rounded-xl cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Baixar PDF oficial
                  </a>
                )}
                {externalUrl && (
                  <button
                    onClick={handleOpenExternal}
                    className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold px-4 py-2.5 min-h-[44px] rounded-xl cursor-pointer"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Abrir em janela externa
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {showNotes && onSaveNotes && (
          <aside className="w-72 lg:w-80 shrink-0 border-l border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 flex flex-col">
            <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                Caderno
              </span>
              <button
                onClick={handleSaveNotes}
                className="inline-flex items-center gap-1 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-2.5 py-1.5 rounded-lg cursor-pointer"
              >
                {saved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                {saved ? 'Salvo!' : 'Salvar'}
              </button>
            </div>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Anote aqui os pontos importantes deste material..."
              className="flex-1 m-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 text-sm text-slate-800 dark:text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
            />
          </aside>
        )}
      </div>
    </section>
  );
};
