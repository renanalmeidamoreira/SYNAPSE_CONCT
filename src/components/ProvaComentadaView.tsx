import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpenCheck,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Minus,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import { CourseData, MaterialItem } from '../types';

/**
 * Prova Comentada (decisão de Renan, 13/12/2026): campo próprio dentro
 * da estação, ao lado de Provas & Simulados.
 *
 * Correção 20/12/2026 (print do celular do Renan): o PDF NÃO abre mais
 * na janela interna via iframe/plugin nativo do Android — lá só aparecia
 * um hash e o botão "Abrir" do visualizador do sistema. Agora as páginas
 * são renderizadas em canvas dentro do próprio SYNAPSE com pdf.js
 * (carregado sob demanda, só ao abrir), rolagem vertical e zoom. O PDF
 * original continua disponível como saída (abrir/baixar).
 */

type LoteId = 'q1-q10' | 'q11-q20' | 'q21-q30' | 'q31-q40' | 'q41-q50' | 'q51-q60' | 'q61-q70';
const LOTES: Record<LoteId, { titulo: string; rotulo: string; download: string }> = {
  'q1-q10': {
    titulo: 'Prova Comentada · FGV 2024 · Q1–Q10',
    rotulo: 'Q1–Q10',
    download: 'prova-comentada-fgv-2024-q1-q10.pdf',
  },
  'q11-q20': {
    titulo: 'Prova Comentada · FGV 2024 · Q11–Q20',
    rotulo: 'Q11–Q20',
    download: 'prova-comentada-fgv-2024-q11-q20.pdf',
  },
  'q21-q30': {
    titulo: 'Prova Comentada · FGV 2024 · Q21–Q30',
    rotulo: 'Q21–Q30',
    download: 'prova-comentada-fgv-2024-q21-q30.pdf',
  },
  'q31-q40': {
    titulo: 'Prova Comentada · FGV 2024 · Q31–Q40',
    rotulo: 'Q31–Q40',
    download: 'prova-comentada-fgv-2024-q31-q40.pdf',
  },
  'q41-q50': {
    titulo: 'Prova Comentada · FGV 2024 · Q41–Q50',
    rotulo: 'Q41–Q50',
    download: 'prova-comentada-fgv-2024-q41-q50.pdf',
  },
  'q51-q60': {
    titulo: 'Prova Comentada · FGV 2024 · Q51–Q60',
    rotulo: 'Q51–Q60',
    download: 'prova-comentada-fgv-2024-q51-q60.pdf',
  },
  'q61-q70': {
    titulo: 'Prova Comentada · FGV 2024 · Q61–Q70',
    rotulo: 'Q61–Q70',
    download: 'prova-comentada-fgv-2024-q61-q70.pdf',
  },
};

interface ProvaComentadaViewProps {
  course: CourseData;
  onOpenMedia: (item: MaterialItem) => void;
}

/** Uma página do PDF desenhada em canvas, na largura do aparelho. */
const PdfPage: React.FC<{
  pdf: any;
  pageNumber: number;
  zoom: number;
  titulo: string;
}> = ({ pdf, pageNumber, zoom, titulo }) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let renderTask: any = null;
    (async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled || !canvasRef.current || !wrapRef.current) return;
        const base = page.getViewport({ scale: 1 });
        const available = wrapRef.current.clientWidth || 360;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const scale = (available / base.width) * zoom * dpr;
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        renderTask = page.render({ canvasContext: ctx, viewport });
        await renderTask.promise;
        if (!cancelled) setRendered(true);
      } catch {
        /* página isolada falhou: as outras continuam */
      }
    })();
    return () => {
      cancelled = true;
      try {
        renderTask?.cancel?.();
      } catch {
        /* noop */
      }
    };
  }, [pdf, pageNumber, zoom]);

  return (
    <div ref={wrapRef} className="min-w-0">
      <div className="mb-1 text-center text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        Página {pageNumber}
      </div>
      <div className="flex justify-center overflow-x-auto rounded-xl bg-white p-1 shadow">
        <canvas
          ref={canvasRef}
          aria-label={`${titulo}, página ${pageNumber}`}
          className={rendered ? 'block max-w-none' : 'block min-h-[420px] w-full max-w-none bg-white'}
        />
      </div>
    </div>
  );
};

