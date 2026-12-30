import React, { useEffect, useRef, useState } from 'react';
import { Flashcard, MaterialItem } from '../types';
import { callGeminiAPI } from '../utils/gemini';
import {
  countDueFlashcards,
  flashcardDueLabel,
  isFlashcardDue,
  newFlashcardFsrs,
  previewIntervalLabel,
  reviewFlashcard,
  sortFlashcardsForReview,
  type ReviewGrade,
} from '../utils/flashcardFsrs';
import {
  Layers,
  Sparkles,
  RotateCw,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Loader2,
  BookOpen,
  Filter,
  Search,
  Eye,
  EyeOff,
  Grid,
  Maximize2,
} from 'lucide-react';
import { CreationFallback, CreationOriginNote, StudyContextBanner, hasStudyBase, publicStudySearchUrl, type StudyCreationContext } from './StationCreationSystem';

export interface StationSubjectOption {
  name: string;
  materialCount: number;
  materials: { title: string; excerpt?: string }[];
}

interface FlashcardsViewProps {
  flashcards: Flashcard[];
  onUpdateFlashcards: (cards: Flashcard[]) => void;
  /** IA completa só para cadastrado (Fase 2); visitante cria manual e revisa. */
  isGuest?: boolean;
  creationContext?: StudyCreationContext | null;
  creationNonce?: number;
  onClearCreationContext?: () => void;
  onOpenMedia?: (item: MaterialItem) => void;
  /** Matérias incluídas na estação (só com material cadastrado). */
  stationSubjects?: StationSubjectOption[];
  stationTitle?: string;
  stationBanca?: string;
}

