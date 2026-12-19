import React, { useState } from 'react';
import { CourseData, SimuladoItem, ExamQuestion } from '../types';
import { ManualSimuladoModal } from './ManualSimuladoModal';
import { callGeminiAPI } from '../utils/gemini';
import { MarkdownText } from './MarkdownText';
import { buildSimuladoFgv2024, SIMULADO_FGV2024_ID } from '../utils/simuladoFgv2024';
import {
  FileCheck,
  Award,
  Play,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Sparkles,
  BarChart3,
  RotateCcw,
  Plus,
  Loader2,
  Clock,
  BookOpen,
} from 'lucide-react';

interface ProvasViewProps {
  course: CourseData;
  simulados: SimuladoItem[];
  onUpdateSimulados: (updated: SimuladoItem[]) => void;
  /** Abre a aba Prova Comentada da estação (comentário completo Q1–Q10). */
  onOpenProvaComentada?: () => void;
}

// Imagens oficiais da Q1/Q16 resolvidas pelo id da questão, sempre do
// bundle atual: o simulado salvo no aparelho/conta pode guardar uma
// referência antiga (ou nenhuma) e a imagem sumia no celular.
const FGV_IMAGENS: Record<string, { src: string; alt: string; legenda?: string }> = {};
buildSimuladoFgv2024().questoes.forEach((q) => {
  if (q.imagem) FGV_IMAGENS[q.id] = q.imagem;
});

