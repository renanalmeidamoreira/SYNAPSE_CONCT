import React from 'react';
import {
  ArrowRight,
  Plus,
  BookOpenCheck,
  FileText,
  Layers,
  Network,
  PlaySquare,
  PenLine,
  Search,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react';

export type StationCreationTab =
  | 'edital'
  | 'grade'
  | 'provas'
  | 'prova-comentada'
  | 'resumo-relampago'
  | 'redacao'
  | 'mapa'
  | 'flashcards'
  | 'caderno'
  | 'taf'
  | 'pomodoro'
  | 'comunidade';

/**
 * Sistema de criação da estação (28/12/2026).
 * Todo elemento criado a partir da estação segue a mesma lógica:
 * origem no edital/material real -> estado honesto -> progresso real
 * -> uma ação principal clara. Nada nasce de dado inventado.
 */
export const CreationOriginNote: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div className="syn-creation-note" role="note">
    <ShieldCheck className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden />
    <p>
      <strong>Origem conferida:</strong> crie a partir do edital, de material real da
      estação ou de cadastro manual confirmado. Se a fonte não confirmar, deixe em
      branco e marque para conferir — nada é inventado.
      {!compact && ' O elemento entra com estado, progresso e ação principal no mesmo padrão visual.'}
    </p>
  </div>
);

interface CreationElement {
  tab: StationCreationTab;
  title: string;
  origin: string;
  state: string;
  action: string;
  icon: React.ReactNode;
  ready: boolean;
}

