import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CourseData, MaterialItem, SimuladoItem, Flashcard } from '../types';
import { EditalView } from './EditalView';
import { GradeView } from './GradeView';
import { ProvasView } from './ProvasView';
import { ProvaComentadaView } from './ProvaComentadaView';
import { ResumoRelampagoView } from './ResumoRelampagoView';
import { RedacaoView } from './RedacaoView';
import { MindMapView } from './MindMapView';
import { StationProgress } from './StationProgress';
import { QuestaoDoDia } from './QuestaoDoDia';
import { FlashcardsView } from './FlashcardsView';
import { CadernoView } from './CadernoView';
import { TafView } from './TafView';
import { PomodoroTimer } from './PomodoroTimer';
import { StationTitle, StationBadge, BancaBadge, StationCounters } from './StationTitle';
import { StationCreationTrail, type StationCreationTab, type StudyCreationContext, type StudyCreationKind } from './StationCreationSystem';
import { SynapseShield } from './SynapseShield';
import { countDueFlashcards } from '../utils/flashcardFsrs';
import { goToDestination } from '../utils/navigationFeedback';

const CommunityChat = React.lazy(() => import('./CommunityChat').then((m) => ({ default: m.CommunityChat })));

const TAB_LABELS: Record<StationCreationTab, string> = {
  grade: 'Grade & Mídias',
  edital: 'Edital Verticalizado',
  provas: 'Provas & Simulados',
  'prova-comentada': 'Prova Comentada',
  'resumo-relampago': 'Resumo Relâmpago',
  redacao: 'Redação',
  mapa: 'Mapa Mental',
  flashcards: 'Flashcards',
  caderno: 'Caderno de Notas',
  taf: 'Calculadora TAF',
  pomodoro: 'Pomodoro',
  comunidade: 'Comunidade',
};
import {
  ArrowLeft,
  FileText,
  PlaySquare,
  FileCheck2,
  BookOpenCheck,
  Zap,
  Network,
  Layers,
  BookOpen,
  Activity,
  Timer,
  BarChart3,
  Sparkles,
  PenLine,
  Search,
  MessagesSquare,
} from 'lucide-react';

interface CourseViewProps {
  course: CourseData;
  simulados: SimuladoItem[];
  flashcards: Flashcard[];
  notesText: string;
  onUpdateCourse: (updated: CourseData) => void;
  onUpdateSimulados: (updated: SimuladoItem[]) => void;
  onUpdateFlashcards: (updated: Flashcard[]) => void;
  onSaveNotes: (text: string) => void;
  onOpenMedia: (item: MaterialItem) => void;
  onDailyTimeUpdated: () => void;
  isGuest?: boolean;
  isSuperAdmin?: boolean;
  currentUserId?: string;
  userRole?: 'admin' | 'student' | 'guest';
  /** Pedido vindo do material aberto: criar mapa/flashcards com contexto. */
  creationRequest?: { kind: StudyCreationKind; context: StudyCreationContext; nonce: number } | null;
  /** Pedido vindo do Início (Revisão do Dia): abrir direto na aba certa. */
  tabRequest?: { tab: StationCreationTab; discipline?: string; nonce: number } | null;
}