export const FlashcardsView: React.FC<FlashcardsViewProps> = ({
  flashcards,
  onUpdateFlashcards,
  isGuest = false,
  creationContext = null,
  creationNonce = 0,
  onClearCreationContext,
  onOpenMedia,
  stationSubjects = [],
  stationTitle,
  stationBanca,
}) => {
  // View mode: 'multi-grid' or 'slideshow'
  const [viewMode, setViewMode] = useState<'multi-grid' | 'slideshow'>('multi-grid');

  // Multi-card state: Set of flipped card IDs
  const [flippedCardIds, setFlippedCardIds] = useState<Set<string>>(new Set());

  // Search & Filter
  const [selectedMateria, setSelectedMateria] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyDue, setOnlyDue] = useState(false);

  // Single card slideshow index
  const [currentIndex, setCurrentIndex] = useState(0);

  // Manual Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [frente, setFrente] = useState('');
  const [verso, setVerso] = useState('');
  const [materia, setMateria] = useState('');

  // AI Modal
  const [showAiModal, setShowAiModal] = useState(false);
  const [aiSubject, setAiSubject] = useState('');
  // Tema livre é só complementar, dentro da matéria selecionada.
  const [aiTopic, setAiTopic] = useState('');
  const [aiNumCards, setAiNumCards] = useState(5);
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState('');
  // Prévia antes de salvar: cartão gerado só entra com o sim do aluno.
  const [aiPreview, setAiPreview] = useState<{ frente: string; verso: string }[] | null>(null);
  const [savedNotice, setSavedNotice] = useState('');
  const [fallbackReason, setFallbackReason] = useState('');
  const autoCreatedNonce = useRef(0);

  // Extract unique subjects
  const materias = Array.from(
    new Set(flashcards.map((c) => c.materia || 'Geral').filter(Boolean))
  );

  const dueCount = countDueFlashcards(flashcards);

  // Matéria da IA sempre vem da lista da estação; sem matéria incluída,
  // não há geração (nada de tema solto fora do material de estudos).
  useEffect(() => {
    setAiSubject((prev) =>
      prev && stationSubjects.some((d) => d.name === prev) ? prev : stationSubjects[0]?.name || ''
    );
  }, [stationSubjects]);

  // Veio da matéria/material em estudo: filtro, manual e IA já no contexto.
  useEffect(() => {
    if (!creationContext || creationNonce === 0) return;
    setSelectedMateria(
      materias.includes(creationContext.discipline) ? creationContext.discipline : 'all'
    );
    setMateria(creationContext.discipline);
    const matchedSubject = stationSubjects.find(
      (d) => d.name.toLocaleLowerCase('pt-BR') === creationContext.discipline.trim().toLocaleLowerCase('pt-BR')
    );
    if (matchedSubject) setAiSubject(matchedSubject.name);
    setAiTopic(creationContext.materialTitle || '');
    setAiPreview(null);
    setSavedNotice('');
    setFallbackReason('');
    setAiError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [creationNonce]);

  // Filtered Cards (fila FSRS: vencidos primeiro)
  const filteredCards = sortFlashcardsForReview(flashcards).filter((card) => {
    if (onlyDue && !isFlashcardDue(card)) return false;
    if (selectedMateria !== 'all' && (card.materia || 'Geral') !== selectedMateria) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchFrente = card.frente.toLowerCase().includes(q);
      const matchVerso = card.verso.toLowerCase().includes(q);
      const matchMat = (card.materia || '').toLowerCase().includes(q);
      if (!matchFrente && !matchVerso && !matchMat) return false;
    }
    return true;
  });

  // Toggle single card flip in multi-card grid
  const handleToggleFlip = (id: string) => {
    setFlippedCardIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Flip all or Unflip all
  const handleFlipAll = () => {
    if (flippedCardIds.size === filteredCards.length && filteredCards.length > 0) {
      setFlippedCardIds(new Set());
    } else {
      const allIds = new Set(filteredCards.map((c) => c.id));
      setFlippedCardIds(allIds);
    }
  };

  const handleNext = () => {
    setCurrentIndex((prev) => (prev + 1) % filteredCards.length);
  };

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev - 1 + filteredCards.length) % filteredCards.length);
  };

  const handleReview = (card: Flashcard, grade: ReviewGrade) => {
    const updated = flashcards.map((c) => (c.id === card.id ? reviewFlashcard(c, grade) : c));
    onUpdateFlashcards(updated);
    setFlippedCardIds((prev) => {
      const next = new Set(prev);
      next.delete(card.id);
      return next;
    });
    // Avança para o próximo vencido da fila, se houver.
    const remainingDue = sortFlashcardsForReview(updated).filter(
      (c) => c.id !== card.id && isFlashcardDue(c)
    );
    if (remainingDue.length > 0) {
      const idx = sortFlashcardsForReview(updated).findIndex((c) => c.id === remainingDue[0].id);
      if (idx >= 0) setCurrentIndex(idx);
    }
  };

  const handleAddCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!frente.trim() || !verso.trim()) return;

    const newCard: Flashcard = {
      id: `fc-${Date.now()}`,
      frente: frente.trim(),
      verso: verso.trim(),
      materia: materia.trim() || 'Geral',
      createdAt: Date.now(),
      fsrs: newFlashcardFsrs(),
    };

    onUpdateFlashcards([newCard, ...flashcards]);
    setSelectedMateria(newCard.materia || 'Geral');
    setSavedNotice(`Flashcard de ${newCard.materia || 'Geral'} criado, salvo e alocado nesta aba para acompanhar.`);
    setFallbackReason('');
    setFrente('');
    setVerso('');
    setMateria('');
    setShowAddModal(false);
  };

  const handleDeleteCard = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const updated = flashcards.filter((c) => c.id !== id);
    onUpdateFlashcards(updated);

    // Remove from flipped state
    setFlippedCardIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });

    if (currentIndex >= updated.length && updated.length > 0) {
      setCurrentIndex(updated.length - 1);
    }
  };

  const handleGenerateAiCards = async (topicOverride?: string) => {
    if (isGuest) {
      setAiError('Gerar flashcards com IA é da IA completa, só para cadastrado. Criar manual segue aberto.');
      return;
    }
    const subject =
      stationSubjects.find((d) => d.name === aiSubject) ||
      stationSubjects.find(
        (d) =>
          creationContext &&
          d.name.toLocaleLowerCase('pt-BR') === creationContext.discipline.trim().toLocaleLowerCase('pt-BR')
      ) ||
      stationSubjects[0];
    if (!subject) {
      setAiError(
        'Esta estação ainda não tem matéria com material cadastrado para a IA usar como base. Cadastre material na matéria ou crie o cartão manualmente.'
      );
      return;
    }
    setAiSubject(subject.name);
    setLoadingAi(true);
    setAiError('');
    setFallbackReason('');
    setAiPreview(null);

    try {
      const complementaryTopic = (topicOverride || aiTopic).trim();
      const stationLine = [stationTitle || creationContext?.stationTitle, stationBanca || creationContext?.banca]
        .filter(Boolean)
        .join(' · ');
      const materialLines = subject.materials
        .slice(0, 20)
        .map((m) => `- ${m.title}${m.excerpt ? `\n  Trecho real cadastrado: ${m.excerpt.slice(0, 1200)}` : ''}`)
        .join('\n');
      const contextMaterial =
        creationContext &&
        creationContext.discipline.trim().toLocaleLowerCase('pt-BR') ===
          subject.name.trim().toLocaleLowerCase('pt-BR')
          ? [
              creationContext.materialTitle
                ? `Material em estudo dentro desta matéria: "${creationContext.materialTitle}". Você NÃO leu o conteúdo interno dele além dos trechos cadastrados abaixo; não invente artigo, inciso, número ou detalhe que o título/trecho não sustente.`
                : '',
              creationContext.materialExcerpt
                ? `Trecho real do material em texto:\n${creationContext.materialExcerpt.slice(0, 4000)}`
                : '',
            ]
              .filter(Boolean)
              .join('\n')
          : '';
      const prompt = `Gere ${aiNumCards} flashcards de memorização em formato de pergunta (frente) e resposta explicativa objetiva (verso) para concursos públicos.
Matéria obrigatória selecionada da estação: "${subject.name}"${stationLine ? ` (${stationLine})` : ''}.
${complementaryTopic ? `Tema complementar pedido pelo aluno: "${complementaryTopic}". Use esse tema SOMENTE se ele estiver dentro da matéria "${subject.name}"; se estiver fora, ignore o tema complementar e gere só da matéria selecionada.` : 'Sem tema complementar: gere dos tópicos nomeados nos materiais cadastrados desta matéria.'}
Materiais reais cadastrados nesta matéria (títulos e trechos; é a base que manda):
${materialLines || '- (sem títulos listados)'}
${contextMaterial}

Regras para não sair do material de estudos:
- Fique dentro da matéria "${subject.name}" e dos tópicos que os materiais cadastrados nomeiam. Nada de outra disciplina.
- Você pode verificar informação pública legítima na internet (lei seca em planalto.gov.br, órgão oficial gov.br, banca oficial, edu.br) para conferir o conceito antes de escrever o cartão, sem copiar texto de terceiro, curso pago ou material protegido: escreva com suas palavras, curto e conferível.
- Não invente artigo, inciso, prazo, número ou fundamento que a base cadastrada ou a fonte pública oficial não sustente. Se não der para conferir, faça pergunta de conceito nomeado no material e resposta curta para o aluno conferir no material.
- Não cite fonte que você não verificou; não inclua link inventado.

Retorne ESTRITAMENTE em formato JSON com o seguinte schema:
[
  { "frente": "Pergunta ou conceito", "verso": "Explicação objetiva com fundamentação" }
]`;

      const result = await callGeminiAPI(
        prompt,
        'Você é um especialista em técnicas de repetição espaçada e memorização para concursos. Gere só dentro da matéria selecionada e da base cadastrada, conferindo em fonte pública oficial quando precisar. Responda apenas com JSON válido.',
        undefined,
        undefined,
        { useSearchGrounding: true }
      );

      const jsonStart = result.indexOf('[');
      const jsonEnd = result.lastIndexOf(']');
      if (jsonStart >= 0 && jsonEnd > jsonStart) {
        const jsonString = result.substring(jsonStart, jsonEnd + 1);
        const parsed = JSON.parse(jsonString);

        if (Array.isArray(parsed) && parsed.length > 0) {
          // Prévia alocada na aba antes de salvar: nada entra na fila sem conferir.
          const previewCards = parsed
            .map((item: any) => ({
              frente: String(item.frente || '').trim(),
              verso: String(item.verso || '').trim(),
            }))
            .filter((c) => c.frente && c.verso)
            .slice(0, Math.max(1, Math.min(10, aiNumCards || 5)));
          if (!previewCards.length) throw new Error('A IA não retornou cartões conferíveis.');
          setAiPreview(previewCards);
        } else {
          throw new Error('A IA não retornou cartões conferíveis.');
        }
      } else {
        throw new Error('Não foi possível processar o retorno dos flashcards.');
      }
    } catch (err: any) {
      const message = err.message || 'Erro ao gerar flashcards com IA.';
      setAiError(message);
      if (creationContext?.autoCreate) {
        setFallbackReason(
          `A geração automática não concluiu (${message}). Você pode buscar uma fonte pública da matéria ou criar manualmente agora.`
        );
      }
    } finally {
      setLoadingAi(false);
    }
  };

  const saveAiPreview = () => {
    if (!aiPreview || aiPreview.length === 0) return;
    const materiaLabel = aiSubject || creationContext?.discipline || 'Geral';
    const newCards: Flashcard[] = aiPreview.map((item, idx) => ({
      id: `ai-fc-${Date.now()}-${idx}`,
      frente: item.frente,
      verso: item.verso,
      materia: materiaLabel,
      createdAt: Date.now(),
      fsrs: newFlashcardFsrs(),
    }));
    onUpdateFlashcards([...newCards, ...flashcards]);
    setSelectedMateria(materiaLabel);
    setAiPreview(null);
    setShowAiModal(false);
    setCurrentIndex(0);
    setSavedNotice(
      `${newCards.length} flashcard(s) de ${materiaLabel} salvos e já na fila de revisão.`
    );
  };

  const openPublicSearch = () => {
    if (!creationContext) return;
    onOpenMedia?.({
      id: `busca-publica-${Date.now()}`,
      title: `Buscar arquivo público · ${creationContext.materialTitle || creationContext.discipline}`,
      type: 'link',
      provider: 'link',
      category: creationContext.discipline,
      url: publicStudySearchUrl(creationContext),
    });
  };

  const openGuidedManual = () => {
    if (creationContext) setMateria(creationContext.discipline);
    setShowAddModal(true);
  };

  // Um toque na matéria/material já cria: prévia alocada nesta aba.
  useEffect(() => {
    if (!creationContext?.autoCreate || creationNonce === 0) return;
    if (autoCreatedNonce.current === creationNonce) return;
    autoCreatedNonce.current = creationNonce;
    if (!hasStudyBase(creationContext)) {
      setFallbackReason(
        'Esta matéria/material ainda não tem base real cadastrada na estação para gerar cartões sem inventar conteúdo.'
      );
      return;
    }
    if (isGuest) {
      setFallbackReason(
        'Gerar flashcards com IA é da IA completa, só para cadastrado. Como visitante, você pode buscar uma fonte pública da matéria ou criar manualmente agora.'
      );
      return;
    }
    void handleGenerateAiCards(creationContext.materialTitle || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [creationNonce]);

  const currentSlideshowCard = filteredCards[currentIndex] || filteredCards[0];

  return (
    <div className="space-y-6 animate-in fade-in duration-300 max-w-7xl mx-auto">
      {creationContext && (
        <div className="space-y-3">
          <StudyContextBanner context={creationContext} kind="flashcards" onClear={onClearCreationContext} />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                if (isGuest) {
                  setAiError('Gerar flashcards com IA é da IA completa, só para cadastrado. Criar manual desta matéria segue aberto.');
                }
                setShowAiModal(true);
              }}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-3 py-2.5 text-xs font-extrabold text-white"
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              Gerar desta matéria
            </button>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border border-indigo-400/40 bg-indigo-500/10 px-3 py-2.5 text-xs font-extrabold text-indigo-200"
            >
              <Plus className="h-4 w-4 shrink-0" />
              Criar manual
            </button>
          </div>
        </div>
      )}
      {creationContext?.autoCreate && loadingAi && (
        <p className="flex items-center gap-2 rounded-2xl border border-cyan-400/35 bg-cyan-500/10 px-4 py-3 text-xs font-bold text-cyan-100" role="status">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          Criando flashcards de {creationContext.materialTitle || creationContext.discipline} e alocando a prévia nesta aba…
        </p>
      )}
      {creationContext && aiPreview && aiPreview.length > 0 && (
        <section aria-label="Flashcards criados para conferir" className="min-w-0 rounded-3xl border border-cyan-400/35 bg-cyan-500/10 p-4 sm:p-5">
          <p className="text-sm font-extrabold text-white">
            Flashcards criados e alocados aqui ({aiPreview.length})
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            Confira cada cartão. Ao salvar, eles entram na fila FSRS desta matéria para você acompanhar a revisão nesta aba.
          </p>
          <div className="mt-3 grid min-w-0 gap-2 md:grid-cols-2">
            {aiPreview.map((card, idx) => (
              <article key={idx} className="min-w-0 rounded-2xl border border-indigo-500/30 bg-slate-950/70 p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 break-words text-xs font-bold text-white">{card.frente}</p>
                  <button
                    type="button"
                    aria-label={`Descartar cartão ${idx + 1} da prévia`}
                    onClick={() => setAiPreview(aiPreview.filter((_, i) => i !== idx))}
                    className="shrink-0 rounded-lg p-1 text-slate-400 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-1 break-words text-xs leading-relaxed text-slate-300">{card.verso}</p>
              </article>
            ))}
          </div>
          <div className="mt-3 grid min-w-0 gap-2 sm:grid-cols-2">
            <button type="button" onClick={saveAiPreview} className="min-h-11 rounded-2xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-4 py-2.5 text-xs font-extrabold text-white">
              Salvar {aiPreview.length} e acompanhar aqui
            </button>
            <button type="button" onClick={() => setAiPreview(null)} className="min-h-11 rounded-2xl border border-slate-600 px-4 py-2.5 text-xs font-extrabold text-slate-200">
              Descartar prévia
            </button>
          </div>
        </section>
      )}
      {creationContext && fallbackReason && !loadingAi && !aiPreview?.length && (
        <CreationFallback
          context={creationContext}
          kind="flashcards"
          reason={fallbackReason}
          onSearchPublic={openPublicSearch}
          onManual={openGuidedManual}
        />
      )}
      {savedNotice && (
        <p className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-bold text-emerald-200" role="status">
          {savedNotice}
        </p>
      )}
      {/* Header Bar & Filter Bar */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 syn-card p-5 sm:p-6 shadow-xl">
        <div>
          <h3 className="text-xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Central Multi-Card de Flashcards ({filteredCards.length})
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Repetição espaçada (FSRS): {dueCount} para revisar hoje de {flashcards.length} cartões
          </p>
        </div>

        {/* Action controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode Switcher */}
          <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold">
            <button
              onClick={() => setViewMode('multi-grid')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
                viewMode === 'multi-grid'
                  ? 'bg-indigo-600 dark:bg-indigo-600 text-white shadow-md'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>Grade Multi-Card</span>
            </button>
            <button
              onClick={() => setViewMode('slideshow')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
                viewMode === 'slideshow'
                  ? 'bg-indigo-600 dark:bg-indigo-600 text-white shadow-md'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white'
              }`}
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Modo Foco (1x1)</span>
            </button>
          </div>

          <button
            onClick={() => { if (isGuest) { setAiError('Gerar flashcards com IA é da IA completa, só para cadastrado. Conecte seu Google para usar; criar manual e revisar segue aberto.'); setShowAiModal(true); } else setShowAiModal(true); }}
            className="flex items-center gap-1.5 bg-gradient-to-r from-indigo-600 to-cyan-500 hover:from-indigo-500 hover:to-cyan-400 text-slate-800 dark:text-white font-bold text-xs px-3.5 py-2.5 rounded-2xl shadow-lg shadow-indigo-500/20 transition-all"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>Gerar com IA</span>
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-1 bg-slate-200 dark:bg-slate-800 hover:bg-indigo-600 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold px-3.5 py-2.5 rounded-2xl border border-slate-300 dark:border-slate-700 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Card</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          {/* Search Input */}
          <div className="relative min-w-0 flex-1 basis-full sm:basis-auto sm:min-w-[200px]">
            <Search className="w-4 h-4 text-slate-500 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar pergunta ou termo..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-white placeholder-slate-500 pl-9 pr-3 py-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:focus:ring-indigo-500"
            />
          </div>

          {/* Matéria Filter */}
          <div className="relative">
            <select
              value={selectedMateria}
              onChange={(e) => setSelectedMateria(e.target.value)}
              className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200 font-semibold px-3 py-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:focus:ring-indigo-500 cursor-pointer"
            >
              <option value="all">Todas as Matérias ({flashcards.length})</option>
              {materias.map((mat) => (
                <option key={mat} value={mat}>
                  {mat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          onClick={() => { setOnlyDue((v) => !v); setCurrentIndex(0); }}
          className={`text-xs font-bold px-3.5 py-2 rounded-xl border transition-all ${onlyDue ? 'bg-indigo-600 text-white border-indigo-500' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'}`}
        >
          Revisar hoje ({dueCount})
        </button>

        {/* Flip All Toggle in Multi-Grid Mode */}
        {viewMode === 'multi-grid' && filteredCards.length > 0 && (
          <button
            onClick={handleFlipAll}
            className="flex items-center justify-center gap-1.5 bg-slate-200 dark:bg-slate-800 hover:bg-indigo-600 dark:bg-slate-700 text-indigo-300 font-bold text-xs px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700/80 transition-all"
          >
            {flippedCardIds.size === filteredCards.length ? (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                <span>Desvirar Todos os Cards</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span>Virar Todos ({filteredCards.length})</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Content Rendering */}
      {filteredCards.length === 0 ? (
        <div className="syn-empty text-center px-6 py-14 sm:p-8">
          <Layers className="w-16 h-16 text-slate-400 dark:text-slate-600 mx-auto mb-4" />
          <h4 className="text-lg font-bold text-slate-800 dark:text-slate-800 dark:text-white mb-2">Nenhum card cadastrado</h4>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-sm mx-auto mb-6">
            Não há flashcards criados ainda. Crie novos manualmente ou deixe a IA do Gemini gerar para você.
          </p>
          <div className="flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center sm:gap-4">
            <button
              onClick={() => setShowAddModal(true)}
              className="flex items-center gap-2 bg-slate-200 dark:bg-slate-800 hover:bg-indigo-600 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold px-6 py-3 rounded-xl transition-all"
            >
              <Plus className="w-5 h-5" />
              <span>Criar Manualmente</span>
            </button>
            <button
              onClick={() => { if (isGuest) { setAiError('Gerar flashcards com IA é da IA completa, só para cadastrado. Conecte seu Google para usar; criar manual e revisar segue aberto.'); setShowAiModal(true); } else setShowAiModal(true); }}
              className="flex items-center gap-2 bg-indigo-600 dark:bg-indigo-600 hover:bg-indigo-500 dark:hover:bg-indigo-500 text-white font-bold px-6 py-3 rounded-xl shadow-lg shadow-indigo-500/20 transition-all"
            >
              <Sparkles className="w-5 h-5 text-amber-300" />
              <span>Gerar com IA</span>
            </button>
          </div>
        </div>
      ) : viewMode === 'multi-grid' ? (
        /* Multi-Card Interactive Grid View */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredCards.map((card, idx) => {
            const isCardFlipped = flippedCardIds.has(card.id);

            return (
              <div
                key={card.id}
                onClick={() => handleToggleFlip(card.id)}
                className={`cursor-pointer min-h-[260px] bg-gradient-to-b ${
                  isCardFlipped
                    ? 'from-indigo-950 via-slate-900 to-slate-950 border-indigo-500/70 shadow-indigo-950/50'
                    : 'from-slate-900 via-slate-900 to-slate-950 border-slate-200 dark:border-slate-800 hover:border-indigo-500/40'
                } border rounded-3xl p-6 flex flex-col justify-between shadow-xl transition-all duration-300 relative group hover:scale-[1.01]`}
              >
                {/* Card Top */}
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold text-indigo-300 bg-indigo-950/90 border border-indigo-800/80 px-2.5 py-0.5 rounded-full uppercase truncate max-w-[180px]">
                    {card.materia || 'Geral'}
                  </span>

                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-500">#{idx + 1}</span>
                    <button
                      onClick={(e) => handleDeleteCard(card.id, e)}
                      className="p-1 text-slate-500 dark:text-slate-500 hover:text-rose-400 rounded-lg hover:bg-slate-200 dark:bg-slate-800 transition-colors"
                      title="Excluir card"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Card Center Content */}
                <div className="my-auto py-4 space-y-2">
                  <span
                    className={`text-[9px] font-extrabold uppercase tracking-widest block ${
                      isCardFlipped ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-500'
                    }`}
                  >
                    {isCardFlipped ? 'VERSO (RESPOSTA)' : 'FRENTE (PERGUNTA)'}
                  </span>

                  <p
                    className={`text-sm font-bold ${
                      isCardFlipped ? 'text-indigo-100' : 'text-slate-800 dark:text-white'
                    } leading-relaxed`}
                  >
                    {isCardFlipped ? card.verso : card.frente}
                  </p>
                </div>

                {/* Card Bottom Flip Indicator */}
                <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-500 dark:text-slate-500 group-hover:text-slate-900 dark:text-indigo-400 transition-colors">
                  <span className="flex items-center gap-1 font-semibold">
                    <RotateCw className="w-3 h-3 animate-spin-slow" />
                    <span>{isCardFlipped ? 'Ver Pergunta' : 'Ver Resposta'}</span>
                  </span>
                  <span className="text-[10px] font-mono uppercase bg-slate-50 dark:bg-slate-950 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-800">
                    {flashcardDueLabel(card)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Single Card Focus Slideshow Mode */
        <div className="max-w-3xl mx-auto space-y-6">
          {currentSlideshowCard && (
            <div
              onClick={() => handleToggleFlip(currentSlideshowCard.id)}
              className={`cursor-pointer min-h-[320px] bg-gradient-to-b ${
                flippedCardIds.has(currentSlideshowCard.id)
                  ? 'from-indigo-950 via-slate-900 to-slate-950 border-indigo-500/60'
                  : 'from-slate-900 via-slate-900 to-slate-950 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:border-slate-700'
              } border rounded-3xl p-8 flex flex-col justify-between shadow-2xl transition-all duration-300 relative group`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-950/80 border border-indigo-800/60 px-3 py-1 rounded-full uppercase">
                  {currentSlideshowCard.materia || 'Geral'}
                </span>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-500">
                    {currentIndex + 1} / {filteredCards.length}
                  </span>
                  <button
                    onClick={(e) => handleDeleteCard(currentSlideshowCard.id, e)}
                    className="p-1.5 text-slate-500 dark:text-slate-500 hover:text-rose-400 rounded-xl hover:bg-slate-200 dark:bg-slate-800 transition-colors"
                    title="Excluir card"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="my-auto py-6 text-center space-y-3">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500 dark:text-slate-500 block">
                  {flippedCardIds.has(currentSlideshowCard.id) ? 'VERSO (RESPOSTA)' : 'FRENTE (PERGUNTA)'}
                </span>
                <p
                  className={`text-lg md:text-xl font-bold ${
                    flippedCardIds.has(currentSlideshowCard.id) ? 'text-indigo-200' : 'text-slate-800 dark:text-white'
                  } leading-relaxed max-w-2xl mx-auto`}
                >
                  {flippedCardIds.has(currentSlideshowCard.id)
                    ? currentSlideshowCard.verso
                    : currentSlideshowCard.frente}
                </p>
              </div>

              <div className="flex items-center justify-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-500 group-hover:text-slate-900 dark:text-indigo-400 transition-colors">
                <RotateCw className="w-3.5 h-3.5 animate-spin-slow" />
                <span>Clique em qualquer lugar para virar o cartão</span>
              </div>
            </div>
          )}

          {currentSlideshowCard && flippedCardIds.has(currentSlideshowCard.id) && (
            <div className="grid grid-cols-4 gap-2" onClick={(e) => e.stopPropagation()}>
              {([
                ['again', 'Errei'],
                ['hard', 'Difícil'],
                ['good', 'Bom'],
                ['easy', 'Fácil'],
              ] as [ReviewGrade, string][]).map(([grade, label]) => (
                <button
                  key={grade}
                  onClick={() => handleReview(currentSlideshowCard, grade)}
                  className="rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 px-2 py-3 text-xs font-bold text-slate-800 dark:text-white hover:border-indigo-500 transition-all"
                >
                  {label}
                  <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    {previewIntervalLabel(currentSlideshowCard, grade)}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between px-4">
            <button
              onClick={handlePrev}
              className="flex items-center gap-2 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 font-bold text-xs px-5 py-3 rounded-2xl transition-all"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Anterior</span>
            </button>

            <span className="text-xs font-mono text-slate-600 dark:text-slate-400">
              Cartão {currentIndex + 1} de {filteredCards.length}
            </span>

            <button
              onClick={handleNext}
              className="flex items-center gap-2 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 font-bold text-xs px-5 py-3 rounded-2xl transition-all"
            >
              <span>Próximo</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Manual Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-3">Criar Novo Flashcard</h3>{creationContext && <p className="mb-3 rounded-2xl border border-cyan-400/30 bg-cyan-500/10 p-3 text-xs leading-relaxed text-cyan-100">Guiado pela matéria em estudo: <strong>{creationContext.materialTitle || creationContext.discipline}</strong>. Escreva uma pergunta conferível no material e a resposta com suas palavras; ao salvar, o cartão fica alocado nesta aba.</p>}<div className="mb-4"><CreationOriginNote compact /></div>
            <form onSubmit={handleAddCard} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-300 mb-1">Disciplina</label>
                <input
                  type="text"
                  placeholder="Ex: Direito Constitucional"
                  value={materia}
                  onChange={(e) => setMateria(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-300 mb-1">
                  Frente (Pergunta/Conceito) *
                </label>
                <textarea
                  required
                  rows={3}
                  value={frente}
                  onChange={(e) => setFrente(e.target.value)}
                  placeholder="Ex: Qual o prazo prescricional da pretensão punitiva do Estado?"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs text-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-300 mb-1">
                  Verso (Resposta/Explicação) *
                </label>
                <textarea
                  required
                  rows={3}
                  value={verso}
                  onChange={(e) => setVerso(e.target.value)}
                  placeholder="Ex: Varia conforme a pena máxima cominada ao crime (Art. 109 do CP)."
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs text-slate-800 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-indigo-600 dark:bg-indigo-600 hover:bg-indigo-500 dark:hover:bg-indigo-500 text-white font-bold text-xs px-5 py-2.5 rounded-xl shadow-lg"
                >
                  Salvar Card
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AI Modal */}
      {showAiModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-2 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-300" />
              Gerar Flashcards com IA
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mb-4">
              Escolha uma matéria incluída na estação: a IA gera só dela, a partir dos materiais cadastrados, podendo conferir fonte pública oficial sem copiar terceiro. Confira a prévia antes de salvar na fila.
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-300 mb-1">Matéria da estação *</label>
                {stationSubjects.length > 0 ? (
                  <select
                    value={aiSubject}
                    onChange={(e) => { setAiSubject(e.target.value); setAiPreview(null); setAiError(''); }}
                    className="min-h-11 w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 dark:text-white"
                  >
                    {stationSubjects.map((d) => (
                      <option key={d.name} value={d.name}>
                        {d.name} ({d.materialCount} {d.materialCount === 1 ? 'material' : 'materiais'})
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2.5 text-xs leading-relaxed text-amber-100">
                    Nenhuma matéria com material cadastrado nesta estação ainda. Cadastre material na matéria ou crie o cartão manualmente — a IA não gera de tema solto fora do material de estudos.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-300 mb-1">Tema complementar (opcional, dentro da matéria)</label>
                <input
                  type="text"
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  placeholder="Ex.: um tópico do material em estudo"
                  className="min-h-11 w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-300 mb-1">
                  Quantidade de Cards
                </label>
                <input
                  type="number"
                  min="3"
                  max="10"
                  value={aiNumCards}
                  onChange={(e) => setAiNumCards(Number(e.target.value))}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-white"
                />
              </div>

              {aiPreview && aiPreview.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-extrabold text-white">
                    Prévia — confira antes de salvar ({aiPreview.length})
                  </p>
                  <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                    {aiPreview.map((card, idx) => (
                      <div key={idx} className="rounded-2xl border border-indigo-500/30 bg-slate-950/70 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <p className="min-w-0 text-xs font-bold text-white">{card.frente}</p>
                          <button
                            type="button"
                            aria-label={`Descartar cartão ${idx + 1} da prévia`}
                            onClick={() => setAiPreview(aiPreview.filter((_, i) => i !== idx))}
                            className="shrink-0 rounded-lg p-1 text-slate-400 hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-300">{card.verso}</p>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={saveAiPreview}
                    className="w-full rounded-2xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-4 py-3 text-xs font-extrabold text-white"
                  >
                    Salvar {aiPreview.length} na fila de revisão
                  </button>
                </div>
              )}

              {aiError && (
                <div className="p-3 bg-rose-950/80 border border-rose-800 text-rose-300 text-xs rounded-xl">
                  {aiError}
                  <span className="mt-1 block font-bold">
                    Sem ficar no meio do caminho: crie manual desta matéria ou tente a IA de novo.
                  </span>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  onClick={() => setShowAiModal(false)}
                  className="px-4 py-2 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white"
                >
                  Cancelar
                </button>
                <button
                  disabled={loadingAi || !aiSubject || stationSubjects.length === 0 || isGuest}
                  onClick={() => void handleGenerateAiCards()}
                  className="flex items-center gap-2 bg-indigo-600 dark:bg-indigo-600 hover:bg-indigo-500 dark:hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-xs px-5 py-2.5 rounded-xl shadow-lg"
                >
                  {loadingAi ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Gerando...</span>
                    </>
                  ) : (
                    <span>Gerar Cards</span>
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
