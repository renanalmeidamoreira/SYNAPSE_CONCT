import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  PenLine,
  Timer,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  Layers,
  History,
  Plus,
  Trash2,
  ShieldCheck,
  Lock,
} from 'lucide-react';
import { CourseData, Flashcard } from '../types';
import { callGeminiAPI } from '../utils/gemini';
import { newFlashcardFsrs } from '../utils/flashcardFsrs';

/**
 * Área de Redação da estação (30/12/2026, pedido do Renan).
 * Temas de provas anteriores identificados (Cebraspe PRF/PF), elaboração
 * com cronômetro e contagem de linhas/palavras, correção por quesitos da
 * banca com pontuação ESTIMADA (nunca oficial), histórico neste aparelho e
 * erros virando flashcard FSRS. Visitante treina limitado: sem correção IA,
 * sem histórico salvo e sem flashcard. Tema manual é rotulado manual.
 */

interface RedacaoQuesito {
  texto: string;
  pontos: number;
}

interface RedacaoTema {
  id: string;
  origem: string; // concurso/ano/banca ou "Manual"
  oficial: boolean;
  tema: string;
  quesitos: RedacaoQuesito[];
  notaMaxima: number;
  maxLinhas: number;
  fonte?: string;
  fonteUrl?: string;
}

const TEMAS_OFICIAIS: RedacaoTema[] = [
  {
    id: 'prf-2021',
    origem: 'PRF 2021 · Cebraspe',
    oficial: true,
    tema: 'A inovação legislativa como instrumento para a redução dos acidentes de transporte terrestre (ATT)',
    quesitos: [
      { texto: 'Impacto da previsão dos crimes de trânsito nos ATTs e possíveis causas desse impacto', pontos: 5 },
      { texto: 'Impacto da Lei Seca nos ATTs e possíveis causas desse impacto', pontos: 5 },
      { texto: 'Ações para a redução dos ATTs', pontos: 9 },
    ],
    notaMaxima: 20,
    maxLinhas: 30,
    fonte: 'Padrão de resposta definitivo da prova discursiva (Cebraspe, aplicação 9/5/2021)',
    fonteUrl: 'https://cdn.cebraspe.org.br/concursos/prf_21/arquivos/PRF_21_PADRAO_DE_RESPOSTA_DEFINITIVO.PDF',
  },
  {
    id: 'prf-2019',
    origem: 'PRF 2019 · Cebraspe',
    oficial: true,
    tema: 'O combate às infrações de trânsito nas rodovias federais brasileiras',
    quesitos: [
      { texto: 'Medidas adotadas pela PRF no combate às infrações', pontos: 7 },
      { texto: 'Ações da sociedade que auxiliem no combate às infrações', pontos: 6 },
      { texto: 'Atitudes individuais para a diminuição das infrações', pontos: 6 },
    ],
    notaMaxima: 20,
    maxLinhas: 30,
    fonte: 'Prova discursiva PRF 2019 (Cebraspe), quesitos do caderno de prova',
  },
  {
    id: 'pf-2021',
    origem: 'PF 2021 · Cebraspe (Agente/Escrivão/Papiloscopista)',
    oficial: true,
    tema: 'A atuação da Polícia Federal e a garantia dos direitos e das garantias fundamentais',
    quesitos: [
      { texto: 'Papel da polícia na garantia do direito à segurança pública', pontos: 3.5 },
      { texto: 'Observância dos direitos previstos na CF como garantia da validade dos atos praticados pela polícia', pontos: 4.5 },
      { texto: 'Desempenho da função de policial federal e respeito aos direitos humanos como valor da Polícia Federal', pontos: 4.5 },
    ],
    notaMaxima: 13,
    maxLinhas: 30,
    fonte: 'Caderno da prova discursiva PF 2021 (Cebraspe), quesitos e valores do comando',
  },
  {
    id: 'pf-2018',
    origem: 'PF 2018 · Cebraspe (Agente)',
    oficial: true,
    tema: 'O papel da Polícia Federal no aprimoramento da democracia brasileira',
    quesitos: [
      { texto: 'Papel constitucional e social da Polícia Federal e sua relação com os direitos humanos', pontos: 4 },
      { texto: 'Contribuições da Polícia Federal para a manutenção do Estado democrático de direito, especialmente relacionadas aos direitos humanos', pontos: 4 },
      { texto: 'Sugestões de ações e/ou projetos para o aprimoramento da democracia brasileira', pontos: 4.4 },
    ],
    notaMaxima: 13,
    maxLinhas: 30,
    fonte: 'Prova discursiva PF 2018 (Cebraspe), quesitos e valores do comando',
  },
];