export const CourseView: React.FC<CourseViewProps> = ({
  course,
  simulados,
  flashcards,
  notesText,
  onUpdateCourse,
  onUpdateSimulados,
  onUpdateFlashcards,
  onSaveNotes,
  onOpenMedia,
  onDailyTimeUpdated,
  isGuest = false,
  isSuperAdmin = false,
  currentUserId,
  userRole = 'guest',
  creationRequest = null,
  tabRequest = null,
}) => {
  // Editar conteúdo: só autor da estação ou super admin designado.
  // Aluno em estação publicada e visitante na prévia só estudam.
  const canEditContent = !isGuest && (isSuperAdmin || (Boolean(course.authorId) && course.authorId === currentUserId));
  // Matérias incluídas na estação: mesma lógica da trilha — só entra
  // matéria com material cadastrado, na ordem cadastrada da estação.
  const stationSubjects = useMemo(() => {
    const normalize = (value: string) => value.trim().toLocaleLowerCase('pt-BR');
    const map = new Map<string, { name: string; order: number; materials: { title: string; excerpt?: string }[] }>();
    (course.disciplines || []).forEach((disc, index) => {
      const name = disc.name?.trim();
      if (name) map.set(normalize(name), { name, order: index, materials: [] });
    });
    (course.materials || []).forEach((m, index) => {
      const rawName = m.category?.trim() || 'Sem disciplina';
      const key = normalize(rawName);
      const entry = map.get(key) || { name: rawName, order: 10000 + index, materials: [] };
      entry.materials.push({
        title: m.title,
        excerpt: m.type === 'text' && m.data?.trim() ? m.data.trim().slice(0, 4000) : undefined,
      });
      map.set(key, entry);
    });
    return [...map.values()]
      .filter((d) => d.materials.length > 0)
      .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'pt-BR'))
      .map((d) => ({ name: d.name, materialCount: d.materials.length, materials: d.materials.slice(0, 60) }));
  }, [course.disciplines, course.materials]);
  const [globalSearch, setGlobalSearch] = useState('');
  const [activeTab, setActiveTab] = useState<StationCreationTab>('edital');
  const [creationContext, setCreationContext] = useState<StudyCreationContext | null>(null);
  const [creationNonce, setCreationNonce] = useState(0);
  const [gradeDisciplineRequest, setGradeDisciplineRequest] = useState<{ discipline: string; nonce: number } | null>(null);
  const lastRequestNonce = useRef(0);
  const lastTabNonce = useRef(0);
  const [chatUnread, setChatUnread] = useState(0);

  // Selo discreto de não lidas: conferência leve (últimas 10) ao abrir
  // a estação, sem escuta global. Sem regras publicadas, fica em zero.
  useEffect(() => {
    if (isGuest || !currentUserId || (userRole === 'guest' && !isSuperAdmin)) return;
    let alive = true;
    (async () => {
      try {
        const [{ collection, getDocs, limit, orderBy, query }, { db }, { chatLastReadKey }] = await Promise.all([
          import('firebase/firestore'), import('../lib/firebase'), import('./CommunityChat'),
        ]);
        const lastRead = Number(localStorage.getItem(chatLastReadKey(course.id, currentUserId)) || 0);
        if (!lastRead) return;
        const snap = await getDocs(query(
          collection(db, 'stations', course.id, 'chatMessages'),
          orderBy('createdAt', 'desc'), limit(10)
        ));
        const count = snap.docs.filter((d) => {
          const ts = d.data().createdAt;
          const ms = ts && typeof ts.toMillis === 'function' ? ts.toMillis() : 0;
          return ms > lastRead && d.data().authorId !== currentUserId && d.data().status === 'visible';
        }).length;
        if (alive) setChatUnread(count);
      } catch { /* gate de regras: sem selo */ }
    })();
    return () => { alive = false; };
  }, [course.id, currentUserId, isGuest, isSuperAdmin, userRole]);

  // Feedback de navegação (30/12/2026): a Questão do Dia fica acima do
  // conteúdo da aba, então trocar de aba sem rolar escondia a ação.
  // Agora o toque rola suave até o conteúdo da aba e acende o destino.
  const selectTab = (tab: StationCreationTab, label = TAB_LABELS[tab]) => {
    setActiveTab(tab);
    goToDestination('station-tab-content', label);
  };

  const openCreation = (kind: StudyCreationKind, context: StudyCreationContext) => {
    const normalize = (value: string) =>
      value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const disciplineKey = normalize(context.discipline);
    const sourceMaterials = (course.materials || [])
      .filter(
        (m) =>
          m.id === context.materialId ||
          normalize(m.category?.trim() || 'Sem disciplina') === disciplineKey
      )
      .sort((a, b) => Number(b.id === context.materialId) - Number(a.id === context.materialId))
      .slice(0, 60)
      .map((m) => ({
        id: m.id,
        title: m.title,
        type: m.type,
        url: m.url,
        excerpt:
          m.type === 'text' && m.data?.trim() ? m.data.trim().slice(0, 4000) : undefined,
      }));
    setCreationContext({
      ...context,
      autoCreate: true,
      stationTitle: course.title,
      banca: course.banca,
      sourceMaterials,
    });
    setCreationNonce((n) => n + 1);
    selectTab(
      kind,
      `${TAB_LABELS[kind]} · ${context.discipline}`
    );
  };

  useEffect(() => {
    if (creationRequest && creationRequest.nonce !== lastRequestNonce.current) {
      lastRequestNonce.current = creationRequest.nonce;
      openCreation(creationRequest.kind, creationRequest.context);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [creationRequest]);

  useEffect(() => {
    if (tabRequest && tabRequest.nonce !== lastTabNonce.current) {
      lastTabNonce.current = tabRequest.nonce;
      if (tabRequest.tab === 'grade' && tabRequest.discipline) {
        setGradeDisciplineRequest({ discipline: tabRequest.discipline, nonce: tabRequest.nonce });
      }
      selectTab(
        tabRequest.tab,
        tabRequest.discipline
          ? `${TAB_LABELS[tabRequest.tab]} · ${tabRequest.discipline}`
          : TAB_LABELS[tabRequest.tab]
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabRequest]);

  const handleBack = () => {
    if (typeof (window as any).closeCourse === 'function') {
      (window as any).closeCourse();
    }
  };

  const completedMaterials = course.materials?.filter((m) => m.completed).length || 0;
  const totalMaterials = course.materials?.length || 0;
  const progressPercent = totalMaterials > 0 ? Math.round((completedMaterials / totalMaterials) * 100) : 0;

  return (
    <div id="course-view" className="w-full min-w-0 space-y-6 pb-6">
      {/* Top Navigation & Station Header */}
      <div className="syn-station-hero min-w-0 px-4 pb-5 pt-5 sm:px-6 sm:pt-7 lg:px-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex w-full min-w-0 items-start gap-3">
            <button
              onClick={handleBack}
              className="shrink-0 p-2.5 bg-slate-200 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white dark:hover:bg-indigo-600 text-slate-800 dark:text-slate-200 rounded-2xl border border-slate-300 dark:border-slate-700 transition-all flex items-center gap-1.5 text-xs font-bold cursor-pointer"
              title="Voltar ao Painel de Estações"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>
            <div className="min-w-0 flex-1">
              <div className="mb-3 flex items-center gap-3"><SynapseShield className="h-12 w-12 shrink-0" /><div className="min-w-0"><p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-cyan-300">Estação · centro de criação</p><p className="text-xs text-slate-400">Organizada pelo edital, sem elemento solto.</p></div></div>
              <BancaBadge banca={course.banca} fallback="Banca Geral" />
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                {(course.demoType === 'pcmg-teste' || /pr[ée]via/i.test(course.title)) && (
                  <StationBadge>Prévia</StationBadge>
                )}
                <span className="min-w-0 max-w-full flex-1 truncate text-[10px] font-semibold text-slate-600 dark:text-slate-400 font-mono">
                  ID: {course.id}
                </span>
              </div>
              <StationTitle title={course.title} size="lg" className="mt-1" />
              <StationCounters
                materials={totalMaterials}
                questions={simulados.reduce((sum, sim) => sum + (sim.questoes?.length || 0), 0)}
                className="mt-2"
              />
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono">
            <div className="text-right">
              <span className="text-slate-600 dark:text-slate-400 block text-[10px]">Evolução Geral</span>
              <span className="text-indigo-300 font-bold text-sm">{progressPercent}% Concluído</span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-indigo-950 border border-indigo-800 flex items-center justify-center font-bold text-cyan-400">
              {progressPercent}%
            </div>
          </div>
        </div>

        <StationProgress course={course} simulados={simulados} flashcards={flashcards} />
      </div>

      <StationCreationTrail
        disciplines={course.disciplines?.length || new Set((course.materials || []).map((m) => m.category?.trim()).filter(Boolean)).size}
        materials={totalMaterials}
        completedMaterials={completedMaterials}
        questions={simulados.reduce((sum, sim) => sum + (sim.questoes?.length || 0), 0)}
        simulados={simulados.length}
        flashcards={flashcards.length}
        dueFlashcards={countDueFlashcards(flashcards)}
        hasTaf={Boolean(course.taf?.hasTaf && course.taf.tests.length > 0)}
        isPreview={course.demoType === 'pcmg-teste' || /pr[ée]via/i.test(course.title)}
        onSelect={(tab) => selectTab(tab)}
      />

      <div className="px-4 sm:px-6 lg:px-8">

                <div className="mb-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar materiais por título ou descrição..."
              value={globalSearch}
              onChange={(e) => {
                setGlobalSearch(e.target.value);
                if (e.target.value && activeTab !== 'grade') {
                  setActiveTab('grade');
                }
              }}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-800 dark:text-white placeholder-slate-500 pl-10 pr-4 py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
            />
          </div>
        </div>
        {/* Trilha de abas: Base -> Treino -> Criação -> Corpo e foco */}
        <div className="syn-tabbar flex max-w-full items-center gap-2 overflow-x-auto overscroll-x-contain pb-1 scrollbar-none" role="tablist" aria-label="Abas da estação">
          <span className="syn-tab-group-label shrink-0 self-center">Base</span>
          <button
            onClick={() => selectTab('grade')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
              activeTab === 'grade'
                ? 'bg-indigo-600 dark:bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white border border-slate-200 dark:border-slate-800'
            }`}
          >
            <PlaySquare className="w-4 h-4" />
            <span>Grade & Mídias ({totalMaterials})</span>
          </button>

          <button
            onClick={() => selectTab('edital')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
              activeTab === 'edital'
                ? 'bg-indigo-600 dark:bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white border border-slate-200 dark:border-slate-800'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Edital Verticalizado</span>
          </button>

          <span className="syn-tab-group-label shrink-0 self-center">Treino</span>
          <button
            onClick={() => selectTab('provas')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
              activeTab === 'provas'
                ? 'bg-indigo-600 dark:bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white border border-slate-200 dark:border-slate-800'
            }`}
          >
            <FileCheck2 className="w-4 h-4" />
            <span>Provas & Simulados ({simulados.length})</span>
          </button>

          <button
            onClick={() => selectTab('prova-comentada')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
              activeTab === 'prova-comentada'
                ? 'bg-indigo-600 dark:bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white border border-slate-200 dark:border-slate-800'
            }`}
          >
            <BookOpenCheck className="w-4 h-4" />
            <span>Prova Comentada</span>
          </button>

          <span className="syn-tab-group-label shrink-0 self-center">Criação</span>
          <button
            onClick={() => selectTab('resumo-relampago')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
              activeTab === 'resumo-relampago'
                ? 'bg-indigo-600 dark:bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white border border-slate-200 dark:border-slate-800'
            }`}
          >
            <Zap className="w-4 h-4" />
            <span>Resumo Relâmpago</span>
          </button>

          <button
            onClick={() => selectTab('redacao')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
              activeTab === 'redacao'
                ? 'bg-indigo-600 dark:bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white border border-slate-200 dark:border-slate-800'
            }`}
          >
            <PenLine className="w-4 h-4" />
            <span>Redação</span>
          </button>

          <button
            onClick={() => selectTab('mapa')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
              activeTab === 'mapa'
                ? 'bg-indigo-600 dark:bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white border border-slate-200 dark:border-slate-800'
            }`}
          >
            <Network className="w-4 h-4" />
            <span>Mapa Mental</span>
          </button>

          <button
            onClick={() => selectTab('flashcards')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
              activeTab === 'flashcards'
                ? 'bg-indigo-600 dark:bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white border border-slate-200 dark:border-slate-800'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Flashcards ({flashcards.length})</span>
          </button>

          <button
            onClick={() => selectTab('caderno')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
              activeTab === 'caderno'
                ? 'bg-indigo-600 dark:bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white border border-slate-200 dark:border-slate-800'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Caderno de Notas</span>
          </button>

          <span className="syn-tab-group-label shrink-0 self-center">Corpo e foco</span>
          <button
            onClick={() => selectTab('taf')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
              activeTab === 'taf'
                ? 'bg-indigo-600 dark:bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white border border-slate-200 dark:border-slate-800'
            }`}
          >
            <Activity className="w-4 h-4" />
            <span>Calculadora TAF</span>
          </button>

          <button
            onClick={() => selectTab('pomodoro')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
              activeTab === 'pomodoro'
                ? 'bg-indigo-600 dark:bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white border border-slate-200 dark:border-slate-800'
            }`}
          >
            <Timer className="w-4 h-4" />
            <span>Pomodoro</span>
          </button>

          <span className="syn-tab-group-label shrink-0 self-center">Comunidade</span>
          <button
            onClick={() => { setChatUnread(0); selectTab('comunidade'); }}
            className={`relative flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
              activeTab === 'comunidade'
                ? 'bg-indigo-600 dark:bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white border border-slate-200 dark:border-slate-800'
            }`}
          >
            <MessagesSquare className="w-4 h-4" />
            <span>Comunidade</span>
            {chatUnread > 0 && (
              <span aria-label={`${chatUnread} mensagens não lidas`} className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950">
                {chatUnread > 9 ? '9+' : chatUnread}
              </span>
            )}
          </button>
        </div>
      </div>

      <div className="space-y-6 px-4 sm:px-6 lg:px-8">
      {/* Questão do Dia: só na prévia PC MG, de onde saem as questões reais. */}
      {(course.demoType === 'pcmg-teste' || course.id.startsWith('estacao-pcmg-teste-')) && (
        <QuestaoDoDia
          isGuest={isGuest}
          flashcards={flashcards}
          onUpdateFlashcards={onUpdateFlashcards}
          onOpenComentada={() => selectTab('prova-comentada')}
        />
      )}

      {/* Conteúdo da aba: destino do feedback de navegação. A Questão do
          Dia fica acima; ao trocar de aba a tela rola até aqui e acende. */}
      <div
        key={activeTab}
        id="station-tab-content"
        aria-label={TAB_LABELS[activeTab]}
        className="syn-page-enter syn-nav-destination min-w-0"
      >
      {activeTab === 'grade' && (
        <GradeView
          canEditContent={canEditContent}
          course={course}
          onUpdateCourse={onUpdateCourse}
          onOpenMedia={onOpenMedia}
          globalSearchQuery={globalSearch}
          onClearGlobalSearch={() => setGlobalSearch('')}
          onCreateFromStudy={openCreation}
          disciplineRequest={gradeDisciplineRequest}
        />
      )}

      {activeTab === 'edital' && (
        <EditalView course={course} simulados={simulados} onUpdateCourse={onUpdateCourse} onCreateFromStudy={openCreation} />
      )}

      {activeTab === 'provas' && (
        <ProvasView
          course={course}
          simulados={simulados}
          onUpdateSimulados={onUpdateSimulados}
          onOpenProvaComentada={() => selectTab('prova-comentada')}
        />
      )}

      {activeTab === 'prova-comentada' && (
        <ProvaComentadaView course={course} onOpenMedia={onOpenMedia} />
      )}

      {activeTab === 'resumo-relampago' && (
        <ResumoRelampagoView
          course={course}
          flashcards={flashcards}
          onUpdateFlashcards={onUpdateFlashcards}
          isGuest={isGuest}
        />
      )}

      {activeTab === 'redacao' && (
        <RedacaoView
          course={course}
          flashcards={flashcards}
          onUpdateFlashcards={onUpdateFlashcards}
          isGuest={isGuest}
          currentUserId={currentUserId}
        />
      )}

      {activeTab === 'mapa' && (
        <MindMapView
          course={course}
          onOpenMedia={onOpenMedia}
          isGuest={isGuest}
          creationContext={creationContext}
          creationNonce={creationNonce}
          onClearCreationContext={() => setCreationContext(null)}
          flashcards={flashcards}
          onUpdateFlashcards={onUpdateFlashcards}
          onOpenProvaComentada={() => selectTab('prova-comentada')}
        />
      )}

      {activeTab === 'flashcards' && (
        <FlashcardsView
          isGuest={isGuest}
          flashcards={flashcards}
          onUpdateFlashcards={onUpdateFlashcards}
          onOpenMedia={onOpenMedia}
          creationContext={creationContext}
          creationNonce={creationNonce}
          onClearCreationContext={() => setCreationContext(null)}
          stationSubjects={stationSubjects}
          stationTitle={course.title}
          stationBanca={course.banca}
        />
      )}

      {activeTab === 'caderno' && (
        <CadernoView
          notesText={notesText}
          onSaveNotes={onSaveNotes}
          courseTitle={course.title}
        />
      )}

      {activeTab === 'taf' && <TafView course={course} />}

      {activeTab === 'pomodoro' && (
        <div className="syn-pomodoro min-w-0"><PomodoroTimer onDailyTimeUpdated={onDailyTimeUpdated} /></div>
      )}

      {activeTab === 'comunidade' && (
        <React.Suspense fallback={<div className="syn-empty p-8 text-center text-sm">Carregando comunidade…</div>}>
          <CommunityChat
            stationId={course.id}
            stationTitle={course.title}
            subjects={stationSubjects.map((d) => d.name)}
            isGuest={isGuest}
            isSuperAdmin={isSuperAdmin}
            currentUserId={currentUserId}
            userRole={userRole}
          />
        </React.Suspense>
      )}
      </div>
      </div>
    </div>
  );
};
