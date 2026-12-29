import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Layers, TriangleAlert, XCircle } from 'lucide-react';
import type { Flashcard } from '../types';
import { newFlashcardFsrs } from '../utils/flashcardFsrs';

/**
 * Mapa por Tema — piloto Lei Orgânica da PCMG (aprovado para teste na
 * prévia visual-cartaz em 28/12/2026). Conteúdo 100% original do SYNAPSE,
 * derivado do Resumo Relâmpago de Lei Orgânica, da lei seca oficial
 * (LC 129/2013 e Lei 5.406/1969), dos tópicos do Edital 04/2024 e das
 * questões reais comentadas Q25–Q30. Nada copiado de material de terceiro.
 * Progresso neste aparelho; erro no certo/errado vira flashcard FSRS.
 */

interface TemaCard {
  id: string;
  titulo: string;
  conceito: string;
  comoCai: string;
  pegadinha: string;
  passoMental: string;
  afirmacao: string;
  certo: boolean;
  correcao: string;
  questaoReal?: string;
}

const TEMAS_LEI_ORGANICA: TemaCard[] = [
  {
    id: 'natureza-competencia',
    titulo: 'Natureza e competência da PCMG',
    conceito: 'Polícia judiciária estadual e apuração de infrações penais, com autonomia funcional nos limites da lei.',
    comoCai: 'A banca testa os limites da competência no enunciado.',
    pegadinha: 'Alternativa que apaga as ressalvas — competência da União ressalvada e infrações militares fora da apuração da polícia civil.',
    passoMental: '1) É infração penal comum? 2) É competência da União? 3) É infração militar? Só passa quem ficar no âmbito estadual comum.',
    afirmacao: 'A PCMG apura infrações penais militares.',
    certo: false,
    correcao: 'Errado. Infrações militares ficam fora da apuração da polícia civil.',
  },
  {
    id: 'estrutura-chefia',
    titulo: 'Estrutura e chefia',
    conceito: 'Chefe da Polícia Civil dirige; Corregedoria-Geral controla por dentro; Conselho Superior delibera; ACADEPOL forma.',
    comoCai: 'Troca de atribuição entre órgãos na alternativa.',
    pegadinha: 'Atribuir formação à Corregedoria ou controle interno à ACADEPOL. E estrutura muda por lei nova: conferir texto atualizado.',
    passoMental: 'Dirigir = Chefe; corrigir = Corregedoria; formar = ACADEPOL; deliberar = Conselho.',
    afirmacao: 'A Corregedoria-Geral é o órgão de controle interno.',
    certo: true,
    correcao: 'Certo. Controle interno e apuração de transgressões são da Corregedoria-Geral.',
  },
  {
    id: 'carreiras-ingresso',
    titulo: 'Carreiras e ingresso',
    conceito: 'Cinco carreiras — Delegado, Médico Legista, Perito Criminal, Escrivão e Investigador; ingresso só por concurso, formação na ACADEPOL e estágio probatório.',
    comoCai: 'Número de carreiras, forma de ingresso e papel do Investigador nas diligências e no apoio à autoridade policial.',
    pegadinha: 'Atalho de ingresso sem concurso ou carreira inventada na lista.',
    passoMental: 'Contar as cinco nos dedos e fechar com “concurso + ACADEPOL”.',
    afirmacao: 'São cinco as carreiras policiais civis da LC 129/2013.',
    certo: true,
    correcao: 'Certo. Delegado, Médico Legista, Perito Criminal, Escrivão e Investigador.',
  },
  {
    id: 'regime-disciplinar',
    titulo: 'Regime disciplinar e penas (Lei 5.406/1969)',
    conceito: 'Repreensão, suspensão, demissão e cassação de aposentadoria, conforme a gravidade, sempre com contraditório e ampla defesa.',
    comoCai: 'Hipóteses de demissão, como na Q26 real da FGV 2024 — ausência prolongada sem causa, atividade remunerada em licença de saúde e procedimento irregular grave.',
    pegadinha: 'Tratar toda falta grave como demissão automática, sem conferir a hipótese legal; ou pena sem defesa, que é nula.',
    passoMental: '1) Qual a transgressão? 2) A lei prevê demissão para ela? 3) Houve contraditório e ampla defesa?',
    afirmacao: 'Exercer atividade remunerada durante licença para tratamento de saúde pode gerar demissão.',
    certo: true,
    correcao: 'Certo. Hipótese de demissão cobrada na Q26 da FGV 2024.',
    questaoReal: 'Q26 · FGV 2024',
  },
  {
    id: 'justificante-processo-revisao',
    titulo: 'Causa justificante, processo e revisão',
    conceito: 'Causa justificante afasta a punição após contraditório e ampla defesa; sindicância e processo administrativo apuram; revisão cabe contra decisão contrária ao texto expresso da lei ou com fato novo.',
    comoCai: 'Q27 pede reconhecer a justificante, não a pena; Q30 cobra fundamento e legitimidade da revisão.',
    pegadinha: 'Misturar justificante com pena, ou trocar quem pode pedir a revisão e o fundamento dela.',
    passoMental: 'Justificante = escudo; processo = apuração com defesa; revisão = decisão contra a lei ou fato novo.',
    afirmacao: 'Pena disciplinar pode ser aplicada sem contraditório e ampla defesa.',
    certo: false,
    correcao: 'Errado. Contraditório e ampla defesa são obrigatórios.',
    questaoReal: 'Q27 e Q30 · FGV 2024',
  },
];

