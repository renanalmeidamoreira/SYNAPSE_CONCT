import type { CourseData, SimuladoItem } from '../types';
import type { StudyEvent } from '../components/StudyCalendar';
import { getMeta } from './storage';

/** Plano de estudos de 3 meses desenhado com Renan (14/12/2026):
 *  trabalho 07–17, dia útil a partir das 21:00 (60–90 min), sexta leve,
 *  fim de semana até 10:00 e a partir das 19:00, simulado quinzenal no
 *  sábado de manhã com lembrete, diagnóstico no próximo sábado, TAF no
 *  retorno do serviço correndo, maior dificuldade primeiro e depois
 *  equilibrar, recálculo a partir do resultado dos simulados.
 *  Nada é inventado: sem simulado feito, a distribuição usa só o peso
 *  real da prova anterior; dificuldade só entra com resultado real. */

export interface StudyRoutine {
  workStart: string;
  workEnd: string;
  weekdayStart: string; // estudo em dia útil
  weekendMorningEnd: string;
  weekendEveningStart: string;
  sessionMinutes: number; // 60–90
  fridayLight: boolean;
  simuladoEveryWeeks: number; // quinzenal = 2
  reminderMinutes: number;
  tafReturnRun: boolean;
}

export const DEFAULT_ROUTINE: StudyRoutine = {
  workStart: '07:00',
  workEnd: '17:00',
  weekdayStart: '21:00',
  weekendMorningEnd: '10:00',
  weekendEveningStart: '19:00',
  sessionMinutes: 90,
  fridayLight: true,
  simuladoEveryWeeks: 2,
  reminderMinutes: 30,
  tafReturnRun: true,
};

export interface StudyPlan {
  id: string;
  courseId: string;
  courseTitle: string;
  startDate: string; // sábado do diagnóstico
  weeks: number;
  routine: StudyRoutine;
  weakest: string[];
  createdAt: number;
  googleConfirmed?: boolean;
}

const PLAN_KEY = 'synapse_study_plan';
export const AGENDA_KEY = 'synapse_study_agenda_events';

export function loadStudyPlan(): StudyPlan | null {
  try {
    const raw = localStorage.getItem(PLAN_KEY);
    return raw ? (JSON.parse(raw) as StudyPlan) : null;
  } catch {
    return null;
  }
}

export function saveStudyPlan(plan: StudyPlan) {
  localStorage.setItem(PLAN_KEY, JSON.stringify(plan));
}

/** Peso real da prova FGV 2024 (70 questões), por disciplina da prévia. */
const EXAM_WEIGHT: Record<string, number> = {
  'Língua Portuguesa': 10,
  'Informática Básica': 8,
  'Raciocínio Lógico-Matemático': 6,
  'Lei Orgânica da PCMG': 6,
  'Noções de Direito Administrativo': 6,
  'Noções de Direito Constitucional': 6,
  'Noções de Direito Penal': 5,
  'Noções de Direito Processual Penal': 5,
  'Noções de Medicina Legal': 5,
  'Noções de Criminologia': 5,
  'Legislação Penal e Processual Extravagante': 4,
  'Noções de Direitos Humanos': 4,
};

export function nextSaturday(from = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const add = (6 - d.getDay() + 7) % 7 || 7;
  d.setDate(d.getDate() + add);
  return toISODate(d);
}

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDays(iso: string, days: number): string {
  const [y, m, day] = iso.split('-').map(Number);
  return toISODate(new Date(y, m - 1, day + days));
}

/** Acerto por disciplina do simulado concluído mais recente, se houver
 *  resultado real gravado. Sem resultado, retorna vazio (sem achismo). */
export function disciplineScores(courseId: string): Record<string, number> {
  const meta = getMeta<{ list: SimuladoItem[] }>(courseId, 'simulados', { list: [] });
  const done = (meta.list || [])
    .filter((s) => s.status === 'completed' && s.disciplineResults)
    .sort((a, b) => (b.dataRealizacao || '').localeCompare(a.dataRealizacao || ''));
  const out: Record<string, number> = {};
  const latest = done[0];
  if (!latest?.disciplineResults) return out;
  for (const [materia, r] of Object.entries(latest.disciplineResults)) {
    if (r.total > 0) out[materia] = Math.round((r.correct / r.total) * 100);
  }
  return out;
}

export function weakestDisciplines(course: CourseData): string[] {
  const scores = disciplineScores(course.id);
  const names = (course.disciplines || []).map((d) => d.name);
  return names
    .filter((n) => scores[n] !== undefined)
    .sort((a, b) => scores[a] - scores[b])
    .slice(0, 3);
}

/** Fila de disciplinas: peso da prova, com reforço para as mais fracas. */
function disciplineQueue(course: CourseData, weakest: string[]): string[] {
  const names = (course.disciplines || []).map((d) => d.name);
  if (names.length === 0) return ['Estudos da estação'];
  const queue: string[] = [];
  const sorted = [...names].sort(
    (a, b) => (EXAM_WEIGHT[b] || 4) - (EXAM_WEIGHT[a] || 4)
  );
  // Rodada proporcional ao peso (1 vaga a cada ~2 questões, mínimo 2).
  for (const name of sorted) {
    const slots = Math.max(2, Math.round((EXAM_WEIGHT[name] || 4) / 2));
    for (let i = 0; i < slots; i++) queue.push(name);
  }
  // Reforço: maior dificuldade ganha vagas extras no início do ciclo.
  weakest.forEach((name, i) => {
    for (let k = 0; k < 3 - i; k++) queue.splice(k * 3, 0, name);
  });
  return queue;
}

