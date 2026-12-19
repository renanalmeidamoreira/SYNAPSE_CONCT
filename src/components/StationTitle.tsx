import React from 'react';

/**
 * Título dinâmico da estação (pedido de Renan em 18/12/2026):
 * nome extenso vira título curto em azul em evidência + subtítulo
 * menor. É só exibição — o título salvo nos dados não muda.
 * Ex.: "[Prévia] PC MG Investigador — base no Edital 04/2024"
 *   -> "PC MG Investigador" / "Prévia · base no Edital 04/2024"
 */
export function splitStationTitle(raw: string): { main: string; subtitle?: string } {
  let title = (raw || '').trim();
  const parts: string[] = [];

  // Selo entre colchetes no início: [Prévia], [Demonstração]...
  const bracket = title.match(/^\[([^\]]+)\]\s*/);
  if (bracket) {
    parts.push(bracket[1].trim());
    title = title.slice(bracket[0].length).trim();
  }

  // Separador principal: travessão ou hífen cercado de espaços.
  const dash = title.split(/\s+[—–-]\s+/);
  let main = dash[0].trim();
  if (dash.length > 1) parts.push(dash.slice(1).join(' — ').trim());

  // Parêntese no fim do nome principal vira subtítulo.
  const paren = main.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (paren && paren[1].trim().length >= 3) {
    main = paren[1].trim();
    parts.push(paren[2].trim());
  }

  if (!main) main = title;
  const subtitle = parts.filter(Boolean).join(' · ') || undefined;
  return { main, subtitle };
}

const sizeClasses = {
  sm: 'text-sm',
  md: 'text-base',
  lg: 'text-xl md:text-2xl',
} as const;

export function StationTitle({
  title,
  size = 'md',
  className = '',
}: {
  title: string;
  size?: keyof typeof sizeClasses;
  className?: string;
}) {
  const { main, subtitle } = splitStationTitle(title);
  return (
    <span className={`block min-w-0 ${className}`} title={title}>
      <span
        className={`block min-w-0 max-w-full break-words font-extrabold leading-tight tracking-tight text-blue-600 dark:text-sky-400 ${sizeClasses[size]}`}
      >
        {main}
      </span>
      {subtitle && (
        <span className="mt-0.5 block max-w-full truncate text-[11px] font-medium leading-snug text-slate-500 dark:text-slate-400">
          {subtitle}
        </span>
      )}
    </span>
  );
}

/** Selo compacto retangular (sem forma redonda/pílula). */
export function StationBadge({
  children,
  tone = 'amber',
  className = '',
}: {
  children: React.ReactNode;
  tone?: 'amber' | 'cyan';
  className?: string;
}) {
  const tones = {
    amber:
      'text-amber-700 bg-amber-100 border-amber-300 dark:text-amber-300 dark:bg-amber-950/60 dark:border-amber-800',
    cyan: 'text-cyan-700 bg-cyan-50 border-cyan-200 dark:text-cyan-300 dark:bg-cyan-950/80 dark:border-cyan-800/80',
  } as const;
  return (
    <span
      className={`inline-flex max-w-full items-center whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

/**
 * Rótulo curto da banca para o selo (pedido de Renan em 18/12/2026):
 * texto longo como "FGV + ACADEPOL no edital anterior 04/2024 — banca
 * do novo edital a confirmar" virava retângulo vertical com várias
 * linhas. O selo mostra a forma curta; o texto completo fica no
 * tooltip (title) e nos dados, sem alteração.
 */
export function shortBancaLabel(raw?: string | null): string {
  const banca = (raw || '').replace(/\s+/g, ' ').trim();
  if (!banca) return '';
  if (/fgv/i.test(banca) && /acadepol/i.test(banca) && /anterior/i.test(banca)) {
    return 'FGV + ACADEPOL · banca anterior · a confirmar';
  }
  if (banca.length <= 48) return banca;
  const head = banca.split(/\s+[—–-]\s+/)[0].trim();
  if (head.length >= 3 && head.length <= 48) return head;
  return `${banca.slice(0, 47).trimEnd()}…`;
}

/**
 * Selo da banca: horizontal, compacto e em largura total, em uma
 * linha só (trunca com reticências se não couber, nunca empilha
 * várias linhas num retângulo vertical).
 */
export function BancaBadge({
  banca,
  fallback = 'Banca não informada',
  className = '',
}: {
  banca?: string | null;
  fallback?: string;
  className?: string;
}) {
  const full = (banca || '').trim();
  return (
    <span
      title={full || fallback}
      className={`flex w-full min-w-0 max-w-full items-center overflow-hidden rounded-md border border-cyan-200 bg-cyan-50 px-2 py-1 text-[10px] font-bold uppercase leading-tight text-cyan-700 dark:border-cyan-800/80 dark:bg-cyan-950/80 dark:text-cyan-300 ${className}`}
    >
      <span className="min-w-0 max-w-full truncate whitespace-nowrap">
        {shortBancaLabel(full) || fallback}
      </span>
    </span>
  );
}

/**
 * Contadores reais da estação em chips retangulares compactos.
 * Questões só aparecem quando há estrutura registrada (>0):
 * nunca mostrar número inventado nem zero que contradiga o simulado.
 */
export function StationCounters({
  materials,
  questions,
  className = '',
}: {
  materials: number;
  questions?: number;
  className?: string;
}) {
  const chip =
    'inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300';
  return (
    <span className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      <span className={chip}>
        {materials} {materials === 1 ? 'material' : 'materiais'}
      </span>
      {typeof questions === 'number' && questions > 0 && (
        <span className={chip}>
          {questions} {questions === 1 ? 'questão' : 'questões'}
        </span>
      )}
    </span>
  );
}

/** Total de questões da estrutura do edital registrada na estação. */
export function stationQuestionCount(
  questoes?: { questoes: number }[] | null
): number {
  return (questoes || []).reduce((sum, q) => sum + (q.questoes || 0), 0);
}
