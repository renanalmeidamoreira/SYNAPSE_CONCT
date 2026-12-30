import React from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  Brain,
  CalendarCheck2,
  ChevronDown,
  Layers,
  Lock,
  Map as MapIcon,
  NotebookPen,
  Sparkles,
} from 'lucide-react';
import { btnPrimary, btnSecondary } from './ui';
import { SynapseShield } from './SynapseShield';

interface Props {
  previewMaterials: number;
  onEnterGuest: () => void;
  onOpenPreview: () => void;
  onOpenPlans: () => void;
}

/** Rede de sinapses de fundo, ponta a ponta da viewport. */
const SynapseField: React.FC = () => (
  <svg
    aria-hidden
    className="pointer-events-none absolute inset-0 h-full w-full opacity-70"
    viewBox="0 0 400 800"
    preserveAspectRatio="xMidYMid slice"
    fill="none"
  >
    <defs>
      <radialGradient id="sy-field-node" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#e0f2fe" />
        <stop offset="0.4" stopColor="#38bdf8" />
        <stop offset="1" stopColor="#2563eb" stopOpacity="0" />
      </radialGradient>
    </defs>
    <g stroke="#38bdf8" strokeWidth="0.7" opacity="0.28">
      <path d="M-20 120 L90 70 L200 140 L320 60 L430 130" />
      <path d="M-20 300 L110 240 L210 330 L330 250 L430 320" />
      <path d="M-20 520 L90 450 L200 540 L320 460 L430 530" />
      <path d="M-20 720 L120 640 L230 730 L340 650 L430 710" />
      <path d="M90 70 L110 240 L90 450 L120 640" />
      <path d="M200 140 L210 330 L200 540 L230 730" />
      <path d="M320 60 L330 250 L320 460 L340 650" />
    </g>
    {[
      [90, 70, 14], [200, 140, 18], [320, 60, 12], [110, 240, 12],
      [210, 330, 16], [330, 250, 13], [90, 450, 13], [200, 540, 17],
      [320, 460, 12], [120, 640, 12], [230, 730, 15], [340, 650, 11],
    ].map(([cx, cy, r], i) => (
      <g key={i}>
        <circle cx={cx} cy={cy} r={r} fill="url(#sy-field-node)" className="syn-node" style={{ animationDelay: `${i * 0.3}s` }} />
        <circle cx={cx} cy={cy} r={1.8} fill="#f0f9ff" opacity="0.9" />
      </g>
    ))}
  </svg>
);

/**
 * Página de apresentação em tela cheia vertical (sugestão de Renan,
 * 28/12/2026): sem caixa/formulário central limitando a largura.
 * Fundo slate com sinapses ocupando a viewport, conteúdo de ponta a
 * ponta no celular e faixas largas no desktop, sem rolagem horizontal.
 * Sem valores, sem Google, sem promessa falsa.
 */