/** Leitor do piloto dentro do SYNAPSE: páginas em canvas, zoom e saída. */
const LoteReader: React.FC<{ lote: LoteId; onClose: () => void }> = ({ lote, onClose }) => {
  const { titulo, download } = LOTES[lote];
  const [pdf, setPdf] = useState<any>(null);
  const [numPages, setNumPages] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const pdfjs: any = await import('pdfjs-dist');
        const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        // Bytes do próprio app (chunk base64 já existente): não depende
        // de rota pública nem de plugin do aparelho.
        const mod =
          lote === 'q1-q10'
            ? await import(
                '../assets/prova-comentada/fgv-2024-investigador-pc-mg-tipo1-q1-q10.pdf.b64.txt?raw'
              )
            : lote === 'q11-q20'
              ? await import(
                  '../assets/prova-comentada/fgv-2024-investigador-pc-mg-tipo1-q11-q20.pdf.b64.txt?raw'
                )
              : lote === 'q21-q30'
                ? await import(
                    '../assets/prova-comentada/fgv-2024-investigador-pc-mg-tipo1-q21-q30.pdf.b64.txt?raw'
                  )
                : lote === 'q31-q40'
                  ? await import(
                      '../assets/prova-comentada/fgv-2024-investigador-pc-mg-tipo1-q31-q40.pdf.b64.txt?raw'
                    )
                  : lote === 'q41-q50'
                    ? await import(
                        '../assets/prova-comentada/fgv-2024-investigador-pc-mg-tipo1-q41-q50.pdf.b64.txt?raw'
                      )
                    : lote === 'q51-q60'
                      ? await import(
                          '../assets/prova-comentada/fgv-2024-investigador-pc-mg-tipo1-q51-q60.pdf.b64.txt?raw'
                        )
                      : await import(
                          '../assets/prova-comentada/fgv-2024-investigador-pc-mg-tipo1-q61-q70.pdf.b64.txt?raw'
                        );
        const b64 = (mod.default as string).replace(/\s/g, '');
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        // PDF original a partir dos mesmos bytes (o arquivo público não
        // vai no repositório; link fixo cairia na página inicial).
        setPdfUrl(URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })));
        const doc = await pdfjs.getDocument({ data: bytes }).promise;
        if (cancelled) return;
        setPdf(doc);
        setNumPages(doc.numPages);
      } catch {
        if (!cancelled) {
          setError(
            'Não foi possível carregar as páginas aqui dentro. Use o botão do PDF original abaixo — ele abre o arquivo completo.'
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section
      aria-label={titulo}
      className="syn-card min-w-0 p-3 shadow-xl sm:p-4"
    >
      <div className="mb-3 flex min-w-0 flex-wrap items-center gap-2">
        <h4 className="min-w-0 flex-1 break-words text-sm font-bold text-slate-800 dark:text-white">
          {titulo}
        </h4>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label="Diminuir zoom"
            onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.2).toFixed(2)))}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-200"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="min-w-[44px] text-center font-mono text-[11px] text-slate-600 dark:text-slate-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="Aumentar zoom"
            onClick={() => setZoom((z) => Math.min(2.4, +(z + 0.2).toFixed(2)))}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-200"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Fechar leitura"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-white dark:bg-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error ? (
        <p className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          {error}
        </p>
      ) : !pdf ? (
        <p className="flex items-center justify-center gap-2 py-10 text-xs font-bold text-slate-600 dark:text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin" />
          Carregando as páginas da prova comentada…
        </p>
      ) : (
        <div className="space-y-4">
          {Array.from({ length: numPages }, (_, i) => (
            <PdfPage key={i + 1} pdf={pdf} pageNumber={i + 1} zoom={zoom} titulo={titulo} />
          ))}
        </div>
      )}

      <div className="mt-4 flex min-w-0 flex-wrap gap-2">
        <a
          href={pdfUrl ?? undefined}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200 sm:flex-none"
        >
          <ExternalLink className="h-4 w-4 shrink-0" />
          Abrir PDF original
        </a>
        <a
          href={pdfUrl ?? undefined}
          download={download}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200 sm:flex-none"
        >
          <Download className="h-4 w-4 shrink-0" />
          Baixar PDF
        </a>
      </div>
    </section>
  );
};

