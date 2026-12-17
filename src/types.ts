export type MaterialType = 'text' | 'link' | 'focus' | 'pdf' | 'notebooklm';

/** Origem do material. Drive = arquivo do Drive compartilhado do Renan;
 *  focus = link direto do Focus (login do próprio aluno, sem proxy). */
export type MaterialProvider = 'drive' | 'focus' | 'youtube' | 'link' | 'text';

/** Ciclo de publicação da estação (Fase 1): rascunho do autor ->
 *  pendente de aprovação do super admin -> publicada no catálogo. */
export type StationStatus = 'draft' | 'pending' | 'published';

export interface MaterialItem {
  id: string;
  title: string;
  type: MaterialType;
  url?: string;
  entryId?: string;
  partnerId?: string;
  data?: string; // Text body content or Base64/PDF key
  /** Progresso PRIVADO do aluno. Nunca vai no documento público da estação. */
  completed?: boolean;
  provider?: MaterialProvider;
  category?: string;
  createdAt?: number;
}

export interface QuestionStructure {
  id: string;
  materia: string;
  questoes: number;
  /** Pontos por questão. Só é peso do edital se pesoDeclarado=true;
   *  sem declaração, vale 1 como base e o peso da disciplina na prova
   *  é o percentual de questões (nunca peso inventado). */
  peso: number;
  pesoDeclarado?: boolean;
}

export interface CourseEtapa {
  nome: string;
  caracter: string; // 'Eliminatória e Classificatória' | etc
  detalhes?: string;
}

export interface DisciplineItem {
  id: string;
  name: string;
  color?: string; // 'emerald' | 'indigo' | 'cyan' | 'amber' | 'rose' | 'purple' | 'blue' | 'slate'
}

export interface CourseData {
  id: string;
  title: string;
  banca?: string;
  vagas?: string;
  remuneracao?: string;
  requisitos?: string;
  resumoIA?: string;
  carreira?: string[];
  etapas?: CourseEtapa[];
  questoes?: QuestionStructure[];
  /** TAF extraído/cadastrado do edital da estação. Ausente = não
   *  extraído; nenhum teste/índice é inventado. */
  taf?: TafConfig;
  materials?: MaterialItem[];
  disciplines?: DisciplineItem[];
  progress?: number;
  updatedAt?: number;
  /** Publicação (Fase 1). Ausente = estação local legada, só do dono. */
  status?: StationStatus;
  authorId?: string;
  authorEmail?: string;
  createdAt?: number;
  publishedAt?: number;
  approvedBy?: string;
  /** 'catalog' = cópia local de estação publicada; conteúdo é do autor,
   *  o aluno só altera o próprio progresso. */
  source?: 'local' | 'catalog';
  /** Estação-modelo de demonstração (dados de exemplo, não é edital real). */
  isDemo?: boolean;
  demoType?: 'policiais' | 'adm' | 'tribunais' | 'pcmg-teste';
  /** Versão do conteúdo semeado de estação de demonstração/teste.
   *  Ausente = versão inicial; a migração só roda quando a versão salva
   *  é menor que a atual, para não ressuscitar material excluído. */
  seedVersion?: number;
}

export interface ExamQuestion {
  id: string;
  enunciado: string;
  opcoes: string[];
  /** Índice 0..n-1, ou null quando não há gabarito (questão anulada/sem resposta). Nunca inventar. */
  respostaCorreta: number | null;
  anulada?: boolean;
  explicacao: string;
  materia?: string;
  /** Imagem que faz parte do enunciado (ex.: cartaz/ilustração da prova). */
  imagem?: {
    src: string;
    alt: string;
    legenda?: string;
  };
}

export interface SimuladoItem {
  id: string;
  title: string;
  dataCriacao: string;
  questoes: ExamQuestion[];
  status: 'pending' | 'completed';
  lastScore?: number; // Score 0-100
  totalQuestions?: number;
  correctAnswers?: number;
  dataRealizacao?: string;
  /** Acerto real por disciplina na última realização (alimenta o recálculo do plano). */
  disciplineResults?: Record<string, { correct: number; total: number }>;
  /** Origem honesta do simulado, exibida ao estudante. */
  source?: 'manual' | 'ia' | 'banco-local-exemplo' | 'demonstracao';
}

export interface Flashcard {
  id: string;
  frente: string;
  verso: string;
  materia?: string;
  createdAt?: number;
  /** Estado FSRS (ts-fsrs) da repetição espaçada. Ausente = cartão novo,
   *  vencido para a primeira revisão; nunca inventar histórico. */
  fsrs?: {
    due: string;
    stability: number;
    difficulty: number;
    scheduledDays: number;
    learningSteps: number;
    reps: number;
    lapses: number;
    state: number;
    lastReview?: string;
  };
}

export interface NotesMeta {
  text: string;
  updatedAt: number;
}

export type TafGender = 'M' | 'F';

export interface TafTestConfig {
  id: string;
  nome: string;
  /** Índices do edital; ausente = não extraído/informado (não inventar). */
  minM?: number;
  minF?: number;
  unidade?: string; // 'rep' | 'm' | 's' | texto do edital
  /** Legado de estações antigas. */
  unit?: string;
  higherIsBetter: boolean;
  detalhes?: string;
}

export interface TafConfig {
  hasTaf: boolean;
  tests: TafTestConfig[];
}

export interface TafResult {
  gender: TafGender;
  flexaoCount: number;
  flexaoStatus: 'APTO' | 'INAPTO';
  abdominalCount: number;
  abdominalStatus: 'APTO' | 'INAPTO';
  corridaMeters: number;
  corridaStatus: 'APTO' | 'INAPTO';
  tiroSeconds: number;
  tiroStatus: 'APTO' | 'INAPTO';
  isOverallApto: boolean;
}

export interface DailyTimeLog {
  date: string;
  totalSeconds: number; // e.g. 10800 for 3h
  targetSeconds: number; // e.g. 10800
}