const progressKey = (courseId: string) => `synapse_mapa_por_tema_${courseId}_lei-organica`;

function loadProgress(courseId: string): Record<string, boolean> {
  try {
    const parsed = JSON.parse(localStorage.getItem(progressKey(courseId)) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export const MapaPorTema: React.FC<{
  courseId: string;
  flashcards: Flashcard[];
  onUpdateFlashcards: (updated: Flashcard[]) => void;
  isGuest?: boolean;
  onOpenProvaComentada?: () => void;
}> = ({ courseId, flashcards, onUpdateFlashcards, isGuest = false, onOpenProvaComentada }) => {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, boolean>>(() => loadProgress(courseId));
  const [savedCards, setSavedCards] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setAnswers(loadProgress(courseId));
    setIndex(0);
  }, [courseId]);

  const tema = TEMAS_LEI_ORGANICA[index];
  const answered = tema.id in answers;
  const acertou = answered && answers[tema.id] === tema.certo;
  const concluidos = TEMAS_LEI_ORGANICA.filter((t) => t.id in answers).length;

  const answer = (saidCerto: boolean) => {
    if (answered) return;
    const next = { ...answers, [tema.id]: saidCerto };
    setAnswers(next);
    try {
      localStorage.setItem(progressKey(courseId), JSON.stringify(next));
    } catch {
      /* progresso continua na tela nesta sessão */
    }
    const errou = saidCerto !== tema.certo;
    if (errou && !isGuest) {
      const frente = `Certo ou errado? ${tema.afirmacao}`;
      if (!flashcards.some((c) => c.frente === frente)) {
        onUpdateFlashcards([
          ...flashcards,
          {
            id: `mapa-por-tema-lei-organica-${tema.id}-${Date.now()}`,
            frente,
            verso: `${tema.correcao} Tema: ${tema.titulo}. Passo mental: ${tema.passoMental}`,
            materia: 'Lei Orgânica da PCMG',
            createdAt: Date.now(),
            fsrs: newFlashcardFsrs(),
          },
        ]);
        setSavedCards((prev) => ({ ...prev, [tema.id]: true }));
      }
    }
  };

  const blocks: { label: string; text: string; accent: string }[] = [
    { label: 'Conceito-chave', text: tema.conceito, accent: 'border-cyan-400/50' },
    { label: 'Como cai', text: tema.comoCai, accent: 'border-indigo-400/50' },
    { label: 'Pegadinha', text: tema.pegadinha, accent: 'border-amber-400/60' },
    { label: 'Passo mental', text: tema.passoMental, accent: 'border-emerald-400/50' },
  ];

  return (
    <section aria-label="Mapa por tema · Lei Orgânica da PCMG" className="syn-card min-w-0 p-4 sm:p-6">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-white">
            <Layers className="h-4 w-4 shrink-0 text-cyan-400" />
            Mapa por tema · Lei Orgânica da PCMG
          </h3>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Piloto original SYNAPSE: um tema por vez, da lei seca oficial e das
            questões reais comentadas. Errou o certo/errado, vira flashcard FSRS.
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-indigo-600/20 px-2.5 py-1 font-mono text-[11px] font-bold text-indigo-200">
          {index + 1} de {TEMAS_LEI_ORGANICA.length} · {concluidos} respondidos
        </span>
      </div>

      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-700/50" aria-hidden>
        <div
          className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all"
          style={{ width: `${((index + 1) / TEMAS_LEI_ORGANICA.length) * 100}%` }}
        />
      </div>

      <article className="mt-4 min-w-0 rounded-3xl border border-indigo-400/30 bg-slate-950/40 p-4">
        <h4 className="min-w-0 break-words text-base font-bold leading-snug text-white">
          {tema.titulo}
        </h4>
        {tema.questaoReal && (
          <p className="mt-1 text-[11px] font-bold uppercase tracking-wide text-cyan-300">
            Pegadinha de questão real comentada · {tema.questaoReal}
          </p>
        )}

        <div className="mt-3 grid min-w-0 gap-2.5 sm:grid-cols-2">
          {blocks.map((b) => (
            <div key={b.label} className={`min-w-0 rounded-2xl border-l-4 ${b.accent} bg-white/5 p-3`}>
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                {b.label === 'Pegadinha' && <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-amber-400" />}
                {b.label}
              </p>
              <p className="mt-1 break-words text-xs leading-relaxed text-slate-100">{b.text}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 min-w-0 rounded-2xl border border-slate-700 bg-slate-900/70 p-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
            Certo ou errado?
          </p>
          <p className="mt-1 break-words text-sm leading-relaxed text-white">{tema.afirmacao}</p>
          {!answered ? (
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => answer(true)}
                className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-emerald-400/60 px-3 py-2 text-xs font-bold text-emerald-300"
              >
                Certo
              </button>
              <button
                type="button"
                onClick={() => answer(false)}
                className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-rose-400/60 px-3 py-2 text-xs font-bold text-rose-300"
              >
                Errado
              </button>
            </div>
          ) : (
            <div className="mt-3 min-w-0" role="status">
              <p className={`flex items-start gap-1.5 break-words text-xs font-bold leading-relaxed ${acertou ? 'text-emerald-300' : 'text-rose-300'}`}>
                {acertou ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <span className="min-w-0">{acertou ? 'Acertou. ' : 'Revisar. '}{tema.correcao}</span>
              </p>
              {!acertou && (
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                  {isGuest
                    ? 'Como visitante, confira a correção aqui. Entrando com sua conta, o erro vira flashcard FSRS.'
                    : savedCards[tema.id]
                      ? 'Virou flashcard FSRS de Lei Orgânica e já entrou na fila de revisão.'
                      : 'Este erro já estava no seu baralho de flashcards.'}
                </p>
              )}
              {tema.questaoReal && onOpenProvaComentada && (
                <button
                  type="button"
                  onClick={onOpenProvaComentada}
                  className="mt-2 inline-flex min-h-[40px] items-center rounded-xl border border-cyan-400/50 px-3 py-2 text-[11px] font-bold text-cyan-200"
                >
                  Abrir na Prova Comentada
                </button>
              )}
            </div>
          )}
        </div>
      </article>

      <div className="mt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={index === 0}
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-600 px-3 py-2 text-xs font-bold text-slate-200 disabled:opacity-40"
        >
          <ArrowLeft className="h-4 w-4" /> Anterior
        </button>
        <div className="flex shrink-0 gap-1.5" aria-hidden>
          {TEMAS_LEI_ORGANICA.map((t, i) => (
            <span
              key={t.id}
              className={`h-2 w-2 rounded-full ${i === index ? 'bg-cyan-300' : t.id in answers ? 'bg-emerald-400/70' : 'bg-slate-600'}`}
            />
          ))}
        </div>
        <button
          type="button"
          disabled={index === TEMAS_LEI_ORGANICA.length - 1}
          onClick={() => setIndex((i) => Math.min(TEMAS_LEI_ORGANICA.length - 1, i + 1))}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-40"
        >
          Próximo <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
};
