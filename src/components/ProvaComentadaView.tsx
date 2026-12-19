import React from 'react';
import { BookOpenCheck, FileText, ShieldCheck } from 'lucide-react';
import { CourseData, MaterialItem } from '../types';

/**
 * Prova Comentada (decisão de Renan, 13/12/2026): campo próprio dentro
 * da estação, ao lado de Provas & Simulados, nunca misturado ao
 * material de estudos.
 *
 * Hoje só existe conteúdo real para a prévia PC MG: o piloto Q1–Q10 da
 * FGV 2024 (10 de 70 comentadas, 60 em produção — número real, sem
 * fingir completo). O PDF vai em base64 como chunk separado do
 * próprio app (carregado só ao abrir), aberto na janela interna pelo mesmo
 * caminho dos materiais (onOpenMedia), então Voltar restaura aba e
 * rolagem. Nas demais estações: estado vazio honesto.
 */

interface ProvaComentadaViewProps {
  course: CourseData;
  onOpenMedia: (item: MaterialItem) => void;
}

export const ProvaComentadaView: React.FC<ProvaComentadaViewProps> = ({
  course,
  onOpenMedia,
}) => {
  const isPcMgPreview =
    course.demoType === 'pcmg-teste' ||
    course.id.startsWith('estacao-pcmg-teste-');

  const openPiloto = async () => {
    // Chunk separado: o piloto só baixa quando o aluno abre.
    const mod = await import(
      '../assets/prova-comentada/fgv-2024-investigador-pc-mg-tipo1-q1-q10.pdf.b64.txt?raw'
    );
    const b64 = (mod.default as string).replace(/\s/g, '');
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(
      new Blob([bytes], { type: 'application/pdf' })
    );
    onOpenMedia({
      id: 'prova-comentada-fgv2024-q1-q10',
      title: 'Prova Comentada · FGV 2024 · Q1–Q10',
      type: 'pdf',
      url,
      category: 'Prova Comentada',
    });
  };

  return (
    <div className="min-w-0 space-y-4 animate-in fade-in duration-300">
      <div className="min-w-0 rounded-3xl border border-slate-200 bg-slate-100 p-4 shadow-xl dark:border-slate-800 dark:bg-slate-900 sm:p-6">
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
        <article className="min-w-0 rounded-3xl border border-slate-200 bg-slate-100 p-4 shadow-xl dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="inline-flex max-w-full items-center gap-1 rounded-md border border-emerald-300 bg-emerald-100 px-2 py-1 text-[10px] font-bold uppercase leading-tight text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 break-words">
                Gabarito oficial definitivo conferido
              </span>
            </span>
            <span className="inline-flex max-w-full items-center rounded-md border border-amber-300 bg-amber-100 px-2 py-1 text-[10px] font-bold uppercase leading-tight text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
              Piloto Q1–Q10
            </span>
          </div>

          <h4 className="mt-3 min-w-0 break-words text-base font-bold leading-snug text-slate-800 dark:text-white">
            FGV 2024 · Investigador PC MG · Tipo 1
          </h4>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            70 questões · 10 comentadas (Q1–Q10) · 60 em produção
          </p>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Cada questão comentada traz como chegar à resposta, por que a
            certa é certa, por que as outras caem e a pegadinha da banca.
            As demais questões entram em lotes, sem fingir a prova
            completa antes de estar.
          </p>

          <button
            type="button"
            onClick={openPiloto}
            className="mt-4 flex min-h-[44px] w-full min-w-0 items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-indigo-500/20 transition-all hover:bg-indigo-500 sm:w-auto"
          >
            <FileText className="h-4 w-4 shrink-0" />
            <span className="min-w-0 break-words">
              Abrir piloto comentado Q1–Q10
            </span>
          </button>
        </article>
      ) : (
        <div className="min-w-0 rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center dark:border-slate-700 dark:bg-slate-950 sm:p-8">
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
