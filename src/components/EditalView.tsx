import React, { useState } from 'react';
import { CourseData, QuestionStructure, SimuladoItem, TafConfig } from '../types';
import {
  buildEditalExtractionPrompt,
  parseEditalExtraction,
  pesoRelativoPercentual,
  formatTafValue,
} from '../utils/editalExtraction';
import { callGeminiAPI } from '../utils/gemini';
import { extractTextFromPDF } from '../utils/pdfParser';
import { MarkdownText } from './MarkdownText';
import { StudyCreationActions, type StudyCreationContext, type StudyCreationKind } from './StationCreationSystem';
import {
  FileText,
  Calculator,
  Award,
  Briefcase,
  Sparkles,
  Plus,
  Trash2,
  CheckCircle2,
  ListChecks,
  Bot,
  Loader2,
  Info,
  Upload,
  Activity,
} from 'lucide-react';

interface EditalViewProps {
  course: CourseData;
  simulados?: SimuladoItem[];
  onUpdateCourse: (updated: CourseData) => void;
  onCreateFromStudy?: (kind: StudyCreationKind, context: StudyCreationContext) => void;
}

export const EditalView: React.FC<EditalViewProps> = ({ course, simulados = [], onUpdateCourse, onCreateFromStudy }) => {
  const [showAiModal, setShowAiModal] = useState(false);
  const [rawText, setRawText] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState('');
  const [pendingQuestoes, setPendingQuestoes] = useState<QuestionStructure[] | null>(null);
  const [pendingTaf, setPendingTaf] = useState<TafConfig | null>(null);
  const [pendingAvisos, setPendingAvisos] = useState<string[]>([]);
  const [pendingTotal, setPendingTotal] = useState<number | null>(null);
  const [extractedPreview, setExtractedPreview] = useState('');
  const [extractedSource, setExtractedSource] = useState('');

  // Local state for editing subjects
  const [showAddSubject, setShowAddSubject] = useState(false);
  const [newMateria, setNewMateria] = useState('');
  const [newQuestoes, setNewQuestoes] = useState(10);
  const [newPeso, setNewPeso] = useState(1.0);

  const questionsList = course.questoes || [];

  const totalPoints = questionsList.reduce(
    (acc, item) => acc + (item.questoes || 0) * (item.peso || 1),
    0
  );

  const structureTotalQuestions = questionsList.reduce(
    (acc, item) => acc + (item.questoes || 0),
    0
  );

  // Questões reais já cadastradas nos simulados da estação. Sem estrutura
  // de edital importada, o total exibido vem daqui — nunca fica 0 havendo
  // simulado com questões (ex.: simulado FGV 2024 com 70).
  const simuladoTotalQuestions = simulados.reduce(
    (acc, sim) => acc + (sim.questoes?.length || 0),
    0
  );

  const totalQuestions =
    structureTotalQuestions > 0 ? structureTotalQuestions : simuladoTotalQuestions;
  const totalQuestionsFromSimulados =
    structureTotalQuestions === 0 && simuladoTotalQuestions > 0;

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMateria.trim()) return;

    const newItem: QuestionStructure = {
      id: `q-${Date.now()}`,
      materia: newMateria.trim(),
      questoes: Number(newQuestoes) || 10,
      peso: Number(newPeso) || 1.0,
    };

    const updated = {
      ...course,
      questoes: [...questionsList, newItem],
    };

    onUpdateCourse(updated);
    setNewMateria('');
    setNewQuestoes(10);
    setNewPeso(1.0);
    setShowAddSubject(false);
  };

  const handleDeleteSubject = (id: string) => {
    const updated = {
      ...course,
      questoes: questionsList.filter((q) => q.id !== id),
    };
    onUpdateCourse(updated);
  };

  const closeAiModal = () => {
    setShowAiModal(false);
    setPdfFile(null);
    setRawText('');
    setAiError('');
    setPendingQuestoes(null);
    setPendingTaf(null);
    setPendingAvisos([]);
    setPendingTotal(null);
    setExtractedPreview('');
    setExtractedSource('');
  };

  const handleParseEditalAi = async () => {
    if (!rawText.trim() && !pdfFile) return;
    setLoadingAi(true);
    setAiError('');
    setPendingQuestoes(null);
    setPendingTaf(null);
    setPendingAvisos([]);
    setPendingTotal(null);

    try {
      // PDF do edital: extrai o texto de verdade antes de chamar a IA.
      let sourceText = rawText.trim();
      let sourceName = 'texto colado';
      if (pdfFile) {
        sourceText = await extractTextFromPDF(pdfFile);
        sourceName = pdfFile.name;
      }
      if (!sourceText.trim()) {
        throw new Error('Edital não lido: nenhum texto foi extraído. Nada foi alterado.');
      }
      setExtractedSource(sourceName);
      setExtractedPreview(sourceText.slice(0, 1200));

      const result = await callGeminiAPI(
        buildEditalExtractionPrompt(sourceText),
        'Você é um especialista em análise de edital de concursos públicos. Retorne apenas JSON válido conforme instruído, sem fundir disciplinas e sem inventar peso, questão ou teste do TAF.'
      );
      const extraction = parseEditalExtraction(result);
      const valid = extraction.questoes;

      // Prévia: nada é salvo até o estudante confirmar substituir ou mesclar.
      setPendingQuestoes(valid);
      setPendingTaf(extraction.taf);
      setPendingAvisos(extraction.avisos);
      setPendingTotal(extraction.totalQuestoesDeclarado);
    } catch (err: any) {
      setAiError(err?.message || 'Erro ao processar edital. Nada foi alterado.');
    } finally {
      setLoadingAi(false);
    }
  };

  const confirmPendingQuestoes = (mode: 'replace' | 'merge') => {
    if (!pendingQuestoes) return;
    const cleaned = pendingQuestoes
      .map((q) => ({ ...q, materia: q.materia.trim() }))
      .filter((q) => q.materia && q.questoes > 0 && q.peso > 0);
    if (cleaned.length === 0) {
      setAiError('Complete nome e questões de ao menos uma disciplina antes de confirmar. Nada foi salvo.');
      return;
    }
    const tafClean: TafConfig | undefined =
      pendingTaf?.hasTaf && pendingTaf.tests.some((t) => t.nome.trim())
        ? {
            hasTaf: true,
            tests: pendingTaf.tests
              .filter((t) => t.nome.trim())
              .map((t) => ({ ...t, nome: t.nome.trim() })),
          }
        : undefined;
    if (mode === 'replace') {
      onUpdateCourse({ ...course, questoes: cleaned, taf: tafClean });
    } else {
      const existingNames = new Set(questionsList.map((q) => q.materia.trim().toLowerCase()));
      const additions = cleaned.filter(
        (q) => !existingNames.has(q.materia.trim().toLowerCase())
      );
      onUpdateCourse({
        ...course,
        questoes: [...questionsList, ...additions],
        taf: tafClean ?? course.taf,
      });
    }
    closeAiModal();
  };

  const hasEditalData = course.resumoIA || course.banca || course.vagas || course.remuneracao || (course.questoes && course.questoes.length > 0) || (course.etapas && course.etapas.length > 0);

  if (!hasEditalData && !showAiModal) {
    return (
      <div className="syn-empty flex flex-col items-center justify-center px-4 py-16 text-center animate-in fade-in duration-300 sm:py-20">
        <div className="w-16 h-16 bg-slate-100 dark:bg-slate-900 rounded-full flex items-center justify-center mb-4">
          <FileText className="w-8 h-8 text-indigo-600 dark:text-indigo-400" />
        </div>
        <h3 className="text-xl font-bold text-slate-800 dark:text-white mb-2">Edital não importado</h3>
        <p className="text-sm text-slate-600 dark:text-slate-400 mb-6 max-w-sm">
          Você não importou nenhum edital para esta estação. Importe um edital (PDF) ou adicione os dados manualmente para gerar o resumo estruturado e a tabela de disciplinas.
        </p>
        <button
          onClick={() => setShowAiModal(true)}
          className="flex items-center gap-2 bg-indigo-600 dark:bg-indigo-600 hover:bg-indigo-500 dark:hover:bg-indigo-500 text-white font-bold px-6 py-3 rounded-xl transition-all shadow-lg shadow-indigo-500/20"
        >
          <Sparkles className="w-5 h-5 text-amber-300" />
          <span>Extrair Edital (PDF ou texto) com IA</span>
        </button>
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-6 animate-in fade-in duration-300 sm:space-y-8">
      
      {/* Resumo IA */}
      {course.resumoIA && (
        <div className="bg-gradient-to-br from-slate-100 to-slate-50 dark:from-indigo-950/40 dark:to-slate-900 border border-slate-300 dark:border-indigo-500/30 rounded-3xl p-6 md:p-8 relative overflow-hidden">
          <div className="absolute top-0 right-0 p-6 opacity-10">
            <Bot className="w-32 h-32 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="relative z-10">
            <h3 className="text-xl font-bold text-slate-800 dark:text-white mb-4 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              Resumo salvo do Edital (confira no edital oficial)
            </h3>
            <MarkdownText text={course.resumoIA} className="text-slate-800 dark:text-slate-300" />
          </div>
        </div>
      )}

      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-950 border border-indigo-800/60 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="truncate">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider block">
              Banca
            </span>
            <span className="text-sm font-bold text-slate-800 dark:text-white truncate block">
              {course.banca || 'Não informada'}
            </span>
          </div>
        </div>

        <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-950 border border-emerald-800/60 flex items-center justify-center shrink-0">
            <Briefcase className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="truncate">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider block">
              Vagas & Remuneração
            </span>
            <span className="text-sm font-bold text-slate-800 dark:text-white truncate block">
              {course.vagas || 'A definir'}
            </span>
          </div>
        </div>

        <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-950 border border-cyan-800/60 flex items-center justify-center shrink-0">
            <ListChecks className="w-5 h-5 text-cyan-400" />
          </div>
          <div className="truncate">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider block">
              Total de Questões
            </span>
            <span className="text-sm font-bold text-slate-800 dark:text-white font-mono truncate block">
              {totalQuestions} Questões
            </span>
            {simuladoTotalQuestions > 0 && (
              <span className="text-[10px] text-slate-600 dark:text-slate-400 truncate block">
                {totalQuestionsFromSimulados
                  ? 'nos simulados da estação'
                  : `${simuladoTotalQuestions} nos simulados da estação`}
              </span>
            )}
          </div>
        </div>

        <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-950 border border-amber-800/60 flex items-center justify-center shrink-0">
            <Calculator className="w-5 h-5 text-amber-400" />
          </div>
          <div className="truncate">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider block">
              Pontuação Máxima
            </span>
            <span className="text-sm font-bold text-slate-800 dark:text-white font-mono truncate block">
              {totalPoints.toFixed(1)} Pontos
            </span>
          </div>
        </div>
      </div>

      {/* Career & Exam Stages */}
      {((course.etapas && course.etapas.length > 0) || (course.carreira && course.carreira.length > 0)) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Etapas do Concurso */}
          {course.etapas && course.etapas.length > 0 && (
            <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6">
              <h3 className="text-base font-bold text-slate-800 dark:text-white mb-4 flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                Etapas do Concurso
              </h3>
              <div className="space-y-3">
                {course.etapas.map((etapa, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-800 dark:text-white">{etapa.nome}</span>
                      <span className="text-[10px] font-semibold text-indigo-300 bg-indigo-950 border border-indigo-800/60 px-2 py-0.5 rounded-full">
                        {etapa.caracter}
                      </span>
                    </div>
                    {etapa.detalhes && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{etapa.detalhes}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Plano de Carreira */}
          {course.carreira && course.carreira.length > 0 && (
            <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6">
              <h3 className="text-base font-bold text-slate-800 dark:text-white mb-4 flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-emerald-400" />
                Evolução na Carreira
              </h3>
              <div className="space-y-2.5">
                {course.carreira.map((nivel, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 rounded-2xl flex items-center gap-3 text-xs text-slate-800 dark:text-slate-200 font-medium"
                  >
                    <span className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-mono flex items-center justify-center font-bold text-[11px] shrink-0">
                      {idx + 1}
                    </span>
                    <span>{nivel}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Questions & Weights Table Section */}
      <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
              <Calculator className="w-5 h-5 text-cyan-400" />
              Pesos & Estrutura da Prova Objetiva
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Acompanhe a relevância e pontuação de cada disciplina no resultado final
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowAiModal(true)}
              className="flex items-center gap-1.5 bg-gradient-to-r from-indigo-600 to-cyan-500 hover:from-indigo-500 hover:to-cyan-400 text-slate-800 dark:text-white text-xs font-bold px-3.5 py-2 rounded-xl transition-all shadow-md shadow-indigo-500/20"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Importar com IA</span>
            </button>

            <button
              onClick={() => setShowAddSubject(true)}
              className="flex items-center gap-1 bg-slate-200 dark:bg-slate-800 hover:bg-indigo-600 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Adicionar Disciplina</span>
            </button>
          </div>
        </div>

        {/* Add Subject Form */}
        {showAddSubject && (
          <form onSubmit={handleAddSubject} className="mb-6 p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3 animate-in fade-in">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-300 mb-1">Disciplina</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Direito Penal"
                  value={newMateria}
                  onChange={(e) => setNewMateria(e.target.value)}
                  className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-300 mb-1">Nº Questões</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={newQuestoes}
                  onChange={(e) => setNewQuestoes(Number(e.target.value))}
                  className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-300 mb-1">Peso por Questão</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={newPeso}
                  onChange={(e) => setNewPeso(Number(e.target.value))}
                  className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-white"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddSubject(false)}
                className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-indigo-600 dark:bg-indigo-600 hover:bg-indigo-500 dark:hover:bg-indigo-500 text-white font-bold text-xs rounded-xl"
              >
                Salvar Disciplina
              </button>
            </div>
          </form>
        )}

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 uppercase font-semibold">
                <th className="py-3 px-4">Disciplina</th>
                <th className="py-3 px-4 text-center">Questões</th>
                <th className="py-3 px-4 text-center">Peso</th>
                <th className="py-3 px-4 text-center">Pontos Totais</th>
                <th className="py-3 px-4 text-center">Peso (% questões)</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium">
              {questionsList.map((item) => {
                const subTotal = (item.questoes || 0) * (item.peso || 1);
                const percent = pesoRelativoPercentual(item, questionsList).toFixed(1);

                return (
                  <tr key={item.id} className="hover:bg-slate-200 dark:bg-slate-800/40 transition-colors">
                    <td className="min-w-[180px] py-3.5 px-4 font-bold text-slate-800 dark:text-white">
                      <span className="block">{item.materia}</span>
                      {onCreateFromStudy && (
                        <span className="mt-2 block max-w-[260px]">
                          <StudyCreationActions
                            compact
                            context={{ discipline: item.materia }}
                            onCreate={onCreateFromStudy}
                          />
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono text-slate-800 dark:text-slate-300">
                      {item.questoes}
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono text-cyan-400">
                      {item.pesoDeclarado ? `${item.peso}x` : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono text-indigo-300 font-bold">
                      {subTotal.toFixed(1)} pts
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono text-emerald-400">
                      {percent}%
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => handleDeleteSubject(item.id)}
                        className="p-1 text-slate-500 dark:text-slate-500 hover:text-rose-400 transition-colors"
                        title="Remover disciplina"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* TAF do edital — seção própria, só testes extraídos/cadastrados */}
      <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6">
        <h3 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2 mb-1">
          <Activity className="w-5 h-5 text-rose-400" />
          TAF — Testes do Edital
        </h3>
        {course.taf?.hasTaf && course.taf.tests.length > 0 ? (
          <>
            <p className="text-xs text-slate-600 dark:text-slate-400 mb-4">
              Testes extraídos do edital e confirmados na prévia. Índice em branco não foi
              extraído — confira o número no edital antes de treinar por ele.
            </p>
            <ul className="space-y-2">
              {course.taf.tests.map((t) => (
                <li
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 rounded-2xl text-xs"
                >
                  <span className="font-bold text-slate-800 dark:text-white">{t.nome}</span>
                  <span className="font-mono text-slate-600 dark:text-slate-400">
                    {t.minM !== undefined ? `M: ${formatTafValue(t.minM, t.unidade || t.unit)}` : 'M: conferir no edital'}
                    {' · '}
                    {t.minF !== undefined ? `F: ${formatTafValue(t.minF, t.unidade || t.unit)}` : 'F: conferir no edital'}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Nenhum teste do TAF extraído para esta estação ainda. Importe o edital com IA e
            confirme os testes na prévia, ou cadastre manualmente na aba TAF — nenhum teste
            ou índice é inventado.
          </p>
        )}
      </div>

      {/* AI Edital Import Modal */}
      {showAiModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-50/80 dark:bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 md:p-8 max-w-2xl w-full shadow-2xl animate-in fade-in zoom-in-95 duration-200 overflow-y-auto max-h-[90vh]">
            <h3 className="text-xl font-bold text-slate-800 dark:text-white mb-2 flex items-center gap-2">
              <Sparkles className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
              Extração Completa de Edital com IA
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
              Envie o PDF do edital ou cole o texto. A IA propõe disciplinas (uma linha por disciplina, sem juntar matérias), questões, peso só se declarado e os testes do TAF em seção própria. Você confere e edita a prévia antes de salvar — nada é inventado.
            </p>

            <div className="mb-6 bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-6 text-center">
                <Upload className="w-8 h-8 text-indigo-600 dark:text-indigo-400 mx-auto mb-3" />
                <h4 className="text-sm font-bold text-slate-800 dark:text-white mb-1">Importar PDF do Edital</h4>
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => {
                     if (e.target.files && e.target.files.length > 0) {
                       setPdfFile(e.target.files[0]);
                       setRawText('');
                     }
                  }}
                  className="hidden"
                  id="edital-upload-modal"
                />
                <label
                  htmlFor="edital-upload-modal"
                  className="inline-flex items-center gap-2 cursor-pointer bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 px-4 py-2 rounded-xl text-xs font-bold transition-all border border-transparent"
                >
                  Selecionar Arquivo PDF
                </label>
                {pdfFile && (
                  <div className="mt-3 text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-1">
                    <FileText className="w-3.5 h-3.5" /> {pdfFile.name}
                  </div>
                )}
            </div>

            <div className="flex items-center justify-center gap-4 mb-6">
               <div className="h-px bg-slate-300 dark:bg-slate-800 flex-1"></div>
               <span className="text-xs text-slate-500 font-semibold uppercase">OU COLE O TEXTO</span>
               <div className="h-px bg-slate-300 dark:bg-slate-800 flex-1"></div>
            </div>

            <textarea
              placeholder="Cole o texto do conteúdo programático aqui..."
              value={rawText}
              onChange={(e) => {
                 setRawText(e.target.value);
                 if (e.target.value) setPdfFile(null);
              }}
              className="w-full h-32 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-sm text-slate-800 dark:text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none mb-4"
            />
            
            {aiError && (
              <div className="mb-4 p-3 bg-rose-50 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 text-xs rounded-xl">
                {aiError}
              </div>
            )}

            {extractedPreview && (
              <div className="mb-4 p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl">
                <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Texto extraído de: {extractedSource} (prévia)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-pre-wrap max-h-28 overflow-y-auto">
                  {extractedPreview}
                </p>
              </div>
            )}

            {pendingQuestoes && (
              <div className="mb-4 p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 rounded-xl">
                <h4 className="text-sm font-bold text-emerald-800 dark:text-emerald-400 mb-1">
                  Prévia editável — {pendingQuestoes.length} disciplina(s)
                  {pendingTotal !== null ? ` · total declarado no edital: ${pendingTotal} questões` : ''}
                  {` · soma na prévia: ${pendingQuestoes.reduce((a, q) => a + (q.questoes || 0), 0)}`}
                </h4>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-500 mb-2">
                  Nada foi salvo ainda. Confira linha a linha contra a tabela do edital: uma linha por
                  disciplina, sem juntar matérias. Peso só aparece se o edital declarar; o peso de cada
                  disciplina na prova é o percentual de questões. Edite, adicione ou remova antes de confirmar.
                </p>
                {pendingAvisos.length > 0 && (
                  <ul className="mb-3 space-y-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                    {pendingAvisos.map((a, i) => (
                      <li key={i}>⚠ {a}</li>
                    ))}
                  </ul>
                )}
                <div className="space-y-2 max-h-72 overflow-y-auto mb-3 pr-1">
                  {pendingQuestoes.map((q) => (
                    <div key={q.id} className="grid grid-cols-[1fr_64px_64px_auto] items-center gap-2">
                      <input
                        value={q.materia}
                        onChange={(e) =>
                          setPendingQuestoes((prev) =>
                            (prev || []).map((x) => (x.id === q.id ? { ...x, materia: e.target.value } : x))
                          )
                        }
                        className="min-w-0 bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-900 rounded-lg px-2 py-1.5 text-xs text-slate-800 dark:text-white"
                        aria-label="Disciplina"
                      />
                      <input
                        type="number"
                        min="0"
                        value={q.questoes || ''}
                        placeholder="Questões"
                        onChange={(e) =>
                          setPendingQuestoes((prev) =>
                            (prev || []).map((x) =>
                              x.id === q.id ? { ...x, questoes: Number(e.target.value) || 0 } : x
                            )
                          )
                        }
                        className="bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-900 rounded-lg px-2 py-1.5 text-xs text-slate-800 dark:text-white"
                        aria-label="Questões"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        value={q.pesoDeclarado ? q.peso : ''}
                        placeholder="Peso"
                        title="Só preencha se o edital declarar pontos por questão"
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setPendingQuestoes((prev) =>
                            (prev || []).map((x) =>
                              x.id === q.id
                                ? { ...x, peso: v > 0 ? v : 1, pesoDeclarado: v > 0 }
                                : x
                            )
                          );
                        }}
                        className="bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-900 rounded-lg px-2 py-1.5 text-xs text-slate-800 dark:text-white"
                        aria-label="Peso declarado por questão"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPendingQuestoes((prev) => (prev || []).filter((x) => x.id !== q.id))
                        }
                        className="p-1.5 text-slate-500 hover:text-rose-400"
                        title="Remover linha"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setPendingQuestoes((prev) => [
                      ...(prev || []),
                      { id: `manual-q-${Date.now()}`, materia: '', questoes: 0, peso: 1, pesoDeclarado: false },
                    ])
                  }
                  className="mb-3 inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Adicionar disciplina que faltou
                </button>

                <div className="mb-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 p-3">
                  <h5 className="text-xs font-bold text-emerald-800 dark:text-emerald-400 mb-1">
                    TAF do edital {pendingTaf?.hasTaf ? `— ${pendingTaf.tests.length} teste(s)` : '— não extraído'}
                  </h5>
                  {pendingTaf?.hasTaf ? (
                    <div className="space-y-2">
                      {pendingTaf.tests.map((t) => (
                        <div key={t.id} className="grid grid-cols-[1fr_72px_72px_auto] items-center gap-2">
                          <input
                            value={t.nome}
                            onChange={(e) =>
                              setPendingTaf((prev) =>
                                prev
                                  ? { ...prev, tests: prev.tests.map((x) => (x.id === t.id ? { ...x, nome: e.target.value } : x)) }
                                  : prev
                              )
                            }
                            className="min-w-0 bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-900 rounded-lg px-2 py-1.5 text-xs text-slate-800 dark:text-white"
                            aria-label="Teste do TAF"
                          />
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={t.minM ?? ''}
                            placeholder="Índice M"
                            onChange={(e) =>
                              setPendingTaf((prev) =>
                                prev
                                  ? { ...prev, tests: prev.tests.map((x) => (x.id === t.id ? { ...x, minM: e.target.value === '' ? undefined : Number(e.target.value) } : x)) }
                                  : prev
                              )
                            }
                            className="bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-900 rounded-lg px-2 py-1.5 text-xs text-slate-800 dark:text-white"
                            aria-label="Índice masculino do edital"
                          />
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={t.minF ?? ''}
                            placeholder="Índice F"
                            onChange={(e) =>
                              setPendingTaf((prev) =>
                                prev
                                  ? { ...prev, tests: prev.tests.map((x) => (x.id === t.id ? { ...x, minF: e.target.value === '' ? undefined : Number(e.target.value) } : x)) }
                                  : prev
                              )
                            }
                            className="bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-900 rounded-lg px-2 py-1.5 text-xs text-slate-800 dark:text-white"
                            aria-label="Índice feminino do edital"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setPendingTaf((prev) =>
                                prev ? { ...prev, tests: prev.tests.filter((x) => x.id !== t.id) } : prev
                              )
                            }
                            className="p-1.5 text-slate-500 hover:text-rose-400"
                            title="Remover teste"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-500">
                        Índices em branco = não extraídos; complete somente com os números do edital.
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-500">
                      Nenhum teste do TAF foi extraído deste texto e nenhum foi inventado. Se o edital
                      tiver TAF, cadastre os testes manualmente na aba TAF.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => confirmPendingQuestoes('merge')}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-4 py-2 rounded-xl transition-all"
                  >
                    Confirmar e mesclar
                  </button>
                  <button
                    type="button"
                    onClick={() => confirmPendingQuestoes('replace')}
                    className="bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs px-4 py-2 rounded-xl transition-all"
                  >
                    Confirmar e substituir
                  </button>
                  <button
                    type="button"
                    onClick={() => { setPendingQuestoes(null); setPendingTaf(null); setPendingAvisos([]); }}
                    className="text-xs font-semibold text-slate-600 dark:text-slate-400 px-3 py-2"
                  >
                    Descartar prévia
                  </button>
                </div>
              </div>
            )}            
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={closeAiModal}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-200 dark:bg-slate-800 transition-all"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={loadingAi || (!rawText.trim() && !pdfFile)}
                onClick={handleParseEditalAi}
                className="flex items-center gap-2 bg-indigo-600 dark:bg-indigo-600 hover:bg-indigo-500 dark:hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-xs px-5 py-2.5 rounded-xl shadow-lg transition-all"
              >
                {loadingAi ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Analisando...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    <span>Extrair Edital</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