export const ProvaComentadaView: React.FC<ProvaComentadaViewProps> = ({ course }) => {
  const [reading, setReading] = useState<LoteId | null>(null);
  const isPcMgPreview =
    course.demoType === 'pcmg-teste' ||
    course.id.startsWith('estacao-pcmg-teste-');

  return (
    <div className="min-w-0 space-y-4 animate-in fade-in duration-300">
      <div className="syn-card min-w-0 p-4 shadow-xl sm:p-6">
        <h3 className="flex min-w-0 items-center gap-2 text-xl font-bold text-slate-800 dark:text-white">
          <BookOpenCheck className="h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-400" />
          <span className="min-w-0 break-words">Prova Comentada</span>
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          Entenda por que a certa é certa, por que as outras caem e como
          chegar lá na próxima. Comentário original do SYNAPSE, gabarito
          só o oficial conferido.
        </p>
      </div>

      {isPcMgPreview ? (
        <>
          <article className="syn-card min-w-0 p-4 shadow-xl sm:p-6">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="inline-flex max-w-full items-center gap-1 rounded-md border border-emerald-300 bg-emerald-100 px-2 py-1 text-[10px] font-bold uppercase leading-tight text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 break-words">
                  Gabarito oficial definitivo conferido
                </span>
              </span>
              <span className="inline-flex max-w-full items-center rounded-md border border-amber-300 bg-amber-100 px-2 py-1 text-[10px] font-bold uppercase leading-tight text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                Q1–Q70 comentadas · 70/70
              </span>
            </div>

            <h4 className="mt-3 min-w-0 break-words text-base font-bold leading-snug text-slate-800 dark:text-white">
              FGV 2024 · Investigador PC MG · Tipo 1
            </h4>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              70 questões · 70 de 70 comentadas (69 corrigíveis + Q59 anulada — ponto para todos) · prova completa comentada
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Cada questão comentada traz como chegar à resposta, por que a
              certa é certa, por que as outras caem e a pegadinha da banca.
              Prova completa: os sete lotes cobrem da Q1 à Q70.
            </p>

            {/* Grade uniforme (print 30/12): nada de flex-1 espremendo os
                sete lotes numa linha com texto vertical no celular. */}
            <div className="mt-4 grid min-w-0 grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
              {(Object.keys(LOTES) as LoteId[]).map((lote) => (
                <button
                  key={lote}
                  type="button"
                  onClick={() => setReading((v) => (v === lote ? null : lote))}
                  aria-expanded={reading === lote}
                  aria-label={`${reading === lote ? 'Fechar' : 'Ler'} lote ${LOTES[lote].rotulo} da prova comentada`}
                  className={`flex min-h-[52px] w-full min-w-0 items-center justify-center gap-2 rounded-2xl px-3 py-2.5 text-sm font-bold text-white shadow-lg transition-all ${
                    reading === lote
                      ? 'bg-cyan-600 shadow-cyan-500/25 ring-2 ring-cyan-300/70 hover:bg-cyan-500'
                      : 'bg-indigo-600 shadow-indigo-500/20 hover:bg-indigo-500'
                  }`}
                >
                  <FileText className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">
                    {reading === lote ? `Fechar ${LOTES[lote].rotulo}` : `Ler ${LOTES[lote].rotulo}`}
                  </span>
                </button>
              ))}
            </div>
          </article>

          {reading && <LoteReader lote={reading} onClose={() => setReading(null)} />}
        </>
      ) : (
        <div className="syn-empty min-w-0 p-6 text-center sm:p-8">
          <BookOpenCheck className="mx-auto mb-3 h-10 w-10 text-slate-400 dark:text-slate-600" />
          <h4 className="text-sm font-bold text-slate-800 dark:text-white">
            Ainda não há prova comentada nesta estação
          </h4>
          <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Quando a prova anterior desta carreira for comentada e
            conferida pelo gabarito oficial, ela aparece aqui — sem
            cartão de exemplo fingindo conteúdo.
          </p>
        </div>
      )}
    </div>
  );
};
