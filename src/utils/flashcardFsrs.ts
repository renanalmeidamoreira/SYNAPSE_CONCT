import { createEmptyCard, fsrs, generatorParameters, Rating, State } from 'ts-fsrs';
import type { Flashcard } from '../types';

// Fase 2 (decisão de Renan): repetição espaçada real com ts-fsrs.
// Sem fuzz para o aluno ver intervalos previsíveis ao revisar.
const scheduler = fsrs(generatorParameters({ enable_fuzz: false }));

export type ReviewGrade = 'again' | 'hard' | 'good' | 'easy';
const GRADE_TO_RATING: Record<ReviewGrade, Rating> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

function toFsrsCard(card: Flashcard) {
  if (!card.fsrs) return createEmptyCard(new Date(card.createdAt || Date.now()));
  return {
    due: new Date(card.fsrs.due),
    stability: card.fsrs.stability,
    difficulty: card.fsrs.difficulty,
    scheduled_days: card.fsrs.scheduledDays,
    learning_steps: card.fsrs.learningSteps,
    reps: card.fsrs.reps,
    lapses: card.fsrs.lapses,
    state: card.fsrs.state as State,
    last_review: card.fsrs.lastReview ? new Date(card.fsrs.lastReview) : undefined,
  };
}

export function newFlashcardFsrs(now = new Date()): Flashcard['fsrs'] {
  const c = createEmptyCard(now);
  return {
    due: c.due.toISOString(),
    stability: c.stability,
    difficulty: c.difficulty,
    scheduledDays: c.scheduled_days,
    learningSteps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state,
  };
}

export function flashcardDueAt(card: Flashcard): Date {
  return card.fsrs ? new Date(card.fsrs.due) : new Date(card.createdAt || 0);
}

export function isFlashcardDue(card: Flashcard, now = new Date()): boolean {
  return flashcardDueAt(card).getTime() <= now.getTime();
}

export function countDueFlashcards(cards: Flashcard[], now = new Date()): number {
  return cards.filter((c) => isFlashcardDue(c, now)).length;
}

/** Fila de revisão: vencidos primeiro, do mais atrasado ao mais recente. */
export function sortFlashcardsForReview(cards: Flashcard[]): Flashcard[] {
  return [...cards].sort((a, b) => flashcardDueAt(a).getTime() - flashcardDueAt(b).getTime());
}

export function reviewFlashcard(card: Flashcard, grade: ReviewGrade, now = new Date()): Flashcard {
  const result = scheduler.repeat(toFsrsCard(card), now)[GRADE_TO_RATING[grade]];
  const c = result.card;
  return {
    ...card,
    fsrs: {
      due: c.due.toISOString(),
      stability: c.stability,
      difficulty: c.difficulty,
      scheduledDays: c.scheduled_days,
      learningSteps: c.learning_steps,
      reps: c.reps,
      lapses: c.lapses,
      state: c.state,
      lastReview: c.last_review ? new Date(c.last_review).toISOString() : now.toISOString(),
    },
  };
}

/** Rótulo honesto do próximo vencimento, calculado pelo próprio FSRS. */
export function previewIntervalLabel(card: Flashcard, grade: ReviewGrade, now = new Date()): string {
  const due = scheduler.repeat(toFsrsCard(card), now)[GRADE_TO_RATING[grade]].card.due;
  const minutes = Math.max(1, Math.round((new Date(due).getTime() - now.getTime()) / 60000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? '1 dia' : `${days} dias`;
}

export function flashcardDueLabel(card: Flashcard, now = new Date()): string {
  if (!card.fsrs || card.fsrs.reps === 0) return 'Novo · revisar hoje';
  const due = flashcardDueAt(card);
  if (due.getTime() <= now.getTime()) return 'Vencido · revisar hoje';
  return `Próxima revisão: ${due.toLocaleDateString('pt-BR')}`;
}
