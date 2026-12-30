import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CourseData, MaterialItem, SimuladoItem, Flashcard } from './types';
import {
  getCoursesFromStorage,
  saveCourse,
  deleteCourse as dbDeleteCourse,
  getActiveCourseId,
  setActiveCourseId,
  getMeta,
  saveMeta,
  getDailyTime,
  getCourse,
  createUnifiedStation,
  ensureTestStationPcMgCurrent,
  loadFromFirestore,
} from './utils/storage';
import { extractEmbedUrl, openCoupledWindow, isHttpUrl } from './utils/media';
import { callGeminiAPI } from './utils/gemini';
import { Header } from './components/Header';
import { useAuth } from './components/AuthContext';
import { isSuperAdminEmail } from './lib/firebase';
import { UserManagementModal } from './components/UserManagementModal';
import { FloatingAIAssistant } from './components/FloatingAIAssistant';
import { Dashboard } from './components/Dashboard';
import { PresentationPage } from './components/PresentationPage';
import { PlansPixSupport } from './components/PlansPixSupport';
import { StationCatalog } from './components/StationCatalog';
import {
  StationDoc,
  courseFromStation,
  loadStationProgress,
  saveStationProgress,
  submitStationForApproval,
} from './utils/stations';
import { CourseView } from './components/CourseView';
import type { StationCreationTab, StudyCreationContext, StudyCreationKind } from './components/StationCreationSystem';
import { CreationOriginNote } from './components/StationCreationSystem';
import { GeminiAssistantModal } from './components/GeminiAssistantModal';
import { GoogleWorkspaceModal } from './components/GoogleWorkspaceModal';
import { Sidebar } from './components/Sidebar';
import { PomodoroTimer } from './components/PomodoroTimer';
import { MusicWidget } from './components/MusicWidget';
import { ExternalSourceWindow } from './components/ExternalSourceWindow';
import { FloatingStudyCalendar } from './components/FloatingStudyCalendar';
import { NotebookLMSynapseBridge } from './components/NotebookLMSynapseBridge';
import { ConnectionsModal } from './components/ConnectionsModal';
import { ServiceLoginModal } from './components/ServiceLoginModal';
import { CheckCircle2, AlertTriangle, Info, X, Home, Layers, NotebookPen, Sparkles, Wrench, Headphones, CalendarDays, Bot, Timer, Radar, ChevronLeft, ChevronRight } from 'lucide-react';
import { ModalShell, btnPrimary, btnGhost } from './components/ui';
import { lerMemoriaQuestaoDoDia, QUESTAO_EVENT } from './utils/questaoDoDiaMemory';
import {
  announceNavigation,
  goToDestination,
  prefersReducedMotion,
  NAVIGATION_FEEDBACK_EVENT,
  type NavigationFeedbackDetail,
} from './utils/navigationFeedback';