export function PresentationPage({ previewMaterials, onEnterGuest, onOpenPreview, onOpenPlans }: Props) {
  const features = [
    {
      icon: Layers,
      title: 'Estação por edital',
      text: 'Disciplinas, materiais e progresso organizados pelo concurso que você vai prestar.',
    },
    {
      icon: BookOpenCheck,
      title: 'Simulado e prova comentada',
      text: 'Faça a prova anterior e, ao enviar, veja o resultado comentado questão a questão.',
    },
    {
      icon: Brain,
      title: 'Flashcards e mapa mental',
      text: 'Revisão com repetição espaçada e a estação inteira num mapa por disciplina.',
    },
    {
      icon: CalendarCheck2,
      title: 'Plano pela sua rotina',
      text: 'Sessões nos seus horários, com prioridade para a dificuldade medida nos simulados.',
    },
  ];

  return (
    <div className="relative w-full min-w-0 max-w-full overflow-x-clip bg-slate-950 text-slate-100">
      {/* Hero em tela cheia vertical */}
      <header className="relative flex min-h-dvh w-full min-w-0 flex-col overflow-x-clip">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_70%_at_50%_0%,rgba(79,70,229,0.38),transparent_60%),radial-gradient(90%_55%_at_85%_85%,rgba(34,211,238,0.16),transparent_65%),linear-gradient(180deg,#020617_0%,#0b1120_55%,#020617_100%)]" />
        <SynapseField />
        <div className="relative flex w-full min-w-0 flex-1 flex-col items-center justify-center px-5 pb-10 pt-12 text-center sm:px-10">
          <SynapseShield className="h-36 w-36 drop-shadow-[0_0_42px_rgba(56,189,248,0.65)] sm:h-44 sm:w-44" />
          <p className="mt-5 max-w-full break-words text-5xl font-extrabold tracking-wide sm:text-6xl">SYNAPSE</p>
          <p className="mt-1 text-2xl font-semibold text-cyan-300 sm:text-3xl">Studeis</p>
          <p className="mt-3 max-w-xl break-words text-sm leading-relaxed text-slate-300 sm:text-base">
            Estude para concursos de polícia em estações organizadas pelo edital
          </p>
          <h1 className="mt-8 max-w-3xl break-words text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            Estude pela estação do seu edital, sem se perder no material.
          </h1>
          <p className="mt-4 max-w-2xl break-words text-sm leading-relaxed text-slate-300 sm:text-base">
            Uma plataforma leve para organizar disciplinas, aulas, simulados, flashcards e o
            plano de estudos num lugar só — feita para quem estuda com pouco tempo e precisa
            saber exatamente qual é o próximo passo. Estamos em produção inicial, com acesso
            autorizado para apresentação e uso dos fundadores; nenhum plano promete aprovação.
          </p>
          <div className="mt-8 flex w-full min-w-0 max-w-xl flex-col gap-3 sm:w-auto sm:max-w-none sm:flex-row sm:flex-wrap sm:justify-center">
            <button
              onClick={onEnterGuest}
              className={`${btnPrimary} w-full min-w-0 max-w-full whitespace-normal px-6 py-3.5 text-base text-center sm:w-auto`}
            >
              Conhecer sem cadastro <ArrowRight className="h-5 w-5 shrink-0" />
            </button>
            <button
              onClick={onOpenPreview}
              className={`${btnSecondary} w-full min-w-0 max-w-full whitespace-normal px-6 py-3.5 text-base text-center sm:w-auto`}
            >
              <NotebookPen className="h-5 w-5 shrink-0" /> Prévia PC MG
            </button>
            <button
              onClick={onOpenPlans}
              className={`${btnSecondary} w-full min-w-0 max-w-full whitespace-normal px-6 py-3.5 text-base text-center sm:w-auto`}
            >
              <Sparkles className="h-5 w-5 shrink-0" /> Ver planos
            </button>
          </div>
          <p className="mt-5 flex min-w-0 max-w-xl items-start justify-center gap-1.5 text-xs leading-relaxed text-slate-400">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="min-w-0 break-words">
              Sem cadastro você conhece a plataforma e a estação prévia. O cadastro e a
              liberação acontecem ao escolher um plano ou uma estação.
            </span>
          </p>
        </div>
        <div aria-hidden className="relative flex justify-center pb-6 text-cyan-300/70">
          <ChevronDown className="h-6 w-6 animate-bounce motion-reduce:animate-none" />
        </div>
      </header>

      <main className="relative w-full min-w-0 max-w-full">
        {/* Recursos em faixas de ponta a ponta */}
        <section aria-label="Recursos do SYNAPSE" className="w-full min-w-0 border-y border-indigo-500/20 bg-slate-900/50">
          <div className="mx-auto grid w-full min-w-0 max-w-6xl grid-cols-1 sm:grid-cols-2">
            {features.map(({ icon: Icon, title, text }, i) => (
              <article
                key={title}
                className={`min-w-0 max-w-full px-5 py-6 sm:px-8 ${i > 0 ? 'border-t border-indigo-500/15' : ''} ${i === 1 ? 'sm:border-t-0' : ''} ${i % 2 === 1 ? 'sm:border-l sm:border-indigo-500/15' : ''}`}
              >
                <Icon className="h-6 w-6 text-cyan-300" />
                <h2 className="mt-3 break-words text-base font-bold sm:text-lg">{title}</h2>
                <p className="mt-1 max-w-md break-words text-sm leading-relaxed text-slate-400">
                  {text}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Prévia PC MG em faixa larga */}
        <section className="relative w-full min-w-0 overflow-x-clip border-b border-amber-400/25 bg-[radial-gradient(90%_120%_at_15%_0%,rgba(245,158,11,0.14),transparent_60%),linear-gradient(180deg,rgba(15,23,42,0.4),rgba(2,6,23,0.9))]">
          <div className="mx-auto w-full min-w-0 max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
            <p className="text-[11px] font-bold uppercase tracking-widest text-amber-300">
              Conheça agora, sem cadastro
            </p>
            <h2 className="mt-2 break-words text-3xl font-extrabold text-sky-400 sm:text-4xl">
              PC MG Investigador
            </h2>
            <p className="mt-2 max-w-2xl break-words text-sm leading-relaxed text-slate-300 sm:text-base">
              Estação prévia com base no Edital 04/2024, para começar antes do novo edital
              {previewMaterials > 0 ? ` — ${previewMaterials} materiais organizados por disciplina` : ''},
              simulado da prova anterior e prova comentada completa (70 de 70).
            </p>
            <button
              onClick={onOpenPreview}
              className={`${btnPrimary} mt-6 w-full min-w-0 max-w-full whitespace-normal px-6 py-3.5 text-base text-center sm:w-auto`}
            >
              <NotebookPen className="h-5 w-5 shrink-0" /> Abrir estação prévia PC MG
            </button>
          </div>
        </section>

        {/* Planos em faixa larga, valores só na tela Planos */}
        <section className="relative w-full min-w-0 overflow-x-clip bg-[radial-gradient(90%_120%_at_85%_0%,rgba(79,70,229,0.28),transparent_60%),linear-gradient(180deg,#020617,#0b1120)]">
          <div className="mx-auto w-full min-w-0 max-w-6xl px-5 py-10 pb-16 sm:px-8 sm:py-14">
            <h2 className="max-w-2xl break-words text-2xl font-extrabold leading-tight sm:text-3xl">
              Quer usar uma estação ou montar seu plano?
            </h2>
            <p className="mt-2 max-w-2xl break-words text-sm leading-relaxed text-slate-300 sm:text-base">
              A prévia PC MG fica aberta como demonstração de conteúdo, identificada como base no
              Edital 04/2024 anterior. Para estudar nas demais estações, criar ou solicitar uma
              estação e salvar seu progresso, veja os planos num lugar só.
            </p>
            <div className="mt-6 flex w-full min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap">
              <button onClick={onOpenPlans} className={`${btnPrimary} w-full min-w-0 max-w-full whitespace-normal px-6 py-3.5 text-base text-center sm:w-auto`}>
                <Sparkles className="h-5 w-5 shrink-0" /> Ver planos
              </button>
              <button onClick={onEnterGuest} className={`${btnSecondary} w-full min-w-0 max-w-full whitespace-normal px-6 py-3.5 text-base text-center sm:w-auto`}>
                <MapIcon className="h-5 w-5 shrink-0" /> Ver o Painel Geral sem cadastro
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