interface Correcao {
  quesitos: { nota: number; comentario: string }[];
  apresentacao: number;
  errosLingua: number;
  pontosFortes: string[];
  melhorar: string[];
  erros: { trecho: string; correcao: string; regra: string }[];
  notaConteudo: number;
  desconto: number;
  notaEstimada: number;
}

interface HistoricoItem {
  id: string;
  temaId: string;
  tema: string;
  origem: string;
  data: number;
  palavras: number;
  linhasEstimadas: number;
  tempoSegundos: number;
  notaEstimada: number;
  notaMaxima: number;
  texto: string;
}

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(v) ? v : min));

const fmtTempo = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

interface RedacaoViewProps {
  course: CourseData;
  flashcards: Flashcard[];
  onUpdateFlashcards: (updated: Flashcard[]) => void;
  isGuest?: boolean;
  currentUserId?: string;
}

export const RedacaoView: React.FC<RedacaoViewProps> = ({
  course,
  flashcards,
  onUpdateFlashcards,
  isGuest = false,
  currentUserId,
}) => {
  const isPcMgPreview =
    course.demoType === 'pcmg-teste' || course.id.startsWith('estacao-pcmg-teste-');
  const storageBase = `synapse-redacao-${course.id}-${currentUserId || 'visitante'}`;
  const [temasManuais, setTemasManuais] = useState<RedacaoTema[]>(() => {
    try {
      const raw = localStorage.getItem(`${storageBase}-temas`);
      return raw ? (JSON.parse(raw) as RedacaoTema[]) : [];
    } catch {
      return [];
    }
  });
  const temas = useMemo(() => [...TEMAS_OFICIAIS, ...temasManuais], [temasManuais]);
  const [temaId, setTemaId] = useState(TEMAS_OFICIAIS[0].id);
  const tema = temas.find((t) => t.id === temaId) || temas[0];
  const [texto, setTexto] = useState(() => {
    try {
      return localStorage.getItem(`${storageBase}-rascunho-${TEMAS_OFICIAIS[0].id}`) || '';
    } catch {
      return '';
    }
  });
  const [segundos, setSegundos] = useState(0);
  const [rodando, setRodando] = useState(false);
  const [metaMinutos, setMetaMinutos] = useState(45);
  const [corrigindo, setCorrigindo] = useState(false);
  const [correcao, setCorrecao] = useState<Correcao | null>(null);
  const [erroCorrecao, setErroCorrecao] = useState('');
  const [cardsCriados, setCardsCriados] = useState<Record<number, boolean>>({});
  const [novoTema, setNovoTema] = useState('');
  const [historico, setHistorico] = useState<HistoricoItem[]>(() => {
    try {
      const raw = localStorage.getItem(`${storageBase}-historico`);
      return raw ? (JSON.parse(raw) as HistoricoItem[]) : [];
    } catch {
      return [];
    }
  });
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (rodando) {
      timerRef.current = window.setInterval(() => setSegundos((s) => s + 1), 1000);
    }
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [rodando]);

  const palavras = useMemo(
    () => (texto.trim() ? texto.trim().split(/\s+/).length : 0),
    [texto]
  );
  // Estimativa de linhas manuscritas: ~10 palavras por linha.
  const linhasEstimadas = palavras ? Math.ceil(palavras / 10) : 0;
  const paragrafos = useMemo(
    () => texto.split(/\n\s*\n/).filter((p) => p.trim()).length,
    [texto]
  );

  const trocarTema = (id: string) => {
    try {
      localStorage.setItem(`${storageBase}-rascunho-${temaId}`, texto);
      setTexto(localStorage.getItem(`${storageBase}-rascunho-${id}`) || '');
    } catch {
      setTexto('');
    }
    setTemaId(id);
    setCorrecao(null);
    setErroCorrecao('');
    setCardsCriados({});
    setSegundos(0);
    setRodando(false);
  };

  const editarTexto = (valor: string) => {
    setTexto(valor);
    try {
      localStorage.setItem(`${storageBase}-rascunho-${temaId}`, valor);
    } catch { /* aparelho sem espaço: rascunho só na tela */ }
  };

  const adicionarTemaManual = () => {
    const titulo = novoTema.trim();
    if (!titulo || isGuest) return;
    const manual: RedacaoTema = {
      id: `manual-${Date.now()}`,
      origem: 'Tema manual (cadastrado por você)',
      oficial: false,
      tema: titulo,
      quesitos: [
        { texto: 'Desenvolvimento do tema com tese e argumentos', pontos: 8 },
        { texto: 'Proposta de intervenção / ações concretas', pontos: 6 },
        { texto: 'Conclusão articulada ao tema', pontos: 5 },
      ],
      notaMaxima: 20,
      maxLinhas: 30,
      fonte: 'Cadastro manual neste aparelho — não é tema de prova anterior',
    };
    const atualizados = [...temasManuais, manual];
    setTemasManuais(atualizados);
    try {
      localStorage.setItem(`${storageBase}-temas`, JSON.stringify(atualizados));
    } catch { /* segue só na tela */ }
    setNovoTema('');
    trocarTema(manual.id);
  };

  const corrigir = async () => {
    if (isGuest || corrigindo) return;
    if (palavras < 80) {
      setErroCorrecao('Escreva pelo menos umas 80 palavras para a correção fazer sentido.');
      return;
    }
    setCorrigindo(true);
    setErroCorrecao('');
    setCorrecao(null);
    setCardsCriados({});
    const somaQuesitos = tema.quesitos.reduce((s, q) => s + q.pontos, 0);
    const apresentacaoMax = Math.max(0, tema.notaMaxima - somaQuesitos);
    const prompt = [
      `Corrija esta redação de concurso no padrão ${tema.origem}.`,
      `Tema: "${tema.tema}". Limite da prova: até ${tema.maxLinhas} linhas. Nota máxima de conteúdo: ${tema.notaMaxima}.`,
      'Quesitos avaliados (dê nota de 0 até o valor de cada um):',
      ...tema.quesitos.map((q, i) => `${i + 1}. ${q.texto} [até ${q.pontos} pontos]`),
      `Apresentação/estrutura textual: até ${apresentacaoMax} ponto(s).`,
      'Conte os erros de língua (grafia, morfossintaxe, vocabulário, pontuação, acentuação) sem exagerar nem inventar erro que não existe.',
      'Responda SOMENTE JSON válido neste formato:',
      '{"quesitos":[{"nota":0,"comentario":"..."}],"apresentacao":0,"errosLingua":0,"pontosFortes":["..."],"melhorar":["..."],"erros":[{"trecho":"...","correcao":"...","regra":"..."}]}',
      'Comentários curtos e diretos, em português. No máximo 8 erros listados, só os reais.',
      'Texto do aluno:',
      texto,
    ].join('\n');
    try {
      const resposta = await callGeminiAPI(
        prompt,
        'Você é corretor de prova discursiva de concurso policial brasileiro. Seja rigoroso e honesto: nota é estimativa de treino, nunca nota oficial. Não invente erro nem conteúdo que o aluno não escreveu.',
        'application/json'
      );
      const dados = JSON.parse(resposta.replace(/```json/g, '').replace(/```/g, '').trim());
      const quesitos = tema.quesitos.map((q, i) => ({
        nota: clamp(Number(dados?.quesitos?.[i]?.nota), 0, q.pontos),
        comentario: String(dados?.quesitos?.[i]?.comentario || 'Sem comentário da correção.'),
      }));
      const apresentacao = clamp(Number(dados?.apresentacao), 0, apresentacaoMax);
      const errosLingua = Math.max(0, Math.round(Number(dados?.errosLingua) || 0));
      const notaConteudo = clamp(
        quesitos.reduce((s, q) => s + q.nota, 0) + apresentacao,
        0,
        tema.notaMaxima
      );
      // Fórmula Cebraspe: ND = NC − 4 × (NE ÷ TL).
      const desconto = linhasEstimadas > 0 ? (4 * errosLingua) / linhasEstimadas : 0;
      const notaEstimada = clamp(notaConteudo - desconto, 0, tema.notaMaxima);
      const resultado: Correcao = {
        quesitos,
        apresentacao,
        errosLingua,
        pontosFortes: Array.isArray(dados?.pontosFortes) ? dados.pontosFortes.map(String).slice(0, 5) : [],
        melhorar: Array.isArray(dados?.melhorar) ? dados.melhorar.map(String).slice(0, 5) : [],
        erros: Array.isArray(dados?.erros)
          ? dados.erros.slice(0, 8).map((e: any) => ({
              trecho: String(e?.trecho || ''),
              correcao: String(e?.correcao || ''),
              regra: String(e?.regra || ''),
            })).filter((e: any) => e.trecho && e.correcao)
          : [],
        notaConteudo,
        desconto,
        notaEstimada,
      };
      setCorrecao(resultado);
      const item: HistoricoItem = {
        id: `redacao-${Date.now()}`,
        temaId: tema.id,
        tema: tema.tema,
        origem: tema.origem,
        data: Date.now(),
        palavras,
        linhasEstimadas,
        tempoSegundos: segundos,
        notaEstimada,
        notaMaxima: tema.notaMaxima,
        texto,
      };
      const atualizado = [item, ...historico].slice(0, 30);
      setHistorico(atualizado);
      try {
        localStorage.setItem(`${storageBase}-historico`, JSON.stringify(atualizado));
      } catch { /* histórico só na tela nesta sessão */ }
    } catch (err: any) {
      setErroCorrecao(
        err?.message || 'Correção indisponível agora. Seu texto continua salvo neste aparelho; tente de novo.'
      );
    } finally {
      setCorrigindo(false);
    }
  };

  const erroVirarFlashcard = (indice: number) => {
    if (!correcao || isGuest) return;
    const erro = correcao.erros[indice];
    const frente = `Redação — corrija: "${erro.trecho}"`;
    if (!flashcards.some((c) => c.frente === frente)) {
      onUpdateFlashcards([
        ...flashcards,
        {
          id: `redacao-erro-${Date.now()}-${indice}`,
          frente,
          verso: `${erro.correcao}${erro.regra ? ` — ${erro.regra}` : ''}`,
          materia: 'Língua Portuguesa · Redação',
          createdAt: Date.now(),
          fsrs: newFlashcardFsrs(),
        },
      ]);
    }
    setCardsCriados((prev) => ({ ...prev, [indice]: true }));
  };

  const apagarHistorico = (id: string) => {
    const atualizado = historico.filter((h) => h.id !== id);
    setHistorico(atualizado);
    try {
      localStorage.setItem(`${storageBase}-historico`, JSON.stringify(atualizado));
    } catch { /* segue só na tela */ }
  };

  const estourouLinhas = linhasEstimadas > tema.maxLinhas;
  const estourouTempo = segundos > metaMinutos * 60;

  return (
    <div className="min-w-0 space-y-4 animate-in fade-in duration-300">
      <div className="syn-card min-w-0 p-4 shadow-xl sm:p-6">
        <h3 className="flex min-w-0 items-center gap-2 text-xl font-bold text-slate-800 dark:text-white">
          <PenLine className="h-5 w-5 shrink-0 text-cyan-400" />
          <span className="min-w-0 break-words">Redação</span>
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          Treino de prova discursiva com temas reais de provas anteriores identificadas,
          quesitos da banca, cronômetro e correção com pontuação estimada de treino —
          nunca nota oficial.
        </p>
        {isPcMgPreview && (
          <p className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
            Honesto: a prévia PC MG (Edital 04/2024, FGV) não teve prova discursiva.
            Esta área prepara você para concursos que têm redação — os temas abaixo são
            de provas anteriores PRF/PF (Cebraspe). Se o edital novo trouxer discursiva,
            os temas dele entram aqui identificados.
          </p>
        )}
        {isGuest && (
          <p className="mt-2 flex items-start gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            Visitante treina limitado: tema, editor e cronômetro liberados. Correção com
            nota estimada, histórico salvo e erro virando flashcard são do aluno cadastrado.
          </p>
        )}
      </div>

      <div className="syn-card min-w-0 space-y-3 p-4 shadow-xl sm:p-6">
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300" htmlFor="redacao-tema">
          Tema de prova anterior
        </label>
        <select
          id="redacao-tema"
          value={temaId}
          onChange={(e) => trocarTema(e.target.value)}
          className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        >
          {temas.map((t) => (
            <option key={t.id} value={t.id}>
              {t.origem} — {t.tema}
            </option>
          ))}
        </select>
        <div className="rounded-2xl border border-indigo-300 bg-indigo-50 p-4 dark:border-indigo-800 dark:bg-indigo-950/50">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-indigo-600 dark:text-cyan-300">
            {tema.origem} · até {tema.maxLinhas} linhas · vale {tema.notaMaxima} pontos
          </p>
          <p className="mt-1 text-base font-bold leading-snug text-slate-900 dark:text-white">
            {tema.tema}
          </p>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            {tema.quesitos.map((q, i) => (
              <li key={i}>
                {q.texto} <strong>[{q.pontos} ponto(s)]</strong>
              </li>
            ))}
          </ol>
          {tema.fonte && (
            <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
              <span>
                Fonte: {tema.fonte}
                {tema.fonteUrl && (
                  <>
                    {' · '}
                    <a href={tema.fonteUrl} target="_blank" rel="noreferrer" className="font-bold text-indigo-600 underline dark:text-cyan-300">
                      abrir fonte oficial
                    </a>
                  </>
                )}
              </span>
            </p>
          )}
        </div>

        {!isGuest && (
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
            <input
              value={novoTema}
              onChange={(e) => setNovoTema(e.target.value)}
              placeholder="Adicionar tema manual (rotulado manual, não oficial)"
              className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <button
              onClick={adicionarTemaManual}
              disabled={!novoTema.trim()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"
            >
              <Plus className="h-4 w-4" /> Adicionar tema
            </button>
          </div>
        )}
      </div>

      <div className="syn-card min-w-0 space-y-3 p-4 shadow-xl sm:p-6">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-2 rounded-2xl px-3 py-2 font-mono text-sm font-bold ${estourouTempo ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' : 'bg-slate-100 text-slate-800 dark:bg-slate-900 dark:text-white'}`}>
            <Timer className="h-4 w-4" /> {fmtTempo(segundos)}
          </span>
          <button
            onClick={() => setRodando((r) => !r)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white"
          >
            {rodando ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {rodando ? 'Pausar' : segundos ? 'Continuar' : 'Começar'}
          </button>
          <button
            onClick={() => { setSegundos(0); setRodando(false); }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200"
          >
            <RotateCcw className="h-4 w-4" /> Zerar
          </button>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
            Meta
            <select
              value={metaMinutos}
              onChange={(e) => setMetaMinutos(Number(e.target.value))}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value={30}>30 min</option>
              <option value={45}>45 min</option>
              <option value={60}>60 min</option>
            </select>
          </label>
        </div>

        <textarea
          value={texto}
          onChange={(e) => editarTexto(e.target.value)}
          rows={16}
          placeholder="Escreva aqui seu texto dissertativo. Separe os parágrafos com uma linha em branco. O rascunho fica salvo neste aparelho."
          className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white p-4 text-sm leading-7 text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        />

        <div className="flex min-w-0 flex-wrap gap-2 text-xs font-bold">
          <span className="rounded-full bg-slate-100 px-3 py-1.5 text-slate-700 dark:bg-slate-900 dark:text-slate-300">
            {palavras} palavra(s)
          </span>
          <span className={`rounded-full px-3 py-1.5 ${estourouLinhas ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' : 'bg-slate-100 text-slate-700 dark:bg-slate-900 dark:text-slate-300'}`}>
            ≈ {linhasEstimadas} de {tema.maxLinhas} linhas (estimativa)
          </span>
          <span className="rounded-full bg-slate-100 px-3 py-1.5 text-slate-700 dark:bg-slate-900 dark:text-slate-300">
            {paragrafos} parágrafo(s)
          </span>
        </div>
        {estourouLinhas && (
          <p className="text-xs font-bold text-rose-600 dark:text-rose-400">
            Passou do limite de {tema.maxLinhas} linhas da prova: na folha oficial, o excedente não é corrigido. Enxugue o texto.
          </p>
        )}

        <button
          onClick={corrigir}
          disabled={isGuest || corrigindo}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50 sm:w-auto"
        >
          <Sparkles className="h-4 w-4" />
          {isGuest ? 'Correção é do aluno cadastrado' : corrigindo ? 'Corrigindo…' : 'Corrigir minha redação'}
        </button>
        {erroCorrecao && (
          <p className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
            {erroCorrecao}
          </p>
        )}
      </div>

      {correcao && (
        <div className="syn-card min-w-0 space-y-4 p-4 shadow-xl sm:p-6">
          <div className="flex min-w-0 flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-cyan-500">
                Pontuação estimada de treino
              </p>
              <p className="text-3xl font-extrabold text-slate-900 dark:text-white">
                {correcao.notaEstimada.toFixed(2)}
                <span className="text-base font-bold text-slate-500"> / {tema.notaMaxima}</span>
              </p>
            </div>
            <p className="max-w-full text-xs leading-relaxed text-slate-600 dark:text-slate-400 sm:max-w-xs">
              Conteúdo {correcao.notaConteudo.toFixed(2)} − desconto de língua{' '}
              {correcao.desconto.toFixed(2)} (fórmula Cebraspe: 4 × {correcao.errosLingua} erro(s) ÷{' '}
              {linhasEstimadas} linha(s)). Estimativa para treinar, não é nota da banca.
            </p>
          </div>

          <div className="space-y-2">
            {tema.quesitos.map((q, i) => (
              <div key={i} className="rounded-2xl border border-slate-200 p-3 dark:border-slate-800">
                <p className="text-xs font-bold text-slate-800 dark:text-white">
                  Quesito {i + 1}: {correcao.quesitos[i].nota.toFixed(2)} / {q.pontos}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {correcao.quesitos[i].comentario}
                </p>
              </div>
            ))}
            <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Apresentação/estrutura: {correcao.apresentacao.toFixed(2)}
            </p>
          </div>

          {correcao.pontosFortes.length > 0 && (
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">Pontos fortes</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {correcao.pontosFortes.map((p, i) => <li key={i}>{p}</li>)}
              </ul>
            </div>
          )}
          {correcao.melhorar.length > 0 && (
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wide text-amber-600 dark:text-amber-400">Para melhorar</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {correcao.melhorar.map((p, i) => <li key={i}>{p}</li>)}
              </ul>
            </div>
          )}

          {correcao.erros.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wide text-rose-600 dark:text-rose-400">
                Erros de língua encontrados
              </p>
              {correcao.erros.map((erro, i) => (
                <div key={i} className="flex min-w-0 flex-col gap-2 rounded-2xl border border-slate-200 p-3 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
                  <p className="min-w-0 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    <span className="font-bold text-rose-600 dark:text-rose-400">“{erro.trecho}”</span>
                    {' → '}
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">{erro.correcao}</span>
                    {erro.regra ? <span className="block text-slate-500">{erro.regra}</span> : null}
                  </p>
                  <button
                    onClick={() => erroVirarFlashcard(i)}
                    disabled={cardsCriados[i]}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-2xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200"
                  >
                    <Layers className="h-4 w-4" />
                    {cardsCriados[i] ? 'Flashcard criado' : 'Virar flashcard'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!isGuest && historico.length > 0 && (
        <div className="syn-card min-w-0 space-y-3 p-4 shadow-xl sm:p-6">
          <h4 className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-white">
            <History className="h-4 w-4 text-cyan-400" /> Histórico neste aparelho
          </h4>
          {historico.map((h) => (
            <div key={h.id} className="flex min-w-0 items-start justify-between gap-3 rounded-2xl border border-slate-200 p-3 dark:border-slate-800">
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-slate-800 dark:text-white">{h.tema}</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                  {h.origem} · {new Date(h.data).toLocaleDateString('pt-BR')} · {h.palavras} palavras · ≈{h.linhasEstimadas} linhas · {fmtTempo(h.tempoSegundos)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-extrabold text-indigo-700 dark:bg-indigo-950 dark:text-cyan-300">
                  {h.notaEstimada.toFixed(2)}/{h.notaMaxima}
                </span>
                <button
                  onClick={() => apagarHistorico(h.id)}
                  aria-label="Apagar do histórico"
                  className="rounded-xl border border-slate-300 p-2 text-slate-500 dark:border-slate-700"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