export const ProvasView: React.FC<ProvasViewProps> = ({
  course,
  simulados,
  onUpdateSimulados,
  onOpenProvaComentada,
}) => {
  const [activeExam, setActiveExam] = useState<SimuladoItem | null>(null);
  const [userAnswers, setUserAnswers] = useState<Record<string, number>>({});
  const [examSubmitted, setExamSubmitted] = useState(false);
  const [examScore, setExamScore] = useState<number | null>(null);
  const [examStartedAt, setExamStartedAt] = useState<number | null>(null);
  const [examElapsedSec, setExamElapsedSec] = useState<number | null>(null);
  const [resultFilter, setResultFilter] = useState<'todas' | 'erros'>('todas');
  const [resultDiscipline, setResultDiscipline] = useState<string>('todas');

  // AI Generator Modal
  const [showAiModal, setShowAiModal] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [aiMateria, setAiMateria] = useState('Direito Constitucional');
  const [aiNumQuestions, setAiNumQuestions] = useState(5);
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState('');
  const [showLocalBankOffer, setShowLocalBankOffer] = useState(false);

  const handleStartExam = (sim: SimuladoItem) => {
    setActiveExam(sim);
    setUserAnswers({});
    setExamSubmitted(false);
    setExamScore(null);
    setExamStartedAt(Date.now());
    setExamElapsedSec(null);
    setResultFilter('todas');
    setResultDiscipline('todas');
  };

  const handleSelectAnswer = (qId: string, optIdx: number) => {
    if (examSubmitted) return;
    setUserAnswers((prev) => ({ ...prev, [qId]: optIdx }));
  };

  const handleSubmitExam = () => {
    if (!activeExam) return;

    // Questão anulada/sem gabarito não entra na correção (nem como acerto).
    const corrigiveis = activeExam.questoes.filter(
      (q) => !q.anulada && q.respostaCorreta !== null && q.respostaCorreta !== undefined
    );
    let correct = 0;
    const disciplineResults: Record<string, { correct: number; total: number }> = {};
    corrigiveis.forEach((q) => {
      const materia = q.materia || 'Geral';
      disciplineResults[materia] = disciplineResults[materia] || { correct: 0, total: 0 };
      disciplineResults[materia].total++;
      if (userAnswers[q.id] === q.respostaCorreta) {
        correct++;
        disciplineResults[materia].correct++;
      }
    });

    const scorePercent =
      corrigiveis.length > 0 ? Math.round((correct / corrigiveis.length) * 100) : null;
    setExamScore(scorePercent);
    setExamSubmitted(true);
    if (examStartedAt) setExamElapsedSec(Math.round((Date.now() - examStartedAt) / 1000));

    const updated = simulados.map((s) => {
      if (s.id === activeExam.id) {
        return {
          ...s,
          status: 'completed' as const,
          lastScore: scorePercent ?? undefined,
          correctAnswers: correct,
          totalQuestions: corrigiveis.length,
          dataRealizacao: new Date().toISOString().split('T')[0],
          disciplineResults,
        };
      }
      return s;
    });

    onUpdateSimulados(updated);
  };

  const BANCO_LOCAL_EXEMPLO_QUESTOES: Record<string, ExamQuestion[]> = {
    'Direito Constitucional': [
      {
        id: 'cf-1',
        materia: 'Direito Constitucional',
        enunciado: 'Nos termos do art. 5º da Constituição Federal de 1988, a casa é asilo inviolável do indivíduo. É permitido o ingresso sem o consentimento do morador durante a noite em qual das seguintes hipóteses?',
        opcoes: ['Para prestar socorro.', 'Por determinação judicial.', 'Para averiguação de suspeita policial.', 'Apenas em caso de flagrante delito comprovado por 2 testemunhas.'],
        respostaCorreta: 0,
        explicacao: 'CF/88, Art. 5º, XI: "a casa é asilo inviolável do indivíduo, ninguém nela podendo penetrar sem consentimento do morador, salvo em caso de flagrante delito ou desastre, ou para prestar socorro, ou, durante o dia, por determinação judicial". À noite, APENAS flagrante, desastre ou socorro.',
      },
      {
        id: 'cf-2',
        materia: 'Direito Constitucional',
        enunciado: 'Sobre os direitos e garantias fundamentais, assinale a alternativa correta a respeito do remédio constitucional cabível para proteger direito líquido e certo não amparado por Habeas Corpus ou Habeas Data:',
        opcoes: ['Ação Popular', 'Mandado de Segurança', 'Mandado de Injunção', 'Ação Civil Pública'],
        respostaCorreta: 1,
        explicacao: 'CF/88, Art. 5º, LXIX: "conceder-se-á mandado de segurança para proteger direito líquido e certo, não amparado por habeas corpus ou habeas data, quando o responsável pela ilegalidade ou abuso de poder for autoridade pública...".',
      },
      {
        id: 'cf-3',
        materia: 'Direito Constitucional',
        enunciado: 'De acordo com o art. 144, § 8º da CF/88, os Municípios poderão constituir guardas municipais destinadas à proteção de seus:',
        opcoes: ['Servidores, instalações e fronteiras.', 'Bens, serviços e instalações.', 'Espaços aéreos, bens e logradouros.', 'Prédios públicos e cobrança de tributos municipais.'],
        respostaCorreta: 1,
        explicacao: 'CF/88, Art. 144, § 8º: "Os Municípios poderão constituir guardas municipais destinadas à proteção de seus bens, serviços e instalações, conforme dispuser a lei."',
      },
      {
        id: 'cf-4',
        materia: 'Direito Constitucional',
        enunciado: 'São princípios fundamentais da República Federativa do Brasil, expressos no art. 1º da CF/88, EXCETO:',
        opcoes: ['A soberania.', 'A cidadania.', 'A dignidade da pessoa humana.', 'A intervenção militar preventiva.'],
        respostaCorreta: 3,
        explicacao: 'CF/88, Art. 1º (SO-CI-DI-VA-PLU): Soberania, Cidadania, Dignidade da pessoa humana, Valores sociais do trabalho e da livre iniciativa, Pluralismo político.',
      },
      {
        id: 'cf-5',
        materia: 'Direito Constitucional',
        enunciado: 'Segundo o texto constitucional, a prática do racismo constitui crime:',
        opcoes: ['Inafiançável e imprescritível, sujeito à pena de reclusão.', 'Inafiançável e insuscetível de graça ou anistia, mas prescritível em 20 anos.', 'Afiançável mediante depósito judicial.', 'Prescritível após 5 anos do fato.'],
        respostaCorreta: 0,
        explicacao: 'CF/88, Art. 5º, XLII: "a prática do racismo constitui crime inafiançável e imprescritível, sujeito à pena de reclusão, nos termos da lei."',
      },
    ],
    'Direito Penal': [
      {
        id: 'cp-1',
        materia: 'Direito Penal',
        enunciado: 'Não há crime quando o agente pratica o fato em quaisquer das seguintes causas de exclusão da ilicitude, EXCETO:',
        opcoes: ['Em estado de necessidade.', 'Em legítima defesa.', 'Em estrito cumprimento de dever legal ou no exercício regular de direito.', 'Por motivo de embriaguez voluntária.'],
        respostaCorreta: 3,
        explicacao: 'Art. 23 do Código Penal: Excluem a ilicitude: estado de necessidade, legítima defesa, estrito cumprimento de dever legal e exercício regular de direito. Embriaguez voluntária não exclui ilicitude nem imputabilidade (Art. 28, II, CP).',
      },
      {
        id: 'cp-2',
        materia: 'Direito Penal',
        enunciado: 'O crime de Peculato (art. 312 do CP) consiste em:',
        opcoes: ['Apropriar-se o funcionário público de dinheiro, valor ou qualquer outro bem móvel de que tem a posse em razão do cargo.', 'Exigir, para si ou para outrem, vantagem indevida.', 'Solicitar ou receber vantagem indevida.', 'Retardar ou deixar de praticar, indevidamente, ato de ofício.'],
        respostaCorreta: 0,
        explicacao: 'Art. 312 do CP define Peculato. Exigir é Concussão (Art. 316); Solicitar/receber é Corrupção Passiva (Art. 317); Retardar ato de ofício por interesse pessoal é Prevaricação (Art. 319).',
      },
      {
        id: 'cp-3',
        materia: 'Direito Penal',
        enunciado: 'No crime de Desobediência (art. 330 do CP), o bem jurídico tutelado primário é:',
        opcoes: ['A integridade física do servidor.', 'A administração pública em seu prestígio e autoridade de ordens legais.', 'O patrimônio municipal.', 'A ordem econômica privada.'],
        respostaCorreta: 1,
        explicacao: 'O art. 330 tutela o regular funcionamento e autoridade dos atos da Administração Pública frente a ordens legais de funcionários públicos.',
      },
    ],
    'Legislação Municipal & GCM': [
      {
        id: 'gcm-1',
        materia: 'Legislação Municipal & GCM',
        enunciado: 'De acordo com a Lei Federal nº 13.022/2014 (Estatuto Geral das Guardas Municipais), é princípio mínimo de atuação das guardas municipais:',
        opcoes: ['Preservação da vida, redução do sofrimento e diminuição das perdas.', 'Investigação de crimes eleitorais.', 'Cumprimento de mandados de busca e apreensão federal sem ordem.', 'Subordinação direta às Forças Armadas.'],
        respostaCorreta: 0,
        explicacao: 'Art. 3º da Lei 13.022/2014: São princípios mínimos: I - proteção dos direitos humanos fundamentais; II - preservação da vida, redução do sofrimento e diminuição das perdas; III - patrulhamento preventivo; IV - compromisso com a evolução social da comunidade; V - uso progressivo da força.',
      },
      {
        id: 'gcm-2',
        materia: 'Legislação Municipal & GCM',
        enunciado: 'Segundo a Lei 13.022/2014, as Guardas Municipais são instituições de caráter estritamente:',
        opcoes: ['Militarizado com patente bélica.', 'Civil, uniformizadas e armadas, conforme previsto em lei.', 'Privado com contratação temporária terceirizada.', 'Especializado exclusivamente em vigilância predial estática.'],
        respostaCorreta: 1,
        explicacao: 'Art. 2º da Lei 13.022/2014: "Incumbe às guardas municipais, instituições de caráter civil, uniformizadas e armadas conforme previsto em lei, a função de proteção municipal preventiva...".',
      },
    ],
  };

  const localBankQuestions = BANCO_LOCAL_EXEMPLO_QUESTOES[aiMateria.trim()] || null;

  const handleUseLocalBank = () => {
    if (!localBankQuestions) return;
    const stamp = Date.now();
    const newQuestions = localBankQuestions.slice(0, aiNumQuestions).map((q, idx) => ({
      ...q,
      id: `q-banco-local-${stamp}-${idx}`,
      // Matéria preservada exatamente como no banco — nunca renomeada.
      materia: q.materia,
    }));
    const newSimulado: SimuladoItem = {
      id: `sim-banco-local-${stamp}`,
      title: `[Banco local de exemplo] ${aiMateria.trim()} (${newQuestions.length}Q)`,
      dataCriacao: new Date().toISOString().split('T')[0],
      status: 'pending',
      source: 'banco-local-exemplo',
      totalQuestions: newQuestions.length,
      questoes: newQuestions,
    };
    onUpdateSimulados([newSimulado, ...simulados]);
    setShowAiModal(false);
    setShowLocalBankOffer(false);
    setAiError('');
    handleStartExam(newSimulado);
  };

  const handleGenerateAiExam = async () => {
    setLoadingAi(true);
    setAiError('');
    setShowLocalBankOffer(false);

    try {
      const prompt = `Gere um simulado com ${aiNumQuestions} questões de múltipla escolha para a estação "${course.title}"${course.banca ? ` (banca ${course.banca})` : ''}, focado na disciplina: "${aiMateria}".
Chave de resposta: index 0 para A, 1 para B, 2 para C, 3 para D.

Retorne ESTRITAMENTE em formato JSON com o seguinte schema:
[
  {
    "enunciado": "Texto da questão",
    "opcoes": ["Opção A", "Opção B", "Opção C", "Opção D"],
    "respostaCorreta": 1,
    "explicacao": "Explicação detalhada da fundamentação legal."
  }
]`;

      const result = await callGeminiAPI(
        prompt,
        'Você é um elaborador sênior de provas de concursos públicos. Responda apenas com JSON válido.'
      );

      const jsonStart = result.indexOf('[');
      const jsonEnd = result.lastIndexOf(']');
      if (jsonStart < 0 || jsonEnd <= jsonStart) {
        throw new Error('A IA respondeu sem JSON de questões utilizável. Nenhum simulado foi criado.');
      }
      let parsed: any;
      try {
        parsed = JSON.parse(result.substring(jsonStart, jsonEnd + 1));
      } catch {
        throw new Error('A IA respondeu com JSON inválido. Nenhum simulado foi criado; tente novamente.');
      }
      if (!Array.isArray(parsed)) {
        throw new Error('A IA respondeu em formato inesperado. Nenhum simulado foi criado.');
      }

      // Validação estrita: questão sem enunciado/opções/gabarito válido é descartada,
      // nunca "consertada" com resposta inventada.
      const stamp = Date.now();
      const newQuestions: ExamQuestion[] = [];
      parsed.forEach((item: any, idx: number) => {
        const opcoes = Array.isArray(item?.opcoes)
          ? item.opcoes.map((o: any) => String(o).trim()).filter(Boolean)
          : [];
        const resposta = item?.respostaCorreta;
        if (
          typeof item?.enunciado !== 'string' ||
          !item.enunciado.trim() ||
          opcoes.length < 2 ||
          !Number.isInteger(resposta) ||
          resposta < 0 ||
          resposta >= opcoes.length
        ) {
          return;
        }
        newQuestions.push({
          id: `ai-q-${stamp}-${idx}`,
          materia: aiMateria.trim(),
          enunciado: item.enunciado.trim(),
          opcoes,
          respostaCorreta: resposta,
          explicacao:
            typeof item.explicacao === 'string' && item.explicacao.trim()
              ? item.explicacao.trim()
              : 'Sem explicação fornecida pela IA — confira o gabarito na fonte oficial.',
        });
      });

      if (newQuestions.length === 0) {
        throw new Error(
          'A IA não retornou nenhuma questão válida (enunciado, opções e gabarito). Nenhum simulado foi criado.'
        );
      }

      const newSimulado: SimuladoItem = {
        id: `sim-ai-${stamp}`,
        title: `Simulado IA - ${aiMateria.trim()} (${newQuestions.length}Q)`,
        dataCriacao: new Date().toISOString().split('T')[0],
        status: 'pending',
        source: 'ia',
        totalQuestions: newQuestions.length,
        questoes: newQuestions,
      };

      onUpdateSimulados([newSimulado, ...simulados]);
      setShowAiModal(false);
      handleStartExam(newSimulado);
    } catch (err: any) {
      // Erro explícito. Banco local só é oferecido, rotulado e com a matéria
      // exata — nunca entra disfarçado de IA nem com rótulo trocado.
      setAiError(err?.message || 'Erro ao gerar simulado com IA. Nenhum simulado foi criado.');
      setShowLocalBankOffer(!!localBankQuestions);
    } finally {
      setLoadingAi(false);
    }
  };

  const completedSimulados = simulados.filter((s) => s.status === 'completed' && s.lastScore !== undefined);

  // Anuladas não exigem resposta: o contador e o botão de finalizar
  // consideram só as questões corrigíveis da prova ativa.
  const activeCorrigiveis = activeExam
    ? activeExam.questoes.filter(
        (q) => !q.anulada && q.respostaCorreta !== null && q.respostaCorreta !== undefined
      )
    : [];
  const activeAnswered = activeCorrigiveis.filter(
    (q) => userAnswers[q.id] !== undefined
  ).length;
  const activeAnuladas = activeExam ? activeExam.questoes.length - activeCorrigiveis.length : 0;

  // Resultado comentado (só depois do envio): acertos por disciplina e
  // filtros da correção. Gabarito é o já cadastrado (oficial no FGV
  // 2024); comentário completo só existe para Q1–Q10 (piloto).
  const resultByDiscipline: Record<string, { correct: number; total: number }> = {};
  if (activeExam && examSubmitted) {
    activeCorrigiveis.forEach((q) => {
      const m = q.materia || 'Geral';
      resultByDiscipline[m] = resultByDiscipline[m] || { correct: 0, total: 0 };
      resultByDiscipline[m].total++;
      if (userAnswers[q.id] === q.respostaCorreta) resultByDiscipline[m].correct++;
    });
  }
  const resultCorrect = Object.values(resultByDiscipline).reduce((a, d) => a + d.correct, 0);
  const visibleQuestions = activeExam
    ? activeExam.questoes
        .map((q, idx) => ({ q, idx }))
        .filter(({ q }) => {
          if (!examSubmitted) return true;
          if (resultDiscipline !== 'todas' && (q.materia || 'Geral') !== resultDiscipline) return false;
          if (resultFilter === 'erros') {
            const anulada = !!q.anulada || q.respostaCorreta === null || q.respostaCorreta === undefined;
            return !anulada && userAnswers[q.id] !== q.respostaCorreta;
          }
          return true;
        })
    : [];
  const formatElapsed = (sec: number) =>
    `${Math.floor(sec / 60)}min ${String(sec % 60).padStart(2, '0')}s`;

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-3xl">
        <div>
          <h3 className="text-xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <FileCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Simulados & Provas Práticas
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Responda questões no padrão das bancas e acompanhe seu histórico de aproveitamento
          </p>
        </div>

        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <button
            onClick={() => setShowManualModal(true)}
            className="flex min-w-0 flex-1 items-center justify-center gap-2 bg-slate-200 dark:bg-slate-800 hover:bg-indigo-600 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs px-4 py-2.5 rounded-2xl transition-all border border-slate-300 dark:border-slate-700 sm:flex-none"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Simulado Manual</span>
          </button>
          <button
            onClick={() => setShowAiModal(true)}
            className="flex min-w-0 flex-1 items-center justify-center gap-2 bg-gradient-to-r from-indigo-600 to-cyan-500 hover:from-indigo-500 hover:to-cyan-400 text-slate-800 dark:text-white font-bold text-xs px-4 py-2.5 rounded-2xl shadow-lg shadow-indigo-500/20 transition-all sm:flex-none"
          >
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span>Gerar Simulado com IA</span>
          </button>
        </div>
      </div>

      {/* History Chart Visualizer */}
      <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6">
        <h4 className="text-sm font-bold text-slate-800 dark:text-slate-800 dark:text-white mb-4 flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-cyan-500 dark:text-cyan-400" />
          Evolução de Desempenho nos Simulados
        </h4>
        {completedSimulados.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            {completedSimulados.map((sim) => (
              <div
                key={sim.id}
                className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between"
              >
                <div>
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-500 font-mono">
                    {sim.dataRealizacao || sim.dataCriacao}
                  </span>
                  <h5 className="text-xs font-bold text-slate-900 dark:text-slate-800 dark:text-white truncate mt-1">{sim.title}</h5>
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <span className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-600 dark:text-indigo-300 font-mono">
                    {sim.lastScore}%
                  </span>
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">
                    {sim.correctAnswers}/{sim.totalQuestions} acertos
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-8 text-center bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl">
            <BarChart3 className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Conclua um simulado para visualizar seu desempenho aqui.
            </p>
          </div>
        )}
      </div>

      {/* Simulados List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {simulados.map((sim) => (
          <div
            key={sim.id}
            className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 flex flex-col justify-between hover:border-slate-300 dark:border-slate-700 transition-all"
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400 bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-2.5 py-0.5 rounded-full uppercase">
                  {sim.questoes.length} Questões
                </span>
                {sim.status === 'completed' ? (
                  <span className="text-[10px] font-bold text-emerald-400 bg-emerald-950 border border-emerald-800 px-2.5 py-0.5 rounded-full">
                    Aproveitamento: {sim.lastScore}%
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-amber-400 bg-amber-950 border border-amber-800 px-2.5 py-0.5 rounded-full">
                    Pendente
                  </span>
                )}
              </div>

              <h4 className="text-base font-bold text-slate-800 dark:text-white mb-2">{sim.title}</h4>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Criado em {sim.dataCriacao}
                {sim.source === 'banco-local-exemplo' && ' • Banco local de exemplo (não é IA nem prova oficial)'}
                {sim.source === 'ia' && ' • Gerado por IA — confira o gabarito'}
                {sim.source === 'manual' && ' • Manual (caderno de prova)'}
                {sim.source === 'demonstracao' && ' • Estação prévia'}
                {sim.questoes.some((q) => q.anulada || q.respostaCorreta === null) &&
                  ` • ${sim.questoes.filter((q) => q.anulada || q.respostaCorreta === null).length} anulada(s)/sem gabarito`}
              </p>
            </div>

            <button
              onClick={() => handleStartExam(sim)}
              className="mt-6 w-full flex items-center justify-center gap-2 bg-indigo-950 hover:bg-indigo-900 border border-indigo-700/60 text-indigo-200 font-bold text-xs py-2.5 rounded-2xl transition-all"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{sim.status === 'completed' ? 'Refazer Simulado' : 'Iniciar Prova'}</span>
            </button>
          </div>
        ))}
      </div>

      
      {showManualModal && (
        <ManualSimuladoModal
          onClose={() => setShowManualModal(false)}
          onSave={(sim) => {
            onUpdateSimulados([sim, ...simulados]);
            setShowManualModal(false);
          }}
        />
      )}

      {/* Active Exam Modal */}
      {activeExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950/90 backdrop-blur-md overflow-y-auto">
          <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 md:p-8 max-w-3xl w-full my-8 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                  Modo de Prova
                </span>
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">{activeExam.title}</h3>
              </div>
              <button
                onClick={() => setActiveExam(null)}
                className="text-xs text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white bg-slate-200 dark:bg-slate-800 px-3 py-1.5 rounded-xl"
              >
                Sair da Prova
              </button>
            </div>

            {/* Questions List */}
            <div className="space-y-6 max-h-[60vh] overflow-y-auto pr-2">
              {examSubmitted && (
                <div className="p-5 bg-slate-50 dark:bg-slate-950 border border-indigo-300 dark:border-indigo-800 rounded-2xl space-y-3">
                  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    <span className="text-2xl font-extrabold text-cyan-500 dark:text-cyan-400 font-mono">
                      {examScore !== null ? `${examScore}%` : '—'}
                    </span>
                    <span className="text-xs font-bold text-slate-800 dark:text-white">
                      {resultCorrect} de {activeCorrigiveis.length} acertos
                      {activeAnuladas > 0 && ` • ${activeAnuladas} anulada(s) fora da correção (ponto para todos)`}
                    </span>
                    {examElapsedSec !== null && (
                      <span className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" /> Tempo: {formatElapsed(examElapsedSec)}
                      </span>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    {Object.entries(resultByDiscipline).map(([materia, d]) => (
                      <div key={materia} className="flex items-center gap-2 text-[11px]">
                        <span className="w-36 shrink-0 truncate font-semibold text-slate-700 dark:text-slate-300">{materia}</span>
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <span
                            className="block h-full rounded-full bg-indigo-500"
                            style={{ width: `${d.total ? Math.round((d.correct / d.total) * 100) : 0}%` }}
                          />
                        </span>
                        <span className="w-14 shrink-0 text-right font-mono text-slate-600 dark:text-slate-400">
                          {d.correct}/{d.total}
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Correção questão a questão abaixo: sua resposta × gabarito.
                    {activeExam.id === SIMULADO_FGV2024_ID &&
                      ' Comentário completo disponível para Q1–Q10 na Prova Comentada; Q11–Q70 em produção.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {(['todas', 'erros'] as const).map((f) => (
                      <button
                        key={f}
                        onClick={() => setResultFilter(f)}
                        className={`text-[11px] font-bold px-3 py-1.5 rounded-full border transition-all ${
                          resultFilter === f
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {f === 'todas' ? 'Todas as questões' : 'Só os erros'}
                      </button>
                    ))}
                    <select
                      value={resultDiscipline}
                      onChange={(e) => setResultDiscipline(e.target.value)}
                      className="max-w-full text-[11px] font-bold px-3 py-1.5 rounded-full border bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                      aria-label="Filtrar correção por disciplina"
                    >
                      <option value="todas">Todas as disciplinas</option>
                      {Object.keys(resultByDiscipline).map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
              {examSubmitted && visibleQuestions.length === 0 && (
                <p className="text-xs text-center text-slate-600 dark:text-slate-400 py-4">
                  Nenhuma questão neste filtro.
                </p>
              )}
              {visibleQuestions.map(({ q, idx }) => {
                const selectedOption = userAnswers[q.id];
                const isAnulada = !!q.anulada || q.respostaCorreta === null || q.respostaCorreta === undefined;
                const isCorrect = !isAnulada && selectedOption === q.respostaCorreta;

                return (
                  <div
                    key={q.id}
                    className={`p-5 bg-slate-50 dark:bg-slate-950 border rounded-2xl space-y-3 ${
                      isAnulada
                        ? 'border-amber-500/70 dark:border-amber-500/70'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-950 px-2.5 py-1 rounded-lg">
                        Q{idx + 1} • {q.materia || 'Geral'}
                      </span>
                      {isAnulada && (
                        <span className="text-[11px] font-extrabold uppercase tracking-wide text-amber-900 dark:text-amber-200 bg-amber-300 dark:bg-amber-500/25 border border-amber-500 dark:border-amber-400/70 px-2.5 py-1 rounded-full flex items-center gap-1">
                          <HelpCircle className="w-4 h-4" />
                          Questão anulada — ponto para todos, fora da correção
                        </span>
                      )}
                      {examSubmitted && !isAnulada && (
                        <div>
                          {isCorrect ? (
                            <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                              <CheckCircle2 className="w-4 h-4" /> Correta
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-rose-400 flex items-center gap-1">
                              <XCircle className="w-4 h-4" /> Incorreta
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200 leading-relaxed">
                      {q.enunciado}
                    </p>

                    {(FGV_IMAGENS[q.id] || q.imagem) && (
                      <figure className="mx-auto w-full max-w-md">
                        <img
                          src={(FGV_IMAGENS[q.id] || q.imagem)!.src}
                          alt={(FGV_IMAGENS[q.id] || q.imagem)!.alt}
                          loading="eager"
                          className="mx-auto h-auto w-auto max-w-full rounded-xl border border-slate-200 bg-white object-contain dark:border-slate-700"
                        />
                        {(FGV_IMAGENS[q.id] || q.imagem)!.legenda && (
                          <figcaption className="mt-1.5 text-center text-[11px] text-slate-500 dark:text-slate-400">
                            {(FGV_IMAGENS[q.id] || q.imagem)!.legenda}
                          </figcaption>
                        )}
                      </figure>
                    )}

                    {isAnulada && (
                      <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 rounded-xl px-3 py-2">
                        Questão anulada{examSubmitted ? ' na correção' : ''}: você não precisa responder — ela não entra na pontuação.
                      </p>
                    )}

                    <div className="space-y-2 pt-1">
                      {q.opcoes.map((opt, optIdx) => {
                        let optStyle = 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300';
                        if (selectedOption === optIdx) {
                          optStyle = 'bg-indigo-950 border-indigo-600 text-slate-800 dark:text-white font-semibold';
                        }

                        if (examSubmitted && !isAnulada) {
                          if (optIdx === q.respostaCorreta) {
                            optStyle = 'bg-emerald-950/80 border-emerald-600 text-emerald-200 font-bold';
                          } else if (selectedOption === optIdx && !isCorrect) {
                            optStyle = 'bg-rose-950/80 border-rose-600 text-rose-200 line-through';
                          }
                        }

                        return (
                          <div
                            key={optIdx}
                            onClick={() => {
                              if (!isAnulada) handleSelectAnswer(q.id, optIdx);
                            }}
                            aria-disabled={isAnulada}
                            title={isAnulada ? 'Questão anulada: resposta não exigida' : undefined}
                            className={`p-3 rounded-xl border text-xs transition-all flex items-center gap-3 ${optStyle} ${
                              isAnulada ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                            }`}
                          >
                            <span className="w-5 h-5 rounded-full border border-slate-300 dark:border-slate-700 flex items-center justify-center font-mono font-bold text-[10px] shrink-0">
                              {String.fromCharCode(65 + optIdx)}
                            </span>
                            <span>{opt}</span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Explanation */}
                    {examSubmitted && (
                      <div className="mt-3 p-3 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-300 space-y-1">
                        <span className="font-bold text-indigo-300 flex items-center gap-1">
                          <BookOpen className="w-3.5 h-3.5" /> {isAnulada ? 'Questão anulada — ponto para todos, fora da correção:' : 'Gabarito Comentado:'}
                        </span>
                        {!isAnulada && (
                          <p className="text-slate-700 dark:text-slate-300">
                            Sua resposta:{' '}
                            <strong>
                              {selectedOption !== undefined
                                ? `alternativa ${String.fromCharCode(65 + selectedOption)}`
                                : 'sem resposta'}
                            </strong>
                            {' • '}Gabarito:{' '}
                            <strong>alternativa {String.fromCharCode(65 + (q.respostaCorreta as number))}</strong>
                          </p>
                        )}
                        <MarkdownText text={q.explicacao} className="text-slate-600 dark:text-slate-400" />
                        {activeExam.id === SIMULADO_FGV2024_ID && !isAnulada && (
                          idx < 10 ? (
                            onOpenProvaComentada && (
                              <button
                                onClick={() => {
                                  setActiveExam(null);
                                  onOpenProvaComentada();
                                }}
                                className="mt-1 inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] px-3 py-1.5 rounded-full transition-all"
                              >
                                <BookOpen className="w-3.5 h-3.5" />
                                Comentário completo na Prova Comentada (Q1–Q10)
                              </button>
                            )
                          ) : (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Comentário completo em produção — por enquanto, vale o gabarito oficial acima.
                            </p>
                          )
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-4">
              {examSubmitted ? (
                <div className="flex items-center gap-3">
                  <span className="text-lg font-bold text-slate-800 dark:text-white">
                    {examScore !== null ? (
                      <>Pontuação: <span className="text-cyan-400 font-mono">{examScore}%</span></>
                    ) : (
                      'Sem questões corrigíveis (todas anuladas/sem gabarito)'
                    )}
                  </span>
                </div>
              ) : (
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  {activeAnswered} de {activeCorrigiveis.length} respondidas
                  {activeAnuladas > 0 &&
                    ` • ${activeAnuladas} anulada(s) sem resposta exigida`}
                </span>
              )}

              {!examSubmitted ? (
                <button
                  onClick={handleSubmitExam}
                  disabled={activeCorrigiveis.length > 0 && activeAnswered === 0}
                  className="bg-indigo-600 dark:bg-indigo-600 hover:bg-indigo-500 dark:hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-xs px-6 py-2.5 rounded-xl shadow-lg transition-all"
                >
                  Finalizar e Corrigir Prova
                </button>
              ) : (
                <button
                  onClick={() => setActiveExam(null)}
                  className="bg-slate-200 dark:bg-slate-800 hover:bg-indigo-600 dark:bg-slate-700 text-white font-bold text-xs px-6 py-2.5 rounded-xl transition-all"
                >
                  Fechar Gabarito
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* AI Simulado Generator Modal */}
      {showAiModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-2 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-300" />
              Gerar Simulado Inédito com IA
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mb-4">
              O Gemini criará questões com 4 alternativas e fundamentação jurídica comentada.
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-300 mb-1">
                  Disciplina / Assunto *
                </label>
                <input
                  type="text"
                  value={aiMateria}
                  onChange={(e) => setAiMateria(e.target.value)}
                  placeholder="Ex: Direito Penal, CTB, Crase..."
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-300 mb-1">
                  Quantidade de Questões
                </label>
                <input
                  type="number"
                  min="3"
                  max="10"
                  value={aiNumQuestions}
                  onChange={(e) => setAiNumQuestions(Number(e.target.value))}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-white"
                />
              </div>

              {aiError && (
                <div className="p-3 bg-rose-950/80 border border-rose-800 text-rose-300 text-xs rounded-xl space-y-2">
                  <p>{aiError}</p>
                  {showLocalBankOffer && localBankQuestions && (
                    <button
                      type="button"
                      onClick={handleUseLocalBank}
                      className="w-full bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs px-4 py-2 rounded-xl transition-all"
                    >
                      Usar banco local de exemplo de {aiMateria.trim()} ({Math.min(localBankQuestions.length, aiNumQuestions)}Q, não é IA)
                    </button>
                  )}
                  {!localBankQuestions && (
                    <p className="text-rose-200/80">
                      Não há banco local de exemplo para "{aiMateria.trim()}" — nenhuma questão de outra matéria será substituída.
                    </p>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  onClick={() => setShowAiModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white"
                >
                  Cancelar
                </button>
                <button
                  disabled={loadingAi || !aiMateria.trim()}
                  onClick={handleGenerateAiExam}
                  className="flex items-center gap-2 bg-indigo-600 dark:bg-indigo-600 hover:bg-indigo-500 dark:hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-xs px-5 py-2.5 rounded-xl shadow-lg transition-all"
                >
                  {loadingAi ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Gerando Questões...</span>
                    </>
                  ) : (
                    <span>Elaborar Simulado</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
