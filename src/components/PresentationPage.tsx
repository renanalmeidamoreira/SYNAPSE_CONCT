import React from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  Brain,
  CalendarCheck2,
  Layers,
  Lock,
  Map as MapIcon,
  NotebookPen,
} from 'lucide-react';
import { btnPrimary, btnSecondary } from './ui';

interface Props {
  previewMaterials: number;
  onEnterGuest: () => void;
  onOpenPreview: () => void;
  onLogin: () => Promise<boolean>;
  onOpenPlans: () => void;
}

/**
 * Página de apresentação (20/12/2026): visitante entende o SYNAPSE em
 * segundos e entra sem bloqueio. Aluno logado não passa por aqui.
 * Sem promessa falsa, sem número inventado, sem contagem regressiva.
 */
export function PresentationPage({ previewMaterials, onEnterGuest, onOpenPreview, onLogin, onOpenPlans }: Props) {
  const [loginError, setLoginError] = React.useState('');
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
    <div className="min-h-dvh w-full min-w-0 max-w-full overflow-x-hidden bg-slate-50 text-slate-800 dark:bg-slate-950 dark:text-slate-100">
      <main className="mx-auto w-full min-w-0 max-w-5xl px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
        <p className="text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
          SYNAPSE · Estudos para concursos
        </p>
        <h1 className="mt-3 max-w-full break-words text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
          Estude pela estação do seu edital, sem se perder no material.
        </h1>
        <p className="mt-4 max-w-2xl break-words text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
          Uma plataforma leve para organizar disciplinas, aulas, simulados, flashcards e o
          plano de estudos num lugar só — feita para quem estuda com pouco tempo e precisa
          saber exatamente qual é o próximo passo. Estamos em produção inicial, com acesso
          autorizado para apresentação e uso dos fundadores; nenhum plano promete aprovação.
        </p>

        <div className="mt-7 flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap">
          <button
            onClick={onEnterGuest}
            className={`${btnPrimary} w-full min-w-0 max-w-full whitespace-normal text-center sm:w-auto`}
          >
            Conhecer sem cadastro <ArrowRight className="h-4 w-4 shrink-0" />
          </button>
          <button
            onClick={async () => { if (!(await onLogin())) setLoginError('Não foi possível conectar o Google agora. Você pode conhecer sem cadastro.'); }}
            className={`${btnSecondary} w-full min-w-0 max-w-full whitespace-normal text-center sm:w-auto`}
          >
            Entrar com Google
          </button>
        </div>
{loginError && (
          <p className="mt-3 break-words text-xs font-semibold text-amber-700 dark:text-amber-300">{loginError}</p>
        )}
        <p className="mt-3 flex min-w-0 items-start gap-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 break-words">
            Sem cadastro você conhece a plataforma e a estação prévia. Cadastrado, seu
            progresso fica salvo e privado.
          </span>
        </p>

        <section className="mt-10 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          {features.map(({ icon: Icon, title, text }) => (
            <article
              key={title}
              className="min-w-0 max-w-full overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <Icon className="h-5 w-5 text-indigo-500" />
              <h2 className="mt-2 break-words text-sm font-bold">{title}</h2>
              <p className="mt-1 break-words text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {text}
              </p>
            </article>
          ))}
        </section>

        <section className="mt-6 min-w-0 max-w-full overflow-hidden rounded-3xl border border-amber-300/70 bg-white p-5 dark:border-amber-800/70 dark:bg-slate-900">
          <p className="text-[11px] font-bold uppercase tracking-widest text-amber-700 dark:text-amber-300">
            Conheça agora, sem cadastro
          </p>
          <h2 className="mt-2 break-words text-xl font-extrabold text-blue-600 dark:text-sky-400">
            PC MG Investigador
          </h2>
          <p className="mt-1 break-words text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Estação prévia com base no Edital 04/2024, para começar antes do novo edital
            {previewMaterials > 0 ? ` — ${previewMaterials} materiais organizados por disciplina` : ''},
            simulado da prova anterior e prova comentada em produção.
          </p>
          <button
            onClick={onOpenPreview}
            className={`${btnPrimary} mt-4 w-full min-w-0 max-w-full whitespace-normal text-center sm:w-auto`}
          >
            <NotebookPen className="h-4 w-4 shrink-0" /> Abrir estação prévia PC MG
          </button>
        </section>

        <section className="mt-10 min-w-0 max-w-full overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="break-words text-xl font-extrabold">Quer usar uma estação ou montar seu plano?</h2>
          <p className="mt-1 break-words text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            A prévia PC MG fica aberta como demonstração de conteúdo, identificada como base no
            Edital 04/2024 anterior. Para estudar nas demais estações, criar ou solicitar uma
            estação e salvar seu progresso, veja os planos num lugar só.
          </p>
          <div className="mt-4 flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap">
            <button onClick={onOpenPlans} className={`${btnPrimary} w-full min-w-0 max-w-full whitespace-normal text-center sm:w-auto`}>
              Ver planos
            </button>
            <button onClick={onEnterGuest} className={`${btnSecondary} w-full min-w-0 max-w-full whitespace-normal text-center sm:w-auto`}>
              <MapIcon className="h-4 w-4 shrink-0" /> Ver o Painel Geral sem cadastro
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