export function generatePlanEvents(
  course: CourseData,
  routine: StudyRoutine,
  startDate: string,
  weeks = 12
): { events: StudyEvent[]; weakest: string[] } {
  const weakest = weakestDisciplines(course);
  const queue = disciplineQueue(course, weakest);
  let qi = 0;
  const nextDiscipline = () => queue[qi++ % queue.length];
  const events: StudyEvent[] = [];
  const planId = `plano-${course.id}`;
  const push = (
    date: string,
    startTime: string,
    durationMinutes: number,
    type: StudyEvent['type'],
    subject: string,
    title: string,
    notes?: string
  ) =>
    events.push({
      id: `${planId}-${date}-${startTime.replace(':', '')}-${events.length}`,
      title,
      subject,
      type,
      date,
      startTime,
      durationMinutes,
      completed: false,
      notes: [notes, `Plano de estudos 3 meses · lembrete ${routine.reminderMinutes} min antes`]
        .filter(Boolean)
        .join(' · '),
    });

  const long = Math.min(90, Math.max(60, routine.sessionMinutes));
  const short = 60;

  for (let week = 0; week < weeks; week++) {
    const saturday = addDays(startDate, week * 7);
    const isSimuladoWeek = week % Math.max(1, routine.simuladoEveryWeeks) === 0;

    // Sábado de manhã: diagnóstico na semana 0, simulado quinzenal depois.
    push(
      saturday,
      '08:30',
      long,
      'simulado',
      'Simulado',
      week === 0
        ? 'Simulado diagnóstico FGV 2024 (70 questões, cronometrado)'
        : isSimuladoWeek
          ? 'Simulado quinzenal cronometrado'
          : 'Bloco de questões das disciplinas da semana',
      'Sem consulta. Q59 anulada fora da correção.'
    );
    // Sábado à noite: correção comentada.
    push(
      saturday,
      routine.weekendEveningStart,
      long,
      'review',
      'Prova Comentada',
      'Correção comentada + caderno de erros + flashcards dos erros'
    );
    // Domingo.
    const sunday = addDays(saturday, 1);
    const sunDisc = nextDiscipline();
    push(sunday, '08:30', long, 'study', sunDisc, `${sunDisc}: aula + questões`);
    push(sunday, routine.weekendEveningStart, short, 'review', 'Planejamento', 'Planejar a semana + flashcards vencidos');

    // Dias úteis da semana seguinte ao sábado (seg–sex).
    for (let dow = 0; dow < 5; dow++) {
      const date = addDays(saturday, 2 + dow); // segunda = sábado + 2
      if (routine.tafReturnRun && [0, 2, 4].includes(dow)) {
        push(date, '17:15', 30, 'taf', 'TAF', 'TAF: corrida no retorno do serviço');
      }
      if (dow === 4 && routine.fridayLight) {
        push(date, routine.weekdayStart, short, 'review', 'Revisão leve', 'Sexta leve: revisão da semana + flashcards');
        continue;
      }
      // Seg/ter/qui: maior dificuldade primeiro; qua: questões + FSRS.
      const disc =
        dow !== 2 && weakest.length > 0
          ? weakest[dow % weakest.length]
          : nextDiscipline();
      push(
        date,
        routine.weekdayStart,
        dow === 2 ? short : long,
        dow === 2 ? 'review' : 'study',
        disc,
        dow === 2
          ? `${disc}: questões + revisão FSRS`
          : `${disc}: flashcards, aula, questões e caderno de erros`
      );
    }
  }
  return { events, weakest };
}

/** Grava o plano na agenda do SYNAPSE preservando eventos do aluno e
 *  sessões do plano já passadas/concluídas. Recalcular troca só o futuro. */
export function applyPlanToAgenda(plan: StudyPlan, generated: StudyEvent[]): StudyEvent[] {
  let existing: StudyEvent[] = [];
  try {
    const raw = localStorage.getItem(AGENDA_KEY);
    if (raw) existing = JSON.parse(raw);
  } catch {}
  const today = toISODate(new Date());
  const kept = existing.filter(
    (ev) => !ev.id.startsWith(`plano-${plan.courseId}-`) || ev.completed || ev.date < today
  );
  const keptIds = new Set(kept.map((e) => e.id));
  const fresh = generated.filter((ev) => ev.date >= today && !keptIds.has(ev.id));
  const merged = [...kept, ...fresh].sort(
    (a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)
  );
  localStorage.setItem(AGENDA_KEY, JSON.stringify(merged));
  window.dispatchEvent(new CustomEvent('study-events-updated', { detail: { sender: 'StudyPlan' } }));
  return merged;
}

/** Arquivo .ics para importar no Google Agenda — só gerado após a
 *  confirmação explícita do aluno na tela. Sem integração fingida. */
export function buildIcs(events: StudyEvent[], reminderMinutes: number): string {
  const stamp = (date: string, time: string) =>
    `${date.replace(/-/g, '')}T${time.replace(':', '')}00`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SYNAPSE//Plano de Estudos//PT-BR'];
  for (const ev of events) {
    const [h, m] = ev.startTime.split(':').map(Number);
    const end = new Date(2000, 0, 1, h, m + ev.durationMinutes);
    const endTime = `${String(end.getHours()).padStart(2, '0')}:${String(end.getMinutes()).padStart(2, '0')}`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${ev.id}@synapse`,
      `DTSTART:${stamp(ev.date, ev.startTime)}`,
      `DTEND:${stamp(ev.date, endTime)}`,
      `SUMMARY:SYNAPSE — ${ev.title}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `TRIGGER:-PT${reminderMinutes}M`,
      'END:VALARM',
      'END:VEVENT'
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
