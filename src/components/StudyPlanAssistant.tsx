import React, { useMemo, useState } from 'react';
import { CalendarRange, X, RefreshCw, Download, CheckCircle2 } from 'lucide-react';
import type { CourseData } from '../types';
import {
  DEFAULT_ROUTINE,
  StudyPlan,
  StudyRoutine,
  applyPlanToAgenda,
  buildIcs,
  generatePlanEvents,
  loadStudyPlan,
  nextSaturday,
  saveStudyPlan,
} from '../utils/studyPlan';

/** Assistente do plano de estudos (3 meses, prorrogável).
 *  Pergunta a rotina, monta as janelas, agenda no calendário do SYNAPSE.
 *  Google Agenda só depois da confirmação explícita (arquivo .ics). */
export const StudyPlanAssistant: React.FC<{
  course?: CourseData;
  onOpenCourse?: (id: string) => void;
  isGuest?: boolean;
  onOpenPlans?: () => void;
}> = ({ course, onOpenCourse, isGuest = false, onOpenPlans }) => {
  const [open, setOpen] = useState(false);
  const [plan, setPlan] = useState<StudyPlan | null>(() => loadStudyPlan());
  const [routine, setRoutine] = useState<StudyRoutine>(plan?.routine || DEFAULT_ROUTINE);
  const [startDate, setStartDate] = useState(plan?.startDate || nextSaturday());
  const [confirmGoogle, setConfirmGoogle] = useState(false);
  const [done, setDone] = useState('');

  const preview = useMemo(
    () => (course ? generatePlanEvents(course, routine, startDate, 12) : null),
    [course, routine, startDate]
  );

  if (!course) return null;

  const field =
    'w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2 py-1.5 text-xs text-slate-800 dark:text-white';
  const label = 'block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1';
  const set = (patch: Partial<StudyRoutine>) => setRoutine((r) => ({ ...r, ...patch }));

  const apply = (extendWeeks = 0) => {
    if (!preview) return;
    const weeks = 12 + extendWeeks;
    const { events, weakest } = generatePlanEvents(course, routine, startDate, weeks);
    const next: StudyPlan = {
      id: `plano-${course.id}`,
      courseId: course.id,
      courseTitle: course.title,
      startDate,
      weeks,
      routine,
      weakest,
      createdAt: plan?.createdAt || Date.now(),
      googleConfirmed: confirmGoogle || plan?.googleConfirmed,
    };
    applyPlanToAgenda(next, events);
    saveStudyPlan(next);
    setPlan(next);
    setDone(
      weakest.length
        ? `Plano agendado. Maiores dificuldades do último simulado: ${weakest.join(', ')}.`
        : 'Plano agendado pelo peso da prova. Depois do diagnóstico de sábado, recalcule para focar nas suas dificuldades.'
    );
    if (confirmGoogle) {
      const blob = new Blob([buildIcs(events, routine.reminderMinutes)], { type: 'text/calendar' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'synapse-plano-estudos.ics';
      a.click();
      URL.revokeObjectURL(a.href);
    }
  };

  return (
    <div className="bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-emerald-600/20 text-emerald-500 flex items-center justify-center shrink-0">
            <CalendarRange className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h4 className="text-sm font-bold text-slate-800 dark:text-white">Plano de estudos · 3 meses</h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {plan
                ? `Diagnóstico ${plan.startDate.split('-').reverse().join('/')} · ${plan.weeks} semanas · simulado quinzenal sábado de manhã`
                : 'Rotina real, maior dificuldade primeiro, diagnóstico no próximo sábado'}
            </p>
          </div>
        </div>
        <button
          onClick={() => { if (isGuest && onOpenPlans) { onOpenPlans(); return; } setOpen(true); }}
          className="text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-xl shrink-0"
        >
          {plan ? 'Ajustar / recalcular' : 'Montar meu plano'}
        </button>
      </div>
      {done && (
        <p className="mt-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5" /> {done}
        </p>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
              <h4 className="text-sm font-bold text-slate-800 dark:text-white">Sua rotina, suas janelas</h4>
              <button onClick={() => setOpen(false)} className="p-1 text-slate-400"><X className="w-4 h-4" /></button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div><label className={label}>Trabalho começa</label><input type="time" className={field} value={routine.workStart} onChange={(e) => set({ workStart: e.target.value })} /></div>
              <div><label className={label}>Trabalho termina</label><input type="time" className={field} value={routine.workEnd} onChange={(e) => set({ workEnd: e.target.value })} /></div>
              <div><label className={label}>Estudo dia útil a partir de</label><input type="time" className={field} value={routine.weekdayStart} onChange={(e) => set({ weekdayStart: e.target.value })} /></div>
              <div><label className={label}>Sessão (60–90 min)</label><input type="number" min={60} max={90} step={15} className={field} value={routine.sessionMinutes} onChange={(e) => set({ sessionMinutes: Number(e.target.value) })} /></div>
              <div><label className={label}>Fim de semana manhã até</label><input type="time" className={field} value={routine.weekendMorningEnd} onChange={(e) => set({ weekendMorningEnd: e.target.value })} /></div>
              <div><label className={label}>Fim de semana noite a partir de</label><input type="time" className={field} value={routine.weekendEveningStart} onChange={(e) => set({ weekendEveningStart: e.target.value })} /></div>
              <div><label className={label}>Diagnóstico (sábado)</label><input type="date" className={field} value={startDate} onChange={(e) => setStartDate(e.target.value)} /></div>
              <div><label className={label}>Lembrete (min antes)</label><input type="number" min={0} max={120} className={field} value={routine.reminderMinutes} onChange={(e) => set({ reminderMinutes: Number(e.target.value) })} /></div>
            </div>

            <div className="mt-3 space-y-2 text-xs text-slate-700 dark:text-slate-300">
              <label className="flex items-center gap-2"><input type="checkbox" checked={routine.fridayLight} onChange={(e) => set({ fridayLight: e.target.checked })} /> Sexta leve (revisão, sem matéria nova)</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={routine.tafReturnRun} onChange={(e) => set({ tafReturnRun: e.target.checked })} /> TAF no retorno do serviço, voltando correndo (seg/qua/sex 17:15)</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={confirmGoogle} onChange={(e) => setConfirmGoogle(e.target.checked)} /> <Download className="w-3.5 h-3.5" /> Confirmo gerar o arquivo para importar no Google Agenda</label>
            </div>

            {preview && (
              <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
                {preview.events.length} sessões em 12 semanas, cerca de 12 h/semana.
                {preview.weakest.length
                  ? ` Foco inicial nas maiores dificuldades: ${preview.weakest.join(', ')}.`
                  : ' Sem simulado feito ainda: distribuição pelo peso real da prova FGV 2024. O diagnóstico de sábado mede suas dificuldades.'}
                {' '}Simulado quinzenal sábado 08:30, correção à noite, recálculo a cada resultado.
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-2 mt-4">
              {plan && (
                <button onClick={() => apply(12)} className="px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                  Prorrogar +3 meses
                </button>
              )}
              <button onClick={() => { apply(); setOpen(false); }} className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5" /> Agendar no SYNAPSE
              </button>
            </div>
            {onOpenPlans && (
              <button onClick={() => { setOpen(false); onOpenPlans(); }} className="mt-3 mr-4 text-[11px] font-bold text-indigo-500 hover:underline">
                Ver planos
              </button>
            )}
            {onOpenCourse && (
              <button onClick={() => onOpenCourse(course.id)} className="mt-3 text-[11px] font-bold text-indigo-500 hover:underline">
                Abrir estação prévia
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
