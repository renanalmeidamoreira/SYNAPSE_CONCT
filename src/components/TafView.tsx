import React, { useState } from 'react';
import { CourseData, TafGender, TafTestConfig } from '../types';
import { Activity, CheckCircle2, XCircle, HelpCircle } from 'lucide-react';
import { formatTafValue } from '../utils/editalExtraction';

type MarkStatus = 'APTO' | 'INAPTO' | 'SEM MARCA' | 'SEM ÍNDICE';

/**
 * TAF da estação: somente testes extraídos do edital e confirmados na
 * prévia (ou cadastrados manualmente). Sem teste/índice do edital,
 * nada é inventado — sem metas de exemplo.
 */
export const TafView: React.FC<{ course?: CourseData }> = ({ course }) => {
  const [gender, setGender] = useState<TafGender>('M');
  const [marks, setMarks] = useState<Record<string, number | null>>({});
  const tests: TafTestConfig[] = course?.taf?.hasTaf ? course.taf.tests : [];

  const statusOf = (test: TafTestConfig): MarkStatus => {
    const limit = gender === 'M' ? test.minM : test.minF;
    if (limit === undefined) return 'SEM ÍNDICE';
    const value = marks[test.id];
    if (value === null || value === undefined) return 'SEM MARCA';
    return test.higherIsBetter ? (value >= limit ? 'APTO' : 'INAPTO') : value <= limit ? 'APTO' : 'INAPTO';
  };

  const statuses = tests.map(statusOf);
  const allFilled = tests.length > 0 && statuses.every((s) => s === 'APTO' || s === 'INAPTO');
  const isOverallApto = allFilled && statuses.every((s) => s === 'APTO');

  const statusClass = (status: MarkStatus) =>
    status === 'APTO'
      ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
      : status === 'INAPTO'
        ? 'bg-rose-950 text-rose-400 border border-rose-800'
        : 'bg-slate-800 text-slate-300 border border-slate-700';

  const parseMark = (raw: string): number | null => {
    if (raw.trim() === '') return null;
    const n = Number(raw.replace(',', '.'));
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  if (tests.length === 0) {
    return (
      <div className="space-y-6 animate-in fade-in duration-300 max-w-4xl mx-auto">
        <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-3xl">
          <h3 className="text-xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            TAF (Teste de Aptidão Física)
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
            Nenhum teste do TAF foi extraído do edital desta estação ainda. Importe o edital
            na aba Edital Verticalizado e confirme os testes na prévia editável. Nenhum teste
            ou índice é inventado aqui.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-3xl">
        <div>
          <h3 className="text-xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Simulador de TAF — testes do edital
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Informe suas marcas reais. Índices exibidos são os extraídos do edital e
            confirmados na prévia; teste sem índice precisa ser conferido no edital.
          </p>
        </div>
        <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-950 p-1 rounded-2xl border border-slate-200 dark:border-slate-800">
          {(['M', 'F'] as TafGender[]).map((g) => (
            <button
              key={g}
              onClick={() => setGender(g)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                gender === g
                  ? 'bg-indigo-600 dark:bg-indigo-600 text-white shadow-md'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white'
              }`}
            >
              {g === 'M' ? 'Masculino (M)' : 'Feminino (F)'}
            </button>
          ))}
        </div>
      </div>

      <div
        className={`p-6 rounded-3xl border ${
          !allFilled
            ? 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            : isOverallApto
              ? 'bg-emerald-950/60 border-emerald-800/80 text-emerald-200'
              : 'bg-rose-950/60 border-rose-800/80 text-rose-200'
        } flex items-center justify-between shadow-xl`}
      >
        <div className="flex items-center gap-4">
          <div
            className={`w-12 h-12 rounded-2xl ${
              !allFilled
                ? 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700'
                : isOverallApto
                  ? 'bg-emerald-900 border-emerald-700'
                  : 'bg-rose-900 border-rose-700'
            } border flex items-center justify-center shrink-0`}
          >
            {!allFilled ? (
              <HelpCircle className="w-6 h-6 text-slate-500" />
            ) : isOverallApto ? (
              <CheckCircle2 className="w-6 h-6 text-emerald-400" />
            ) : (
              <XCircle className="w-6 h-6 text-rose-400" />
            )}
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider block opacity-80">
              Resultado Geral do TAF (índices do edital)
            </span>
            <h4 className="text-xl font-extrabold tracking-tight">
              {!allFilled
                ? `INCOMPLETO — informe suas marcas (${tests.length} teste(s))`
                : isOverallApto
                  ? 'APTO nos índices do edital'
                  : 'INAPTO nos índices do edital'}
            </h4>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {tests.map((test, idx) => {
          const limit = gender === 'M' ? test.minM : test.minF;
          const unit = test.unidade || test.unit || '';
          const status = statusOf(test);
          const value = marks[test.id] ?? null;
          return (
            <div
              key={test.id}
              className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h5 className="text-sm font-bold text-slate-800 dark:text-white">
                    {idx + 1}. {test.nome}
                  </h5>
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    {limit !== undefined
                      ? `${test.higherIsBetter ? 'Meta mínima' : 'Tempo máximo'}: ${formatTafValue(limit, unit)}`
                      : 'Índice não extraído — confira no edital'}
                  </span>
                  {test.detalhes && (
                    <span className="block text-xs text-slate-500 dark:text-slate-500">{test.detalhes}</span>
                  )}
                </div>
                <span className={`text-xs font-bold px-3 py-1 rounded-full shrink-0 ${statusClass(status)}`}>
                  {status}
                </span>
              </div>
              <div>
                <div className="flex items-center justify-between text-xs mb-1 font-mono">
                  <span className="text-slate-600 dark:text-slate-400">Sua marca:</span>
                  <span className="text-slate-800 dark:text-white font-bold">
                    {value === null ? 'Não informado' : `${formatTafValue(value, unit)}`}
                  </span>
                </div>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Sua marca real"
                  value={value ?? ''}
                  onChange={(e) =>
                    setMarks((prev) => ({ ...prev, [test.id]: parseMark(e.target.value) }))
                  }
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-white"
                  aria-label={`Sua marca em ${test.nome}`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