export const StationCreationTrail: React.FC<{
  disciplines: number;
  materials: number;
  completedMaterials: number;
  questions: number;
  simulados: number;
  flashcards: number;
  dueFlashcards: number;
  hasTaf: boolean;
  isPreview: boolean;
  onSelect: (tab: StationCreationTab) => void;
}> = ({
  disciplines,
  materials,
  completedMaterials,
  questions,
  simulados,
  flashcards,
  dueFlashcards,
  hasTaf,
  isPreview,
  onSelect,
}) => {
  const elements: CreationElement[] = [
    {
      tab: 'edital',
      title: 'Edital',
      origin: isPreview ? 'Base no Edital 04/2024 anterior' : 'PDF oficial ou cadastro conferido',
      state: disciplines > 0 ? `${disciplines} disciplina(s) estruturada(s)` : 'Aguardando estrutura conferida',
      action: disciplines > 0 ? 'Conferir estrutura' : 'Importar ou cadastrar',
      icon: <FileText className="h-5 w-5" />,
      ready: disciplines > 0,
    },
    {
      tab: 'grade',
      title: 'Grade & Mídias',
      origin: 'Materiais reais vinculados à disciplina',
      state: materials > 0 ? `${completedMaterials} de ${materials} concluído(s)` : 'Nenhum material cadastrado',
      action: materials > 0 ? 'Continuar grade' : 'Cadastrar material',
      icon: <PlaySquare className="h-5 w-5" />,
      ready: materials > 0,
    },
    {
      tab: 'mapa',
      title: 'Mapa Mental',
      origin: 'Títulos, tópicos e questões já registrados',
      state: materials > 0 ? 'Base real disponível para gerar' : 'Precisa de material real primeiro',
      action: 'Abrir mapa',
      icon: <Network className="h-5 w-5" />,
      ready: materials > 0,
    },
    {
      tab: 'flashcards',
      title: 'Flashcards',
      origin: 'Erro, resumo ou cadastro manual conferido',
      state:
        flashcards > 0
          ? `${dueFlashcards} para revisar hoje de ${flashcards}`
          : 'Nenhum cartão criado ainda',
      action: flashcards > 0 ? 'Revisar cartões' : 'Criar primeiro cartão',
      icon: <Layers className="h-5 w-5" />,
      ready: flashcards > 0,
    },
    {
      tab: 'resumo-relampago',
      title: 'Resumo Relâmpago',
      origin: 'Conteúdo original por disciplina do edital',
      state: isPreview ? 'Lotes conferidos na prévia' : 'Produção por disciplina conferida',
      action: 'Ler e revisar',
      icon: <Zap className="h-5 w-5" />,
      ready: true,
    },
    {
      tab: 'redacao',
      title: 'Redação',
      origin: 'Temas de provas anteriores identificados',
      state: isPreview
        ? 'Prévia 2024 sem discursiva; treino PRF/PF'
        : 'Quesitos da banca e nota estimada',
      action: 'Escrever e corrigir',
      icon: <PenLine className="h-5 w-5" />,
      ready: true,
    },
    {
      tab: 'provas',
      title: 'Provas & Simulados',
      origin: 'Prova real, gabarito oficial ou cadastro manual',
      state:
        simulados > 0
          ? `${simulados} simulado(s) · ${questions} questão(ões)`
          : 'Nenhum simulado criado ainda',
      action: simulados > 0 ? 'Treinar agora' : 'Criar simulado',
      icon: <BookOpenCheck className="h-5 w-5" />,
      ready: simulados > 0,
    },
  ];

  return (
    <section aria-label="Centro de criação da estação" className="min-w-0">
      <div className="mb-3 flex min-w-0 flex-wrap items-end justify-between gap-2 px-4 sm:px-6 lg:px-8">
        <div className="min-w-0">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-cyan-300">
            Centro de criação
          </p>
          <h2 className="text-lg font-extrabold tracking-tight text-white">
            Do edital para cada elemento
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-400">
            Edital, mídia, mapa, flashcard, resumo e simulado nascem da mesma base
            conferida. Estado e progresso são reais; lacuna aparece como lacuna.
          </p>
        </div>
        <span className="syn-state-pill">
          {hasTaf ? 'TAF do edital registrado' : 'TAF aguardando fonte conferida'}
        </span>
      </div>

      <div className="syn-creation-rail" role="list">
        {elements.map((element, index) => (
          <button
            key={element.tab}
            type="button"
            role="listitem"
            onClick={() => onSelect(element.tab)}
            className="syn-creation-card syn-lift"
          >
            <span className="flex items-center justify-between gap-3">
              <span className="syn-creation-icon">{element.icon}</span>
              <span className={element.ready ? 'syn-node-dot syn-node' : 'syn-node-dot syn-node-empty'} aria-hidden />
            </span>
            <span className="mt-4 block text-left text-sm font-extrabold text-white">
              {index + 1}. {element.title}
            </span>
            <span className="mt-1 block text-left text-[11px] leading-relaxed text-slate-400">
              {element.origin}
            </span>
            <span className="mt-3 block text-left text-xs font-bold text-slate-200">
              {element.state}
            </span>
            <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-extrabold text-cyan-300">
              {element.action}
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
};

/** Contexto de estudo que viaja da matéria/material para a aba de criação. */
export interface StudySourceMaterial {
  id: string;
  title: string;
  type?: string;
  url?: string;
  excerpt?: string;
}

export interface StudyCreationContext {
  discipline: string;
  materialId?: string;
  materialTitle?: string;
  /** Trecho real do material em texto, quando existe. Nunca inventado. */
  materialExcerpt?: string;
  /** Um toque na matéria/material: criar e alocar na aba certa. */
  autoCreate?: boolean;
  stationTitle?: string;
  banca?: string;
  /** Base real da estação para criar sem inventar conteúdo. */
  sourceMaterials?: StudySourceMaterial[];
}

export const hasStudyBase = (context: StudyCreationContext) =>
  Boolean(
    context.materialExcerpt?.trim() ||
      context.materialTitle?.trim() ||
      context.sourceMaterials?.some((m) => m.title.trim())
  );

/**
 * Busca pública guiada, sem link de arquivo inventado: a consulta aponta
 * para domínios oficiais/públicos e o aluno confere a fonte antes de usar.
 * Não copia material pago ou de terceiro como se fosse do SYNAPSE.
 */
export const publicStudySearchUrl = (context: StudyCreationContext) => {
  const subject = [context.discipline, context.materialTitle].filter(Boolean).join(' ');
  const station = [context.stationTitle, context.banca].filter(Boolean).join(' ');
  const query = [
    subject,
    station,
    'filetype:pdf',
    '(site:planalto.gov.br OR site:gov.br OR site:edu.br OR site:org.br)',
  ]
    .filter(Boolean)
    .join(' ');
  return `https://www.bing.com/search?q=${encodeURIComponent(query)}`;
};

export const CreationFallback: React.FC<{
  context: StudyCreationContext;
  kind: StudyCreationKind;
  reason: string;
  onSearchPublic: () => void;
  onManual: () => void;
}> = ({ context, kind, reason, onSearchPublic, onManual }) => (
  <section
    aria-label="Alternativas para criar sem inventar conteúdo"
    className="min-w-0 rounded-3xl border border-amber-400/35 bg-amber-500/10 p-4 sm:p-5"
  >
    <p className="text-sm font-extrabold text-amber-100">
      Não deu para criar {kind === 'mapa' ? 'o mapa' : 'os flashcards'} automaticamente
    </p>
    <p className="mt-1 text-xs leading-relaxed text-amber-100/80">{reason}</p>
    <p className="mt-2 text-xs leading-relaxed text-slate-300">
      Você não fica parado: busque um arquivo público da mesma matéria e confira a
      fonte antes de usar, ou crie manualmente com o contexto de{' '}
      <strong className="text-white">{context.materialTitle || context.discipline}</strong>{' '}
      já preenchido. Material pago ou de terceiro não é copiado como nosso.
    </p>
    <div className="mt-3 grid min-w-0 gap-2 sm:grid-cols-2">
      <button
        type="button"
        onClick={onSearchPublic}
        className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-3 py-2.5 text-xs font-extrabold text-white"
      >
        <Search className="h-4 w-4 shrink-0" />
        <span className="truncate">Buscar arquivo público da matéria</span>
      </button>
      <button
        type="button"
        onClick={onManual}
        className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-2xl border border-cyan-400/40 bg-cyan-500/10 px-3 py-2.5 text-xs font-extrabold text-cyan-100"
      >
        <Plus className="h-4 w-4 shrink-0" />
        <span className="truncate">Criar manualmente guiado</span>
      </button>
    </div>
  </section>
);

export type StudyCreationKind = 'mapa' | 'flashcards';

/**
 * Ações de criação dentro da matéria/material em estudo (28/12/2026).
 * Um toque cria, aloca na aba certa e abre lá para ver e acompanhar.
 */
export const StudyCreationActions: React.FC<{
  context: StudyCreationContext;
  onCreate: (kind: StudyCreationKind, context: StudyCreationContext) => void;
  compact?: boolean;
}> = ({ context, onCreate, compact = false }) => {
  const scope = context.materialTitle ? 'deste material' : 'desta matéria';
  return (
    <div className="grid min-w-0 grid-cols-2 gap-2" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => onCreate('mapa', context)}
        className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-2xl border border-cyan-400/40 bg-cyan-500/10 px-2 py-2 text-[11px] font-extrabold text-cyan-200 transition-all hover:border-cyan-300 hover:bg-cyan-500/20"
        title={`Criar mapa mental ${scope}: ${context.materialTitle || context.discipline}`}
      >
        <Network className="h-4 w-4 shrink-0" />
        <span className="truncate">{compact ? 'Criar mapa' : `Criar mapa ${scope}`}</span>
      </button>
      <button
        type="button"
        onClick={() => onCreate('flashcards', context)}
        className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-2xl border border-indigo-400/40 bg-indigo-500/10 px-2 py-2 text-[11px] font-extrabold text-indigo-200 transition-all hover:border-indigo-300 hover:bg-indigo-500/20"
        title={`Criar flashcards ${scope}: ${context.materialTitle || context.discipline}`}
      >
        <Layers className="h-4 w-4 shrink-0" />
        <span className="truncate">{compact ? 'Criar flashcards' : `Criar flashcards ${scope}`}</span>
      </button>
    </div>
  );
};

/** Faixa de contexto na aba de destino: de onde veio, conferir antes de salvar. */
export const StudyContextBanner: React.FC<{
  context: StudyCreationContext;
  kind: StudyCreationKind;
  onClear?: () => void;
}> = ({ context, kind, onClear }) => (
  <div className="syn-creation-note" role="note">
    {kind === 'mapa' ? (
      <Network className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden />
    ) : (
      <Layers className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden />
    )}
    <p className="min-w-0 flex-1">
      <strong>{kind === 'mapa' ? 'Mapa' : 'Flashcards'} de {context.discipline}</strong>
      {context.materialTitle ? <> · material em estudo: <strong>{context.materialTitle}</strong></> : null}
      . Criado da base real da estação e alocado aqui para ver e acompanhar; confira antes de salvar quando houver prévia.
    </p>
    {onClear && (
      <button
        type="button"
        onClick={onClear}
        aria-label="Limpar contexto de matéria/material"
        className="shrink-0 rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>
    )}
  </div>
);