export async function fileToBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:${file.type || 'application/octet-stream'};base64,${btoa(binary)}`;
}

interface ToastMessage {
  id: string;
  text: string;
  type: 'success' | 'warning' | 'info';
}

type MainPage = 'home' | 'stations' | 'preview' | 'radar' | 'tools' | 'plans';

export default function App() {
  const { user, isSuperAdmin, role, loginWithGoogle } = useAuth();
  // Gestão/visual completo: só super admin designado (lista em lib/firebase).
  const isAdmin = isSuperAdmin && isSuperAdminEmail(user?.email);
  // Fase 1 (decisão do Renan): visitante vê o catálogo, só estuda cadastrado.
  // Exceção (07/12/2026, reafirmada 13/12): estação prévia PC MG aberta ao visitante.
  const isGuest = !user || user.uid === 'guest_synapse_user' || Boolean((user as any).isGuest);
  const isDemoCourse = (c: CourseData | null | undefined) =>
    Boolean(c?.isDemo && c.source !== 'catalog');
  const [courses, setCourses] = useState<CourseData[]>(() => {
    // Estação prévia PC MG já salva recebe o conteúdo semeado novo
    // (uma vez por versão, preservando progresso e materiais do aluno).
    ensureTestStationPcMgCurrent();
    return getCoursesFromStorage();
  });
  const [activeCourseId, setActiveCourseIdState] = useState<string | null>(() => getActiveCourseId());

  // Station Metadata
  const [activeCourse, setActiveCourse] = useState<CourseData | null>(null);
  const [simulados, setSimulados] = useState<SimuladoItem[]>([]);
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [notesText, setNotesText] = useState<string>('');

  // Daily Time
  const [dailyTime, setDailyTime] = useState(getDailyTime());

  // Media Panel & In-App Web Browser
  const [activeMediaItem, setActiveMediaItem] = useState<MaterialItem | null>(null);
  const [creationRequest, setCreationRequest] = useState<{
    kind: StudyCreationKind;
    context: StudyCreationContext;
    nonce: number;
  } | null>(null);
  const [inAppWebItem, setInAppWebItem] = useState<{ url: string; title?: string } | null>(null);
  // Revisão do Dia: abrir a estação já na aba certa (flashcards/resumo/grade).
  const [stationTabRequest, setStationTabRequest] = useState<{
    tab: StationCreationTab;
    discipline?: string;
    nonce: number;
  } | null>(null);

  // Modals & Floating Pomodoro
  const [showNewCourseModal, setShowNewCourseModal] = useState(false);
  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [newCourseBanca, setNewCourseBanca] = useState('');
  const [newCourseVagas, setNewCourseVagas] = useState('');
  const [showGeminiModal, setShowGeminiModal] = useState(false);
  const [showWorkspaceModal, setShowWorkspaceModal] = useState(false);
  const [showUserManagementModal, setShowUserManagementModal] = useState(false);
  const [showConnectionsModal, setShowConnectionsModal] = useState(false);
  const [showServiceLoginModal, setShowServiceLoginModal] = useState(false);
  const [serviceLoginInitialTab, setServiceLoginInitialTab] = useState<'music' | 'gemini' | 'llamafile'>('music');
  const [geminiInitialMessage, setGeminiInitialMessage] = useState('');
  const [toolPanel, setToolPanel] = useState<'music' | 'calendar' | 'ai' | 'pomodoro' | null>(null);
  // Player e assistente flutuantes (29/12/2026): montados uma vez só,
  // recolhíveis e acima da barra inferior, sem duplicar estado/iframe.
  const [floatingTool, setFloatingTool] = useState<'music' | 'ai' | null>(null);
  const [floatingDockCollapsed, setFloatingDockCollapsed] = useState<boolean>(() => {
    try { return localStorage.getItem('synapse_floating_tools_collapsed') === 'true'; } catch { return false; }
  });
  const toggleFloatingTool = useCallback((tool: 'music' | 'ai') => {
    setFloatingDockCollapsed(false);
    try { localStorage.setItem('synapse_floating_tools_collapsed', 'false'); } catch {}
    setFloatingTool((prev) => (prev === tool ? null : tool));
  }, []);
  const setFloatingDock = useCallback((collapsed: boolean) => {
    setFloatingDockCollapsed(collapsed);
    try { localStorage.setItem('synapse_floating_tools_collapsed', String(collapsed)); } catch {}
    if (collapsed) setFloatingTool(null);
  }, []);
  useEffect(() => {
    if (!floatingTool) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFloatingTool(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [floatingTool]);
  // Assistente guarda a Questão do Dia: selo discreto no dock quando
  // pendente, sem pop-up e sem notificação fora do app.
  const [questaoDiaPendente, setQuestaoDiaPendente] = useState<boolean>(() => {
    try { return lerMemoriaQuestaoDoDia().pendenteHoje; } catch { return false; }
  });
  useEffect(() => {
    const refresh = () => {
      try { setQuestaoDiaPendente(lerMemoriaQuestaoDoDia().pendenteHoje); } catch {}
    };
    window.addEventListener(QUESTAO_EVENT, refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener(QUESTAO_EVENT, refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  // Feedback de navegação (30/12/2026): aviso transitório do destino +
  // faixa de progresso no topo, para a troca de página/aba ser visível
  // mesmo com a Questão do Dia sempre aparente. Some sozinho, não cobre
  // conteúdo (acima da barra inferior, sem capturar toque).
  const [navFeedback, setNavFeedback] = useState<NavigationFeedbackDetail | null>(null);
  useEffect(() => {
    let timer = 0;
    const onNav = (e: Event) => {
      const detail = (e as CustomEvent<NavigationFeedbackDetail>).detail;
      if (!detail?.label) return;
      setNavFeedback(detail);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setNavFeedback(null), 2100);
    };
    window.addEventListener(NAVIGATION_FEEDBACK_EVENT, onNav);
    return () => {
      window.removeEventListener(NAVIGATION_FEEDBACK_EVENT, onNav);
      window.clearTimeout(timer);
    };
  }, []);
  const renderNavFeedback = () =>
    navFeedback ? (
      <>
        <div
          key={`progress-${navFeedback.nonce}`}
          aria-hidden="true"
          className="syn-nav-progress pointer-events-none fixed inset-x-0 top-0 z-[90] h-1"
        />
        <div
          key={`pill-${navFeedback.nonce}`}
          role="status"
          aria-live="polite"
          className="syn-nav-pill pointer-events-none fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-1/2 z-[90] flex max-w-[calc(100vw-9.5rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-cyan-400/45 bg-slate-950/92 px-4 py-2.5 text-xs font-extrabold text-white shadow-[0_16px_42px_rgba(0,0,0,.55),0_0_24px_rgba(34,211,238,.28)] backdrop-blur-xl lg:bottom-6"
        >
          <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-cyan-300 shadow-[0_0_10px_rgba(34,211,238,.9)]" />
          <span className="min-w-0 truncate">Você está em: {navFeedback.label}</span>
        </div>
      </>
    ) : null;
  const [showPomodoroModal, setShowPomodoroModal] = useState(false);
  const [isPomodoroMinimized, setIsPomodoroMinimized] = useState(false);
  const [pomodoroState, setPomodoroState] = useState<{
    isRunning: boolean;
    mode: 'focus' | 'shortBreak' | 'longBreak';
    timeLeft: number;
  }>({
    isRunning: false,
    mode: 'focus',
    timeLeft: 1500,
  });

  // Collapsible Sidebar State
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('synapse_sidebar_collapsed') === 'true';
  });

  const handleToggleSidebar = useCallback(() => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('synapse_sidebar_collapsed', String(next));
      return next;
    });
  }, []);

  // Gaveta da sidebar em tela estreita (< lg): fechada por padrão para o
  // conteúdo ocupar a largura toda; abre pelo botão de menu do Header.
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Página de apresentação (20/12/2026): visitante novo chega nela e
  // entra sem bloqueio ("Conhecer sem cadastro"); aluno logado vai
  // direto ao painel. Quem já entrou nesta sessão não vê de novo.
  const [enteredPlatform, setEnteredPlatform] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('synapse_entered') === 'true';
    } catch {
      return false;
    }
  });
  // Sessão Google salva no aparelho: espera a autenticação resolver
  // antes de mostrar a apresentação, para aluno logado não piscar nela.
  const [authWaitDone, setAuthWaitDone] = useState<boolean>(() => {
    try {
      return !Object.keys(localStorage).some((k) => k.startsWith('firebase:authUser'));
    } catch {
      return true;
    }
  });
  useEffect(() => {
    if (authWaitDone) return;
    const t = window.setTimeout(() => setAuthWaitDone(true), 2500);
    return () => window.clearTimeout(t);
  }, [authWaitDone]);
  const enterPlatform = useCallback(() => {
    try {
      sessionStorage.setItem('synapse_entered', 'true');
    } catch {}
    setEnteredPlatform(true);
  }, []);
  useEffect(() => {
    if (!isGuest) enterPlatform();
  }, [isGuest, enterPlatform]);
  // Valores num lugar só (28/12/2026): tela Planos, aberta por interesse
  // (estação, criar/solicitar estação, plano de estudos) ou botão discreto.
  const [showPlans, setShowPlans] = useState(false);
  const [mainPage, setMainPage] = useState<MainPage>('home');
  const [plansNotice, setPlansNotice] = useState('');
  const openPlans = useCallback((notice = '') => {
    enterPlatform();
    setPlansNotice(notice);
    setMainPage('plans');
    setShowPlans(true);
    announceNavigation('Planos');
  }, [enterPlatform]);

  // Retorno da janela interna (aula/material/fonte): a tela de origem
  // (estação na aba Grade & Mídias, ou Painel Geral) fica montada e oculta
  // atrás da janela, então aba, filtro por disciplina e busca se mantêm.
  // A rolagem precisa ser guardada nos dois possíveis roladores: o <main>
  // tem overflow-y-auto, mas a raiz usa min-h-screen (não h-screen), então
  // quem realmente rola a página é a janela/documento e main.scrollTop
  // fica em 0. Guardar só o <main> fazia o Voltar cair no topo.
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const savedScrollRef = useRef<{ main: number; window: number } | null>(null);

  // Cada item da barra abre a própria página no topo (28/12/2026):
  // trocar de página não mantém a rolagem da anterior.
  useEffect(() => {
    requestAnimationFrame(() => {
      if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0;
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    });
  }, [mainPage, showPlans, activeCourseId]);

  const captureMainScroll = useCallback(() => {
    savedScrollRef.current = {
      main: mainScrollRef.current?.scrollTop ?? 0,
      window: window.scrollY,
    };
    // A janela interna abre no topo do campo principal.
    requestAnimationFrame(() => {
      if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0;
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    });
  }, []);

  // Do material aberto para a aba de criação, com contexto da matéria.
  const handleCreateFromMedia = useCallback(
    (kind: StudyCreationKind, context: StudyCreationContext) => {
      setActiveMediaItem(null);
      setInAppWebItem(null);
      savedScrollRef.current = null;
      setCreationRequest({ kind, context, nonce: Date.now() });
      requestAnimationFrame(() => {
        if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0;
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      });
    },
    []
  );

  const handleBackFromSource = useCallback(() => {
    setActiveMediaItem(null);
    setInAppWebItem(null);
    const saved = savedScrollRef.current;
    savedScrollRef.current = null;
    if (saved !== null) {
      const restore = () => {
        if (mainScrollRef.current) mainScrollRef.current.scrollTop = saved.main;
        window.scrollTo({ top: saved.window, behavior: 'instant' as ScrollBehavior });
      };
      // A origem sai do display:none no mesmo render; restaurar em frames
      // seguintes e repetir por alguns instantes cobre o navegador
      // limitando a rolagem enquanto a altura da grade ainda se restabelece
      // (animação de entrada, imagens e layout da lista longa).
      requestAnimationFrame(() => {
        requestAnimationFrame(restore);
      });
      window.setTimeout(restore, 80);
      window.setTimeout(restore, 200);
    }
  }, []);

  // Keep references for stable window and event callbacks
  const activeCourseIdRef = useRef(activeCourseId);
  activeCourseIdRef.current = activeCourseId;

  const notesTextRef = useRef(notesText);
  notesTextRef.current = notesText;

  // Stable Global Custom Event Listeners
  useEffect(() => {
    const handleOpenGemini = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      if (customEvent.detail) {
        setGeminiInitialMessage(customEvent.detail);
      }
      setShowGeminiModal(true);
    };

    const handleOpenConnections = () => setShowConnectionsModal(true);

    const handleOpenServiceLogin = (e: Event) => {
      const customEvent = e as CustomEvent<{ tab?: 'music' | 'gemini' | 'llamafile' }>;
      if (customEvent.detail?.tab) {
        setServiceLoginInitialTab(customEvent.detail.tab);
      }
      setShowServiceLoginModal(true);
    };

    const handleOpenInAppWeb = (e: Event) => {
      const customEvent = e as CustomEvent<{ url: string; title?: string }>;
      if (customEvent.detail && isHttpUrl(customEvent.detail.url)) {
        captureMainScroll();
        setInAppWebItem({
          url: customEvent.detail.url,
          title: customEvent.detail.title || 'Portal do Concurso',
        });
      }
    };

    window.addEventListener('open-gemini-chat', handleOpenGemini);
    window.addEventListener('open-connections-modal', handleOpenConnections);
    window.addEventListener('open-service-login', handleOpenServiceLogin);
    window.addEventListener('open-inapp-web', handleOpenInAppWeb);
    const handleOpenToolsCalendar = () => { setShowPlans(false); setMainPage('tools'); setToolPanel('calendar'); goToDestination('syn-tools-panel', 'Agenda'); };
    window.addEventListener('open-floating-calendar', handleOpenToolsCalendar);

    return () => {
      window.removeEventListener('open-gemini-chat', handleOpenGemini);
      window.removeEventListener('open-connections-modal', handleOpenConnections);
      window.removeEventListener('open-service-login', handleOpenServiceLogin);
      window.removeEventListener('open-inapp-web', handleOpenInAppWeb);
      window.removeEventListener('open-floating-calendar', handleOpenToolsCalendar);
    };
  }, [captureMainScroll]);

  const handleDailyTimeUpdated = useCallback(() => {
    const updated = getDailyTime();
    setDailyTime((prev) => {
      if (prev.totalSeconds === updated.totalSeconds && prev.targetSeconds === updated.targetSeconds) {
        return prev;
      }
      return updated;
    });
  }, []);

  const handleTimerStateChange = useCallback(
    (st: { isRunning: boolean; mode: 'focus' | 'shortBreak' | 'longBreak'; timeLeft: number }) => {
      setPomodoroState((prev) => {
        if (
          prev.isRunning === st.isRunning &&
          prev.mode === st.mode &&
          prev.timeLeft === st.timeLeft
        ) {
          return prev;
        }
        return st;
      });
    },
    []
  );

  // Toast System
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback((text: string, type: 'success' | 'warning' | 'info' = 'success') => {
    const id = `toast-${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, text, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  // Refresh courses from storage
  const refreshCourses = useCallback(() => {
    const list = getCoursesFromStorage();
    setCourses(list);
    const activeId = getActiveCourseId();
    setActiveCourseIdState(activeId);
  }, []);

  // Load from Firestore ONCE per user authentication session (prevents cyclic re-fetching)
  const loadedUidRef = useRef<string | null>(null);
  useEffect(() => {
    const isGuest = !user || user.uid === 'guest_synapse_user' || Boolean((user as any).isGuest);
    if (!isGuest && user?.uid && loadedUidRef.current !== user.uid) {
      loadedUidRef.current = user.uid;
      loadFromFirestore(user.uid).then(() => {
        refreshCourses();
      });
    } else if (isGuest) {
      // Visitante local não consulta o Firestore.
      loadedUidRef.current = null;
    }
  }, [user, refreshCourses]);

  // Load Metadata for active course
  const loadActiveCourseMeta = useCallback((courseId: string) => {
    const currentCourse = getCourse(courseId);
    setActiveCourse(currentCourse);

    if (currentCourse) {
      const simMeta = getMeta<{ list: SimuladoItem[] }>(courseId, 'simulados', { list: [] });
      setSimulados(simMeta.list || []);

      const fcMeta = getMeta<{ list: Flashcard[] }>(courseId, 'flashcards', { list: [] });
      setFlashcards(fcMeta.list || []);

      const notesMeta = getMeta<{ text: string }>(courseId, 'notes', { text: '' });
      setNotesText(notesMeta.text || '');
    } else {
      setSimulados([]);
      setFlashcards([]);
      setNotesText('');
    }
  }, []);

  // Sync active course metadata whenever activeCourseId changes
  useEffect(() => {
    if (activeCourseId) {
      loadActiveCourseMeta(activeCourseId);
    } else {
      setActiveCourse(null);
      setSimulados([]);
      setFlashcards([]);
      setNotesText('');
    }
  }, [activeCourseId, loadActiveCourseMeta]);

  // Handle Station Switch
  const handleSelectCourse = useCallback((id: string) => {
    const guest = !user || user.uid === 'guest_synapse_user' || Boolean((user as any).isGuest);
    // Visitante só abre a estação prévia (local, sem progresso no servidor).
    if (guest && !isDemoCourse(getCourse(id))) {
      showToastRef.current(
        'Visitante vê o catálogo, mas estudar exige cadastro. Conecte o Google para o seu progresso ficar salvo e privado.',
        'warning'
      );
      setShowConnectionsModal(true);
      return;
    }
    setActiveMediaItem(null);
    setInAppWebItem(null);
    // Trocar de estação pela barra lateral não é "voltar": sem restaurar rolagem.
    savedScrollRef.current = null;
    setShowPlans(false);
    setMainPage(isDemoCourse(getCourse(id)) ? 'preview' : 'stations');
    setActiveCourseId(id);
    setActiveCourseIdState(id);
    const course = getCourse(id);
    announceNavigation(
      course?.demoType === 'pcmg-teste' ? 'Prévia PC MG' : course?.title || 'Estação'
    );
  }, [user]);

  // Close Station handler (closeCourse)
  const handleCloseCourse = useCallback(() => {
    setMainPage((prev) => (prev === 'preview' ? 'stations' : prev));
    setActiveCourseId(null);
    setActiveCourseIdState(null);
    setActiveCourse(null);
    setActiveMediaItem(null);
    setInAppWebItem(null);
    savedScrollRef.current = null;
  }, []);

  const navigateMainPage = useCallback((page: MainPage) => {
    enterPlatform();
    if (page === 'plans') { openPlans(); return; }
    const labels: Record<MainPage, string> = {
      home: 'Início',
      stations: 'Estações',
      preview: 'Prévia PC MG',
      radar: 'Radar de Concursos',
      tools: 'Ferramentas',
      plans: 'Planos',
    };
    const alreadyThere = !showPlans && mainPage === page && !activeCourseId;
    setShowPlans(false);
    if (page === 'home' || page === 'stations' || page === 'radar') handleCloseCourse();
    setMainPage(page);
    setIsMobileSidebarOpen(false);
    announceNavigation(labels[page]);
    // Tocar de novo na página atual também responde: volta ao topo suave.
    if (alreadyThere) {
      const behavior = prefersReducedMotion() ? 'auto' : 'smooth';
      mainScrollRef.current?.scrollTo({ top: 0, behavior });
      window.scrollTo({ top: 0, behavior });
    }
  }, [enterPlatform, openPlans, handleCloseCourse, showPlans, mainPage, activeCourseId]);

  // Delete Station handler (deleteCourse)
  const handleDeleteCourse = useCallback(
    (id: string, ev?: React.MouseEvent, skipConfirm?: boolean) => {
      if (ev) ev.stopPropagation();
      const target = getCourse(id);
      if (target?.demoType === 'pcmg-teste' || id.startsWith('estacao-pcmg-teste-')) { showToastRef.current('A estação prévia PC MG publicada é protegida e não pode ser excluída aqui.', 'warning'); return; }
      if (skipConfirm || window.confirm('Excluir esta estação permanentemente?')) {
        dbDeleteCourse(id);
        if (String(activeCourseIdRef.current) === String(id)) {
          handleCloseCourse();
        }
        refreshCourses();
        showToastRef.current('Estação removida com sucesso.', 'info');
      }
    },
    [handleCloseCourse, refreshCourses]
  );

  // Save Course Notes handler (saveCourseNotes)
  // Salva EXATAMENTE o texto recebido via onSaveNotes(texto). Nunca lê o DOM:
  // com o caderno flutuante aberto não há textarea na página e ler o DOM
  // revertia a anotação para o texto antigo.
  const handleSaveCourseNotes = useCallback((text?: string) => {
    const currentId = activeCourseIdRef.current || getActiveCourseId();
    if (!currentId) return;
    const textToSave = typeof text === 'string' ? text : notesTextRef.current;
    saveMeta(currentId, 'notes', { text: textToSave, updatedAt: Date.now() });
    setNotesText(textToSave);
    showToastRef.current('Caderno salvo!', 'success');
  }, []);

  // Expose MANDATORY window functions globally (Stable, bound once on mount)
  useEffect(() => {
    (window as any).closeCourse = handleCloseCourse;
    (window as any).deleteCourse = handleDeleteCourse;
    (window as any).saveCourseNotes = handleSaveCourseNotes;
    (window as any).fileToBase64 = fileToBase64;
    (window as any).loadDailyTime = () => setDailyTime(getDailyTime());
    (window as any).callGeminiAPI = callGeminiAPI;
    (window as any).extractEmbedUrl = extractEmbedUrl;
    (window as any).openCoupledWindow = (url: string) => {
      const ok = openCoupledWindow(url);
      if (!ok) showToastRef.current('Não foi possível abrir: link inválido ou pop-ups bloqueados.', 'warning');
      return ok;
    };
    (window as any).renderDashboard = refreshCourses;
    (window as any).showToast = showToastRef.current;
    (window as any).openInAppWeb = (url: string, title?: string) => {
      if (isHttpUrl(url)) {
        captureMainScroll();
        setInAppWebItem({ url, title });
      }
    };
  }, [handleCloseCourse, handleDeleteCourse, handleSaveCourseNotes, refreshCourses, captureMainScroll]);

  // Station Updates
  const handleUpdateActiveCourse = (updated: CourseData) => {
    // Estação do catálogo: o conteúdo é do autor. Aluno que não é autor
    // (nem super admin) só altera o próprio progresso (completed), que vai
    // para users/{uid}/progress — nunca para o documento da estação.
    if (updated.source === 'catalog' && !isGuest && user) {
      const canEditContent = updated.authorId === user.uid || isSuperAdmin;
      let toSave = updated;
      if (!canEditContent && activeCourse) {
        const completedById = new Map(
          (updated.materials || []).map((m) => [m.id, Boolean(m.completed)])
        );
        const materials = (activeCourse.materials || []).map((m) => ({
          ...m,
          completed: completedById.get(m.id) ?? Boolean(m.completed),
        }));
        const done = materials.filter((m) => m.completed).length;
        toSave = {
          ...activeCourse,
          materials,
          progress: materials.length ? Math.round((done / materials.length) * 100) : 0,
        };
        const strip = (c: CourseData) =>
          JSON.stringify({
            ...c,
            progress: undefined,
            updatedAt: undefined,
            materials: (c.materials || []).map(({ completed: _c, ...rest }) => rest),
          });
        if (strip(updated) !== strip(activeCourse)) {
          showToast(
            'O conteúdo da estação publicada não pode ser alterado pelo aluno. Só o seu progresso foi salvo.',
            'info'
          );
        }
      }
      saveCourse(toSave);
      setActiveCourse(toSave);
      refreshCourses();
      const completedIds = (toSave.materials || [])
        .filter((m) => m.completed)
        .map((m) => m.id);
      saveStationProgress(user.uid, toSave.id, completedIds).catch((e) =>
        console.warn('Progresso privado não sincronizou (offline?):', e)
      );
      return;
    }
    saveCourse(updated);
    setActiveCourse(updated);
    refreshCourses();
  };

  // Abre estação publicada: matrícula + progresso privado do aluno.
  const handleOpenCatalogStation = async (station: StationDoc) => {
    if (isGuest || !user) {
      openPlans('Visitante vê o catálogo e a prévia PC MG aberta. Para estudar nesta estação, entre com Google e veja os planos abaixo.');
      return;
    }
    try {
      const progress = await loadStationProgress(user.uid, station.id);
      const local = getCourse(station.id);
      const localCompleted = (local?.materials || [])
        .filter((m) => m.completed)
        .map((m) => m.id);
      const completedIds = Array.from(
        new Set([...(progress?.completedMaterialIds || []), ...localCompleted])
      );
      const course = courseFromStation(station, completedIds);
      saveCourse(course);
      if (!progress) {
        await saveStationProgress(user.uid, station.id, completedIds);
      }
      refreshCourses();
      handleSelectCourse(course.id);
    } catch (e) {
      console.warn(e);
      showToast('Não foi possível abrir a estação agora. Tente de novo.', 'warning');
    }
  };

  // Aluno envia a própria estação para aprovação do Renan;
  // super admin publica direto (é ele quem aprova).
  const handleSubmitStation = async (course: CourseData) => {
    if (isGuest || !user?.email) {
      openPlans('Para criar ou solicitar uma estação, entre com Google e veja os planos abaixo.');
      return;
    }
    // Demonstração genérica nunca publica. Exceção única: a estação
    // prévia PC MG, e só pelo super admin (13/12/2026).
    if (course.isDemo && !(isSuperAdmin && course.demoType === 'pcmg-teste')) {
      showToast('Estação de demonstração não entra no catálogo.', 'warning');
      return;
    }
    try {
      const submitted = await submitStationForApproval(
        course,
        { uid: user.uid, email: user.email },
        { publishDirectly: isSuperAdmin }
      );
      // Mesmo id, materiais e progresso locais intactos: publicar não
      // duplica a estação nem apaga o que já foi estudado. createdAt
      // gravado é o do documento publicado (as regras exigem o mesmo
      // numa eventual republicação).
      saveCourse({
        ...course,
        status: submitted.status,
        authorId: user.uid,
        authorEmail: user.email,
        createdAt: submitted.createdAt,
        publishedAt: submitted.publishedAt,
        approvedBy: submitted.approvedBy,
      });
      refreshCourses();
      showToast(
        submitted.status === 'published'
          ? 'Estação publicada no catálogo.'
          : 'Estação enviada. Ela entra no catálogo depois da aprovação do Renan.'
      );
    } catch (e: any) {
      console.warn(e);
      showToast(e?.message || 'Não foi possível enviar a estação agora.', 'warning');
    }
  };

  const handleUpdateSimulados = (updatedList: SimuladoItem[]) => {
    if (!activeCourseId) return;
    saveMeta(activeCourseId, 'simulados', { list: updatedList });
    setSimulados(updatedList);
  };

  const handleUpdateFlashcards = (updatedList: Flashcard[]) => {
    if (!activeCourseId) return;
    saveMeta(activeCourseId, 'flashcards', { list: updatedList });
    setFlashcards(updatedList);
  };

  const handleCreateCourse = (title: string, banca: string, vagas: string, extraData?: Partial<CourseData>) => {
    if (isGuest) {
      openPlans('Para criar e estudar numa estação, entre com Google e veja os planos abaixo.');
      return;
    }
    const newCourse: CourseData = {
      id: `course-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title,
      banca,
      vagas,
      progress: 0,
      materials: [],
      questoes: [],
      status: 'draft',
      authorId: user?.uid,
      authorEmail: user?.email || undefined,
      createdAt: Date.now(),
      source: 'local',
      updatedAt: Date.now(),
      ...extraData,
    };

    saveCourse(newCourse);
    refreshCourses();
    handleSelectCourse(newCourse.id);
    showToast('Nova Estação criada com sucesso!');
  };

  const handleLoadUnifiedModel = (type: 'pcmg-teste') => {
    // Estação prévia aberta ao visitante (exceção decidida em 07/12/2026).
    const existedBefore = getCoursesFromStorage().some(
      (c) => c.demoType === type || c.id.startsWith(`estacao-${type}-`)
    );
    const station = createUnifiedStation(type);
    refreshCourses();
    handleSelectCourse(station.id);
    showToast(
      existedBefore
        ? type === 'pcmg-teste'
          ? 'Estação prévia PC MG já existia — abrindo a mesma, atualizada e sem duplicar.'
          : 'Demonstração já existia — abrindo a mesma, sem duplicar.'
        : type === 'pcmg-teste'
          ? 'Estação prévia PC MG criada com base no edital anterior 04/2024. Bons estudos!'
          : 'Estação de demonstração criada (dados de exemplo, não é edital real).',
      'info'
    );
  };

  const handleOpenCourseTab = (courseId: string, tab: StationCreationTab) => {
    setStationTabRequest({ tab, nonce: Date.now() });
    handleSelectCourse(courseId);
  };

  const handleOpenCourseDiscipline = (courseId: string, discipline: string) => {
    setStationTabRequest({ tab: 'grade', discipline, nonce: Date.now() });
    handleSelectCourse(courseId);
  };

  const handleOpenPreviewTab = (tab: StationCreationTab) => {
    setStationTabRequest({ tab, nonce: Date.now() });
    handleLoadUnifiedModel('pcmg-teste');
  };

  const handleSubmitGlobalNewCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourseTitle.trim()) return;
    handleCreateCourse(newCourseTitle.trim(), newCourseBanca.trim(), newCourseVagas.trim());
    setNewCourseTitle('');
    setNewCourseBanca('');
    setNewCourseVagas('');
    setShowNewCourseModal(false);
  };


  const mainNavItems = [
    { page: 'home' as MainPage, label: 'Início', aria: 'Início', icon: Home, action: () => navigateMainPage('home'), active: !showPlans && mainPage === 'home' && !activeCourseId },
    { page: 'stations' as MainPage, label: 'Estações', aria: 'Estações', icon: Layers, action: () => navigateMainPage('stations'), active: !showPlans && ((mainPage === 'stations' && !activeCourseId) || Boolean(activeCourse && activeCourse.demoType !== 'pcmg-teste')) },
    { page: 'preview' as MainPage, label: 'Prévia', aria: 'Prévia PC MG', icon: NotebookPen, action: () => { setShowPlans(false); handleLoadUnifiedModel('pcmg-teste'); }, active: !showPlans && mainPage === 'preview' && Boolean(activeCourse?.demoType === 'pcmg-teste') },
    { page: 'radar' as MainPage, label: 'Radar', aria: 'Radar de Concursos', icon: Radar, action: () => navigateMainPage('radar'), active: !showPlans && mainPage === 'radar' },
    { page: 'tools' as MainPage, label: 'Ferramentas', aria: 'Ferramentas', icon: Wrench, action: () => navigateMainPage('tools'), active: !showPlans && mainPage === 'tools' },
    { page: 'plans' as MainPage, label: 'Planos', aria: 'Planos', icon: Sparkles, action: () => openPlans(), active: showPlans || mainPage === 'plans' },
  ];
  const renderBottomNav = () => (
    <nav aria-label="Navegação principal" className="fixed inset-x-0 bottom-0 z-40 border-t border-indigo-500/25 bg-slate-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <div className="mx-auto grid max-w-xl grid-cols-6">
        {mainNavItems.map(({ page, label, aria, icon: Icon, action, active }) => (
          <button key={page} type="button" aria-label={aria} aria-current={active ? 'page' : undefined} onClick={action}
            className={`relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 py-2 text-[10px] font-bold ${active ? 'text-cyan-300' : 'text-slate-400'}`}>
            {active && <span className="syn-nav-active-bar absolute inset-x-3 top-0 h-0.5 rounded-full bg-cyan-300" />}
            <Icon className={`h-5 w-5 shrink-0 ${active ? 'syn-nav-active-icon' : ''}`} />
            <span className="max-w-full truncate">{label}</span>
          </button>
        ))}
      </div>
    </nav>
  );

  const showPresentation =
    isGuest && authWaitDone && !enteredPlatform && !activeCourseId;
  if (showPresentation) {
    return (
      <PresentationPage
        previewMaterials={
          courses.find((c) => c.demoType === 'pcmg-teste')?.materials?.length || 0
        }
        onEnterGuest={() => { enterPlatform(); announceNavigation('Início'); }}
        onOpenPreview={() => {
          enterPlatform();
          handleLoadUnifiedModel('pcmg-teste');
        }}
        onOpenPlans={() => openPlans()}
      />
    );
  }

  if (showPlans) {
    return (
      <div className="min-h-dvh w-full min-w-0 max-w-full overflow-x-hidden bg-slate-950 text-slate-100">
        <main className="syn-page-enter mx-auto w-full min-w-0 max-w-3xl px-4 pb-28 pt-8 sm:px-6 lg:pb-16">
          <button onClick={() => navigateMainPage('home')} className={`${btnGhost} mb-4`}>← Voltar ao Início</button>
          <p className="text-xs font-bold uppercase tracking-widest text-cyan-300">SYNAPSE Studeis · Produção inicial</p>
          <h1 className="mt-2 break-words text-3xl font-extrabold leading-tight">Planos</h1>
          <p className="mt-3 break-words text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Acesso autorizado para apresentação e uso dos fundadores. A prévia PC MG continua
            aberta como demonstração, com base no Edital 04/2024 anterior. Nenhum plano promete
            aprovação, e a liberação é só após a confirmação manual do Renan.
          </p>
          {plansNotice && (
            <p className="mt-4 break-words rounded-2xl border border-amber-300/70 bg-amber-50 p-4 text-xs font-semibold leading-relaxed text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
              {plansNotice}
            </p>
          )}
          {isGuest && (
            <button
              onClick={async () => { try { await loginWithGoogle(); } catch { showToast('Não foi possível conectar o Google agora.', 'warning'); } }}
              className={`${btnPrimary} mt-4 w-full min-w-0 max-w-full whitespace-normal text-center sm:w-auto`}
            >
              Entrar com Google
            </button>
          )}
          <div className="mt-6 min-w-0">
            <PlansPixSupport mode="plans" isSuperAdmin={isSuperAdmin} isGuest={isGuest} currentUserId={user?.uid} currentUserEmail={user?.email || undefined} />
          </div>
        </main>
        {renderNavFeedback()}
        {renderBottomNav()}
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-slate-950 text-slate-100 font-sans flex flex-col antialiased">
      {/* Toast Notification Container */}
      <div className="mx-auto w-full max-w-7xl space-y-2 px-4 pt-3 sm:px-6 lg:px-8" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`p-4 rounded-2xl border shadow-xl flex items-center justify-between gap-3 text-xs font-bold animate-in slide-in-from-top-2 duration-200 ${
              t.type === 'success'
                ? 'bg-slate-100 dark:bg-slate-900 border-emerald-500/60 text-emerald-200'
                : t.type === 'warning'
                ? 'bg-slate-100 dark:bg-slate-900 border-amber-500/60 text-amber-200'
                : 'bg-slate-100 dark:bg-slate-900 border-indigo-500/60 text-indigo-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
              {t.type === 'warning' && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />}
              {t.type === 'info' && <Info className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />}
              <span>{t.text}</span>
            </div>
            <button
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              className="text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:text-white p-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Main Header Bar */}
      <Header
        courses={courses}
        activeCourseId={activeCourseId}
        onSelectCourse={handleSelectCourse}
        onOpenNewCourseModal={() => { if (isGuest) { openPlans('Para criar ou solicitar uma estação, entre com Google e veja os planos abaixo.'); return; } setShowNewCourseModal(true); }}
        onOpenGeminiModal={() => setShowGeminiModal(true)}
        onOpenWorkspaceModal={() => setShowWorkspaceModal(true)}
        onOpenUserManagement={() => setShowUserManagementModal(true)}
        onOpenConnectionsModal={() => setShowConnectionsModal(true)}
        isMobileSidebarOpen={isMobileSidebarOpen}
        onToggleMobileSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
        onOpenPomodoro={() => {
          setShowPlans(false);
          setMainPage('tools');
          setToolPanel('pomodoro');
          setShowPomodoroModal(true);
          setIsPomodoroMinimized(false);
          goToDestination('syn-tools-panel', 'Pomodoro');
        }}
        dailySeconds={dailyTime.totalSeconds}
        dailyTargetSeconds={dailyTime.targetSeconds}
        pomodoroState={pomodoroState}
      />

      {/* Main Container: Collapsible Sidebar + Content View */}
      <div className="flex-1 flex overflow-hidden">
        <Sidebar
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={handleToggleSidebar}
          isMobileOpen={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
          courses={courses}
          activeCourseId={activeCourseId}
          activeCourse={activeCourse}
          onSelectCourse={(id) => {
            if (id === null) {
              navigateMainPage('home');
            } else {
              handleSelectCourse(id);
            }
          }}
          onOpenNewCourseModal={() => { if (isGuest) { openPlans('Para criar ou solicitar uma estação, entre com Google e veja os planos abaixo.'); return; } setShowNewCourseModal(true); }}
          onOpenGeminiModal={() => setShowGeminiModal(true)}
          onOpenWorkspaceModal={() => setShowWorkspaceModal(true)}
          onOpenUserManagement={() => setShowUserManagementModal(true)}
          onOpenConnectionsModal={() => setShowConnectionsModal(true)}
          onLoadUnifiedModel={handleLoadUnifiedModel}
        />

        {/* Main Body */}
        <main ref={mainScrollRef} className={`flex-1 min-w-0 overflow-y-auto overflow-x-hidden pb-28 lg:pb-10 ${mainPage === 'home' && !activeCourseId && !activeMediaItem && !inAppWebItem ? 'px-0 pt-0' : 'px-4 sm:px-6 lg:px-8 xl:px-10 pt-4'}`}>
          <div className={mainPage === 'home' && !activeCourseId ? 'w-full min-w-0 max-w-none' : 'max-w-7xl mx-auto w-full'}>
            {/* Mesmas páginas no desktop, em fluxo; no celular quem manda é a barra inferior. */}
            <nav aria-label="Páginas principais" className={`mb-5 hidden min-w-0 flex-wrap gap-2 lg:flex ${mainPage === 'home' && !activeCourseId ? 'mx-auto max-w-7xl px-8 pt-4 xl:px-10' : ''}`}>
              {mainNavItems.map(({ page, label, aria, icon: Icon, action, active }) => (
                <button key={page} type="button" aria-label={aria} aria-current={active ? 'page' : undefined} onClick={action}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-2xl border px-4 py-2 text-xs font-bold ${active ? 'border-cyan-400/60 bg-indigo-600 text-white' : 'border-indigo-500/30 bg-slate-950/70 text-slate-300 hover:bg-indigo-950'}`}>
                  <Icon className={`h-4 w-4 ${active ? 'syn-nav-active-icon' : ''}`} /> {aria}
                </button>
              ))}
            </nav>
            {mainPage === 'tools' && !activeMediaItem && !inAppWebItem && (
              <div className="syn-tools-hero mb-5 min-w-0">
                <p className="text-xs font-bold uppercase tracking-widest text-cyan-300">SYNAPSE Studeis</p>
                <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">Ferramentas</h1>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-300">Player e assistente ficam flutuantes e recolhíveis; agenda e Pomodoro seguem nesta página, sem cobrir o conteúdo.</p>
              </div>
            )}
            {/* Ferramentas em página própria. Player/assistente são abertos
                na camada flutuante global; agenda/Pomodoro ficam aqui. */}
            <section id="syn-tools-panel" aria-label="Ferramentas de estudo" className={mainPage === 'tools' ? 'syn-tool-panel syn-tools syn-nav-destination mb-5 min-w-0 overflow-hidden p-3 sm:p-4' : 'hidden'}>
              <div className="syn-tool-actions flex min-w-0 flex-wrap items-center gap-2">
                <span className="syn-tool-actions-label mr-1 text-[11px] font-extrabold uppercase tracking-widest text-cyan-300">Ferramentas</span>
                {[
                  { id: 'music' as const, label: 'Música & Foco', icon: Headphones },
                  { id: 'calendar' as const, label: 'Agenda', icon: CalendarDays },
                  { id: 'ai' as const, label: 'Assistente IA', icon: Bot },
                  { id: 'pomodoro' as const, label: 'Pomodoro', icon: Timer },
                ].map(({ id, label, icon: Icon }) => {
                  const isFloating = id === 'music' || id === 'ai';
                  const expanded = isFloating ? floatingTool === id : toolPanel === id;
                  return (
                  <button key={id} type="button" aria-expanded={expanded}
                    onClick={() => {
                      if (id === 'music' || id === 'ai') {
                        if (floatingTool !== id) announceNavigation(label);
                        toggleFloatingTool(id);
                        return;
                      }
                      const opening = toolPanel !== id;
                      setToolPanel(opening ? id : null);
                      if (id === 'pomodoro') { setShowPomodoroModal(opening); setIsPomodoroMinimized(false); }
                      if (opening) goToDestination('syn-tools-panel', label);
                    }}
                    className={`inline-flex min-h-11 min-w-0 items-center gap-2 rounded-2xl border px-3 py-2 text-xs font-bold ${expanded ? 'border-cyan-400/60 bg-indigo-600 text-white' : 'border-indigo-500/30 bg-slate-950/70 text-slate-200 hover:bg-indigo-950'}`}>
                    <Icon className="h-4 w-4 shrink-0" /><span className="truncate">{label}</span>
                  </button>
                  );
                })}
                {toolPanel && <button type="button" onClick={() => { setToolPanel(null); setShowPomodoroModal(false); }} className="ml-auto inline-flex min-h-11 items-center gap-1 rounded-2xl px-3 text-xs font-bold text-slate-300 hover:bg-indigo-950"><X className="h-4 w-4" /> Fechar</button>}
              </div>
              <div className={toolPanel === 'calendar' ? 'syn-agenda-wrap mt-4 min-w-0' : 'hidden'}><FloatingStudyCalendar embedded /></div>
              <p className="mt-4 text-xs leading-relaxed text-slate-400">Toque em Música &amp; Foco ou Assistente IA para abrir a janela flutuante. Ela recolhe pelo botão lateral e não cobre a barra inferior.</p>
              <div className={toolPanel === 'pomodoro' && showPomodoroModal ? 'syn-pomodoro mt-4 min-w-0' : 'hidden'}>
                <PomodoroTimer isMinimized={isPomodoroMinimized} onDailyTimeUpdated={handleDailyTimeUpdated} onClose={() => { setShowPomodoroModal(false); setToolPanel(null); }} onToggleMinimize={() => setIsPomodoroMinimized(!isPomodoroMinimized)} onTimerStateChange={handleTimerStateChange} />
              </div>
            </section>
            {(activeMediaItem || inAppWebItem) && (
              <ExternalSourceWindow
                key={activeMediaItem ? `media-${activeMediaItem.id}` : `web-${inAppWebItem!.url}`}
                title={activeMediaItem?.title || inAppWebItem?.title || 'Fonte externa'}
                url={inAppWebItem?.url}
                material={activeMediaItem}
                notesText={notesText}
                onSaveNotes={handleSaveCourseNotes}
                onBack={handleBackFromSource}
                onCreateFromStudy={activeMediaItem ? handleCreateFromMedia : undefined}
              />
            )}
            {/* Origem montada e oculta atrás da janela interna: ao voltar
                (Voltar/Esc), retorna à mesma aba (Grade & Mídias), mesmo
                filtro por disciplina e mesma posição, sem remontar a estação. */}
            <div
              className={activeMediaItem || inAppWebItem ? 'hidden' : undefined}
              aria-hidden={Boolean(activeMediaItem || inAppWebItem)}
            >
            <AnimatePresence mode="wait">
              {mainPage !== 'tools' && activeCourseId && activeCourse && (!isGuest || isDemoCourse(activeCourse)) ? (
                <motion.div
                  key={`course-${activeCourseId}`}
                  initial={{ opacity: 0, y: 20, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -14, scale: 0.99 }}
                  transition={{ duration: prefersReducedMotion() ? 0 : 0.34, ease: [0.25, 1, 0.5, 1] }}
                >
                  <CourseView
                    course={activeCourse}
                    simulados={simulados}
                    flashcards={flashcards}
                    notesText={notesText}
                    onUpdateCourse={handleUpdateActiveCourse}
                    onUpdateSimulados={handleUpdateSimulados}
                    onUpdateFlashcards={handleUpdateFlashcards}
                    onSaveNotes={handleSaveCourseNotes}
                    onOpenMedia={(item) => {
                      captureMainScroll();
                      setActiveMediaItem(item);
                    }}
                    onDailyTimeUpdated={handleDailyTimeUpdated}
                    isGuest={isGuest}
                    isSuperAdmin={isSuperAdmin}
                    currentUserId={user?.uid}
                    userRole={role}
                    creationRequest={creationRequest}
                    tabRequest={stationTabRequest}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key={`dashboard-${mainPage}`}
                  initial={{ opacity: 0, y: 20, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -14, scale: 0.99 }}
                  transition={{ duration: prefersReducedMotion() ? 0 : 0.34, ease: [0.25, 1, 0.5, 1] }}
                >
                  <Dashboard
                    page={mainPage === 'stations' ? 'stations' : mainPage === 'radar' ? 'radar' : mainPage === 'tools' ? 'tools' : 'home'}
                    isGuest={isGuest}
                    catalogSlot={
                      <StationCatalog
                        courses={courses}
                        onOpenStation={handleOpenCatalogStation}
                        onSubmitStation={handleSubmitStation}
                        onToast={showToast}
                        onOpenPlans={() => openPlans()}
                      />
                    }
                    courses={courses}
                    currentUserId={user?.uid}
                    currentUserEmail={user?.email || undefined}
                    isSuperAdmin={isSuperAdmin}
                    onOpenCourse={handleSelectCourse}
                    onDeleteCourse={(id) => handleDeleteCourse(id, undefined, true)}
                    onCreateCourse={handleCreateCourse}
                    onUpdateCourse={(c) => {
                      // Mesma proteção do catálogo: aluno não altera conteúdo publicado.
                      if (c.source === 'catalog' && c.authorId !== user?.uid && !isSuperAdmin) {
                        showToast(
                          'O conteúdo da estação publicada não pode ser alterado pelo aluno.',
                          'info'
                        );
                        return;
                      }
                      saveCourse(c);
                      refreshCourses();
                    }}
                    onLoadUnifiedModel={handleLoadUnifiedModel}
                    onOpenPlans={() => openPlans()}
                    onCloseRadar={() => navigateMainPage('stations')}
                    onOpenCourseTab={handleOpenCourseTab}
                    onOpenCourseDiscipline={handleOpenCourseDiscipline}
                    onOpenPreviewTab={handleOpenPreviewTab}
                  />
                </motion.div>
              )}
            </AnimatePresence>
            </div>
          </div>
        </main>
      </div>


      {/* Player + assistente flutuantes: uma instância só de cada,
          montadas mesmo recolhidas para música/conversa não reiniciarem. */}
      <div
        aria-label="Player e assistente flutuantes"
        className="syn-floating-tools pointer-events-none fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-3 z-50 flex max-w-[calc(100vw-1.5rem)] flex-col items-end gap-2 lg:bottom-5 lg:right-5"
      >
        <div
          className={`${floatingTool ? 'block' : 'hidden'} pointer-events-auto max-h-[calc(100dvh-11rem)] w-[min(400px,calc(100vw-1.5rem))] min-w-0 overflow-y-auto overscroll-contain rounded-[1.75rem] border border-indigo-400/35 bg-slate-950/95 shadow-[0_24px_70px_rgba(0,0,0,.58),0_0_34px_rgba(79,70,229,.24)] backdrop-blur-xl lg:max-h-[calc(100dvh-7.5rem)]`}
        >
          <div className={floatingTool === 'music' ? 'min-w-0' : 'hidden'}>
            <MusicWidget embedded onRequestClose={() => setFloatingTool(null)} planLabel={activeCourse ? `Foco do plano: ${activeCourse.title}` : undefined} />
          </div>
          <div className={floatingTool === 'ai' ? 'min-w-0' : 'hidden'}>
            <FloatingAIAssistant embedded onRequestClose={() => setFloatingTool(null)} courses={courses} flashcards={flashcards} simulados={simulados} isGuest={isGuest} onOpenQuestaoDoDia={() => { setFloatingTool(null); navigateMainPage('home'); goToDestination('questao-do-dia', 'Questão do Dia'); }} />
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-indigo-400/35 bg-slate-950/88 p-1 shadow-[0_16px_42px_rgba(0,0,0,.5),0_0_24px_rgba(34,211,238,.14)] backdrop-blur-xl">
          {floatingDockCollapsed ? (
            <button
              type="button"
              onClick={() => setFloatingDock(false)}
              aria-label="Mostrar player e assistente flutuantes"
              aria-expanded={false}
              title="Player e assistente"
              className="relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-cyan-200 transition-colors hover:bg-indigo-950 focus-visible:outline-2 focus-visible:outline-cyan-300"
            >
              <ChevronLeft className="h-5 w-5" />
              {questaoDiaPendente && (
                <span aria-hidden="true" className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full border-2 border-slate-950 bg-amber-400" />
              )}
              <span className="sr-only">Mostrar player e assistente</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => { if (floatingTool !== 'music') announceNavigation('Música & Foco'); toggleFloatingTool('music'); }}
                aria-label={floatingTool === 'music' ? 'Recolher player de foco' : 'Abrir player de foco'}
                aria-expanded={floatingTool === 'music'}
                title="Música & Foco"
                className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-cyan-300 ${floatingTool === 'music' ? 'bg-indigo-600 text-white shadow-[0_0_20px_rgba(99,102,241,.55)]' : 'text-cyan-200 hover:bg-indigo-950'}`}
              >
                <Headphones className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => { if (floatingTool !== 'ai') announceNavigation('Assistente IA'); toggleFloatingTool('ai'); }}
                aria-label={floatingTool === 'ai' ? 'Recolher assistente IA' : questaoDiaPendente ? 'Abrir assistente IA, Questão do Dia pendente' : 'Abrir assistente IA'}
                aria-expanded={floatingTool === 'ai'}
                title={questaoDiaPendente ? 'Assistente IA · Questão do Dia pendente' : 'Assistente IA'}
                className={`relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-cyan-300 ${floatingTool === 'ai' ? 'bg-indigo-600 text-white shadow-[0_0_20px_rgba(99,102,241,.55)]' : 'text-cyan-200 hover:bg-indigo-950'}`}
              >
                <Bot className="h-5 w-5" />
                {questaoDiaPendente && floatingTool !== 'ai' && (
                  <span aria-hidden="true" className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full border-2 border-slate-950 bg-amber-400" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setFloatingDock(true)}
                aria-label="Recolher player e assistente"
                aria-expanded={true}
                title="Recolher"
                className="inline-flex min-h-11 min-w-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-indigo-950 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-300"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {renderNavFeedback()}
      {renderBottomNav()}

      {/* Modal global de criação de estação — sempre acessível via Header/Sidebar/Dashboard,
          inclusive para a segunda estação em diante. */}
      {showNewCourseModal && (
        <ModalShell onClose={() => setShowNewCourseModal(false)} size="md" label="Criar Nova Estação" zClass="z-[110]">
          <div className="p-6 md:p-8">
            <h3 className="text-xl font-bold text-slate-800 dark:text-white mb-2">Criar Nova Estação</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mb-6">
              Crie a estação e depois importe o edital (PDF) ou cadastre os materiais dentro dela. Cada elemento criado nasce dessa base conferida.
            </p>
            <div className="mb-5"><CreationOriginNote compact /></div>
            <form onSubmit={handleSubmitGlobalNewCourse} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-300 mb-1">
                  Nome do Concurso / Estação *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Ex: Polícia Civil / Inspetor 2026"
                  value={newCourseTitle}
                  onChange={(e) => setNewCourseTitle(e.target.value)}
                  className="w-full bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2.5 text-sm text-slate-800 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-300 mb-1">
                  Banca Organizadora
                </label>
                <input
                  type="text"
                  placeholder="Ex: VUNESP, CEBRASPE, FGV"
                  value={newCourseBanca}
                  onChange={(e) => setNewCourseBanca(e.target.value)}
                  className="w-full bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2.5 text-sm text-slate-800 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-300 mb-1">
                  Número de Vagas
                </label>
                <input
                  type="text"
                  placeholder="Ex: 150 + CR"
                  value={newCourseVagas}
                  onChange={(e) => setNewCourseVagas(e.target.value)}
                  className="w-full bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2.5 text-sm text-slate-800 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="flex items-center justify-end gap-3 mt-6">
                <button type="button" onClick={() => setShowNewCourseModal(false)} className={btnGhost}>
                  Cancelar
                </button>
                <button type="submit" className={btnPrimary}>
                  Criar Estação
                </button>
              </div>
            </form>
          </div>
        </ModalShell>
      )}

      {/* Gemini AI Assistant Modal */}
      {showGeminiModal && (
        <GeminiAssistantModal
          courseTitle={activeCourse?.title}
          initialMessage={geminiInitialMessage}
          onClose={() => setShowGeminiModal(false)}
        />
      )}

      {/* Google Workspace & NotebookLM Modal */}
      {showWorkspaceModal && (
        <GoogleWorkspaceModal
          onClose={() => setShowWorkspaceModal(false)}
          onImportFlashcards={(newCards) => {
            if (activeCourseId) {
              const updated = [
                ...flashcards,
                ...newCards.map((c, i) => ({
                  id: `card-${Date.now()}-${i}`,
                  frente: c.frente,
                  verso: c.verso,
                  status: 'novo' as const,
                  nextReviewDate: Date.now(),
                  repetitionCount: 0,
                  intervalDays: 1,
                  easeFactor: 2.5,
                })),
              ];
              handleUpdateFlashcards(updated);
              showToast(`${newCards.length} Flashcards importados do NotebookLM com sucesso!`, 'success');
            } else {
              showToast('Selecione uma estação ativa para salvar os flashcards importados.', 'warning');
            }
          }}
        />
      )}


      {/* SYNAPSE-Branded NotebookLM Ecosystem Bridge */}
      <NotebookLMSynapseBridge />

      {/* User Management & Whitelist Modal (Exclusivo Administradores) */}
      {showUserManagementModal && isAdmin && (
        <UserManagementModal onClose={() => setShowUserManagementModal(false)} />
      )}

      {/* Central de Conexões e Autorizações Modal */}
      {showConnectionsModal && (
        <ConnectionsModal onClose={() => setShowConnectionsModal(false)} />
      )}

      {/* Gerenciador de Serviços & Autenticações Modal */}
      {showServiceLoginModal && (
        <ServiceLoginModal
          initialTab={serviceLoginInitialTab}
          onClose={() => setShowServiceLoginModal(false)}
        />
      )}
    </div>
  );
}
