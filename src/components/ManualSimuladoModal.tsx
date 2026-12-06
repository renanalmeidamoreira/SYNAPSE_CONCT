import React, { useMemo, useState } from 'react';
import { extractTextFromPDF, parseGabarito } from '../utils/pdfParser';
import { X, Upload, FileText, CheckCircle2, AlertTriangle } from 'lucide-react';
import { SimuladoItem, ExamQuestion } from '../types';

interface Props {
  onClose: () => void;
  onSave: (sim: SimuladoItem) => void;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

/**
 * Simulado manual (caderno de prova + gabarito).
 * Fase 0: IDs únicos, gabarito revisável questão a questão e NUNCA resposta
 * inventada — sem gabarito = questão anulada/sem resposta, explícito.
 */
export const ManualSimuladoModal: React.FC<Props> = ({ onClose, onSave }) => {
  const [title, setTitle] = useState('');
  const [numQuestions, setNumQuestions] = useState(10);
  const [gabaritoFile, setGabaritoFile] = useState<File | null>(null);
  // Revisão manual: número da questão -> índice da alternativa ou null (sem gabarito)
  const [answers, setAnswers] = useState<Record<number, number | null>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [readingPdf, setReadingPdf] = useState(false);

  const total = Math.min(200, Math.max(1, Math.floor(numQuestions) || 1));
  const withAnswer = useMemo(
    () =>
      Array.from({ length: total }, (_, i) => i + 1).filter(
        (q) => answers[q] !== null && answers[q] !== undefined
      ).length,
    [answers, total]
  );
  const withoutAnswer = total - withAnswer;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setGabaritoFile(file);
    setError('');
    setNotice('');
    setReadingPdf(true);
    try {
      const text = await extractTextFromPDF(file);
      const parsed = parseGabarito(text);
      const found = Object.keys(parsed).length;
      if (found === 0) {
        setError(
          `O PDF "${file.name}" foi lido, mas nenhum gabarito no formato "1 - A" foi encontrado. ` +
            'Nada foi preenchido automaticamente: revise/preencha manualmente abaixo ou deixe sem gabarito (questões anuladas).'
        );
        return;
      }
      setAnswers((prev) => ({ ...prev, ...parsed }));
      const maxQ = Math.max(...Object.keys(parsed).map(Number));
      if (maxQ > total) setNumQuestions(Math.min(200, maxQ));
      setNotice(
        `${found} resposta(s) lidas do PDF. Confira e corrija na revisão abaixo antes de criar — a leitura automática pode errar.`
      );
    } catch (err: any) {
      setError(err?.message || 'Erro ao ler o PDF do gabarito. Nada foi preenchido.');
    } finally {
      setReadingPdf(false);
    }
  };

  const handleCreate = () => {
    const stamp = Date.now();
    const suffix = Math.random().toString(36).slice(2, 8);
    const simId = `sim-manual-${stamp}-${suffix}`;
    const questoes: ExamQuestion[] = Array.from({ length: total }, (_, idx) => {
      const i = idx + 1;
      const answer = answers[i];
      const hasAnswer = answer !== null && answer !== undefined;
      return {
        id: `${simId}-q${i}`,
        materia: 'Geral',
        enunciado: `Questão ${i} — enunciado no caderno de prova (não importado pelo SYNAPSE).`,
        opcoes: [...LETTERS],
        respostaCorreta: hasAnswer ? answer : null,
        anulada: !hasAnswer,
        explicacao: hasAnswer
          ? 'Gabarito informado e revisado manualmente na criação do simulado.'
          : 'Sem gabarito informado: questão anulada/sem resposta. Não entra na correção.',
      };
    });

    onSave({
      id: simId,
      title: title.trim() || 'Simulado Manual',
      dataCriacao: new Date().toISOString().split('T')[0],
      status: 'pending',
      source: 'manual',
      totalQuestions: withAnswer,
      questoes,
    });
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="bg-slate-50 dark:bg-slate-900 w-full max-w-lg rounded-2xl p-6 relative shadow-xl max-h-[90vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
          aria-label="Fechar"
        >
          <X size={20} />
        </button>
        <h2 className="text-xl font-bold text-slate-800 dark:text-white mb-1">Novo Simulado Manual</h2>
        <p className="text-xs text-slate-600 dark:text-slate-400 mb-4">
          Para responder com o caderno de prova ao lado. O SYNAPSE não importa os enunciados nem
          inventa gabarito: questão sem resposta informada fica anulada e fora da correção.
        </p>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-300 mb-1">
              Título da Prova
            </label>
            <input
              className="w-full bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2 text-slate-900 dark:text-white"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Prova VUNESP 2023"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-300 mb-1">
              Número de Questões
            </label>
            <input
              type="number"
              min={1}
              max={200}
              className="w-full bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2 text-slate-900 dark:text-white"
              value={numQuestions}
              onChange={(e) => setNumQuestions(parseInt(e.target.value, 10) || 1)}
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-300 mb-1">
              PDF do Gabarito (Opcional)
            </label>
            <label className="w-full flex items-center justify-center gap-2 border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/50 rounded-xl px-4 py-4 cursor-pointer hover:border-indigo-500 transition-colors">
              <Upload size={20} className="text-slate-500" />
              <span className="text-sm text-slate-600 dark:text-slate-400">
                {readingPdf ? 'Lendo PDF…' : 'Selecionar arquivo PDF'}
              </span>
              <input type="file" accept="application/pdf" className="hidden" onChange={handleFileUpload} />
            </label>
            {gabaritoFile && (
              <div className="mt-2 flex items-center gap-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-3 py-2 rounded-lg text-xs">
                <FileText size={16} />
                <span className="truncate">{gabaritoFile.name}</span>
              </div>
            )}
            {notice && (
              <div className="mt-2 flex items-start gap-2 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 px-3 py-2 rounded-lg text-xs">
                <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}
            {error && (
              <div className="mt-2 flex items-start gap-2 bg-rose-100 dark:bg-rose-900/30 text-rose-800 dark:text-rose-300 px-3 py-2 rounded-lg text-xs">
                <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-300">
                Revisar gabarito
              </label>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {withAnswer} com gabarito · {withoutAnswer} anulada(s)/sem resposta
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
              {Array.from({ length: total }, (_, idx) => idx + 1).map((q) => (
                <label
                  key={q}
                  className="flex items-center justify-between gap-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs"
                >
                  <span className="font-bold text-slate-700 dark:text-slate-300">Q{q}</span>
                  <select
                    value={answers[q] === null || answers[q] === undefined ? '' : String(answers[q])}
                    onChange={(e) =>
                      setAnswers((prev) => ({
                        ...prev,
                        [q]: e.target.value === '' ? null : Number(e.target.value),
                      }))
                    }
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-md px-1.5 py-1 text-xs text-slate-800 dark:text-white"
                    aria-label={`Gabarito da questão ${q}`}
                  >
                    <option value="">Sem gabarito</option>
                    {LETTERS.map((letter, i) => (
                      <option key={letter} value={i}>
                        {letter}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            {withoutAnswer > 0 && (
              <p className="mt-2 text-[11px] text-amber-700 dark:text-amber-400">
                {withoutAnswer} questão(ões) sem gabarito serão marcadas como anuladas e não contarão
                na nota. Nenhuma resposta será inventada.
              </p>
            )}
          </div>
        </div>

        <button
          onClick={handleCreate}
          className="mt-6 w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl transition-colors"
        >
          Criar Simulado
        </button>
      </div>
    </div>
  );
};
