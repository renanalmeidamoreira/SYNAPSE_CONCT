import React, { useState } from 'react';
import { TafGender } from '../types';
import { Activity, CheckCircle2, XCircle, HelpCircle } from 'lucide-react';

type MarkStatus = 'APTO' | 'INAPTO' | 'SEM MARCA';

export const TafView: React.FC = () => {
  const [gender, setGender] = useState<TafGender>('M');
  // Começa vazio: nenhuma marca (e nenhuma aprovação) inventada.
  const [flexao, setFlexao] = useState<number | null>(null);
  const [abdominal, setAbdominal] = useState<number | null>(null);
  const [corrida, setCorrida] = useState<number | null>(null);
  const [tiro, setTiro] = useState<number | null>(null);

  // Metas de exemplo (padrão comum GCM/PM) — confira sempre o seu edital.
  const flexaoMin = gender === 'M' ? 24 : 18;
  const abdominalMin = gender === 'M' ? 30 : 25;
  const corridaMin = gender === 'M' ? 2200 : 1800;
  const tiroMax = gender === 'M' ? 8.5 : 9.5;

  const minStatus = (value: number | null, min: number): MarkStatus =>
    value === null ? 'SEM MARCA' : value >= min ? 'APTO' : 'INAPTO';
  const flexaoStatus = minStatus(flexao, flexaoMin);
  const abdominalStatus = minStatus(abdominal, abdominalMin);
  const corridaStatus = minStatus(corrida, corridaMin);
  const tiroStatus: MarkStatus =
    tiro === null ? 'SEM MARCA' : tiro <= tiroMax ? 'APTO' : 'INAPTO';

  const allFilled = [flexao, abdominal, corrida, tiro].every((v) => v !== null);
  const isOverallApto =
    allFilled &&
    flexaoStatus === 'APTO' &&
    abdominalStatus === 'APTO' &&
    corridaStatus === 'APTO' &&
    tiroStatus === 'APTO';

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

  return (
    <div className="space-y-6 animate-in fade-in duration-300 max-w-4xl mx-auto">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-3xl">
        <div>
          <h3 className="text-xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Simulador de TAF (Teste de Aptidão Física)
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Informe suas marcas reais. As metas abaixo são de exemplo (padrão comum GCM/PM) — confira o seu edital.
          </p>
        </div>

        {/* Gender Toggle Selector */}
        <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-950 p-1 rounded-2xl border border-slate-200 dark:border-slate-800">
          <button
            onClick={() => setGender('M')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              gender === 'M'
                ? 'bg-indigo-600 dark:bg-indigo-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white'
            }`}
          >
            Masculino (M)
          </button>
          <button
            onClick={() => setGender('F')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              gender === 'F'
                ? 'bg-indigo-600 dark:bg-indigo-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white'
            }`}
          >
            Feminino (F)
          </button>
        </div>
      </div>

      {/* Overall Score Status Banner */}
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
              Resultado Geral do TAF (metas de exemplo)
            </span>
            <h4 className="text-xl font-extrabold tracking-tight">
              {!allFilled
                ? 'INCOMPLETO — informe suas 4 marcas'
                : isOverallApto
                  ? 'APTO nas metas de exemplo'
                  : 'INAPTO nas metas de exemplo'}
            </h4>
          </div>
        </div>

        <div className="hidden sm:block text-right">
          <span className="text-xs font-mono font-bold">
            Gênero: {gender === 'M' ? 'Masculino' : 'Feminino'}
          </span>
        </div>
      </div>

      {/* Test Parameters Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Test 1: Flexão de Braço */}
        <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h5 className="text-sm font-bold text-slate-800 dark:text-white">1. Flexão de Braço (1 min)</h5>
              <span className="text-xs text-slate-600 dark:text-slate-400">Meta mínima: {flexaoMin} repetições</span>
            </div>
            <span
              className={`text-xs font-bold px-3 py-1 rounded-full ${statusClass(flexaoStatus)}`}
            >
              {flexaoStatus}
            </span>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1 font-mono">
              <span className="text-slate-600 dark:text-slate-400">Sua marca:</span>
              <span className="text-slate-800 dark:text-white font-bold">{flexao === null ? 'Não informado' : `${flexao} repetições`}</span>
            </div>
            <input
              type="range"
              min="0"
              max="60"
              value={flexao ?? 0}
              onChange={(e) => setFlexao(Number(e.target.value))}
              className="w-full accent-indigo-500 cursor-pointer"
            />
            <input
              type="number"
              min="0"
              step="0"
              placeholder="Ex.: 25"
              value={flexao ?? ''}
              onChange={(e) => setFlexao(parseMark(e.target.value))}
              className="mt-2 w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-white"
              aria-label="Sua marca"
            />
          </div>
        </div>

        {/* Test 2: Abdominal Remador */}
        <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h5 className="text-sm font-bold text-slate-800 dark:text-white">2. Abdominal Remador (1 min)</h5>
              <span className="text-xs text-slate-600 dark:text-slate-400">Meta mínima: {abdominalMin} repetições</span>
            </div>
            <span
              className={`text-xs font-bold px-3 py-1 rounded-full ${statusClass(abdominalStatus)}`}
            >
              {abdominalStatus}
            </span>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1 font-mono">
              <span className="text-slate-600 dark:text-slate-400">Sua marca:</span>
              <span className="text-slate-800 dark:text-white font-bold">{abdominal === null ? 'Não informado' : `${abdominal} repetições`}</span>
            </div>
            <input
              type="range"
              min="0"
              max="70"
              value={abdominal ?? 0}
              onChange={(e) => setAbdominal(Number(e.target.value))}
              className="w-full accent-indigo-500 cursor-pointer"
            />
            <input
              type="number"
              min="0"
              step="0"
              placeholder="Ex.: 32"
              value={abdominal ?? ''}
              onChange={(e) => setAbdominal(parseMark(e.target.value))}
              className="mt-2 w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-white"
              aria-label="Sua marca"
            />
          </div>
        </div>

        {/* Test 3: Corrida 12 min */}
        <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h5 className="text-sm font-bold text-slate-800 dark:text-white">3. Corrida de 12 Minutos</h5>
              <span className="text-xs text-slate-600 dark:text-slate-400">Meta mínima: {corridaMin}m</span>
            </div>
            <span
              className={`text-xs font-bold px-3 py-1 rounded-full ${statusClass(corridaStatus)}`}
            >
              {corridaStatus}
            </span>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1 font-mono">
              <span className="text-slate-600 dark:text-slate-400">Distância percorrida:</span>
              <span className="text-slate-800 dark:text-white font-bold">{corrida === null ? 'Não informado' : `${corrida} metros`}</span>
            </div>
            <input
              type="range"
              min="1000"
              max="3500"
              step="50"
              value={corrida ?? 1000}
              onChange={(e) => setCorrida(Number(e.target.value))}
              className="w-full accent-indigo-500 cursor-pointer"
            />
            <input
              type="number"
              min="0"
              step="0"
              placeholder="Ex.: 2300"
              value={corrida ?? ''}
              onChange={(e) => setCorrida(parseMark(e.target.value))}
              className="mt-2 w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-white"
              aria-label="Sua marca"
            />
          </div>
        </div>

        {/* Test 4: Tiro 50m */}
        <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h5 className="text-sm font-bold text-slate-800 dark:text-white">4. Tiro de Velocidade (50m)</h5>
              <span className="text-xs text-slate-600 dark:text-slate-400">Tempo máximo: {tiroMax}s</span>
            </div>
            <span
              className={`text-xs font-bold px-3 py-1 rounded-full ${statusClass(tiroStatus)}`}
            >
              {tiroStatus}
            </span>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1 font-mono">
              <span className="text-slate-600 dark:text-slate-400">Seu tempo:</span>
              <span className="text-slate-800 dark:text-white font-bold">{tiro === null ? 'Não informado' : `${tiro.toFixed(1)} segundos`}</span>
            </div>
            <input
              type="range"
              min="5.0"
              max="15.0"
              step="0.1"
              value={tiro ?? 15}
              onChange={(e) => setTiro(Number(e.target.value))}
              className="w-full accent-indigo-500 cursor-pointer"
            />
            <input
              type="number"
              min="0"
              step="0.1"
              placeholder="Ex.: 8.2"
              value={tiro ?? ''}
              onChange={(e) => setTiro(parseMark(e.target.value))}
              className="mt-2 w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-white"
              aria-label="Sua marca"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
