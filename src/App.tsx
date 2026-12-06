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
import { CourseView } from './components/CourseView';
import { MediaPanel } from './components/MediaPanel';
import { GeminiAssistantModal } from './components/GeminiAssistantModal';
import { GoogleWorkspaceModal } from './components/GoogleWorkspaceModal';
import { Sidebar } from './components/Sidebar';
import { PomodoroTimer } from './components/PomodoroTimer';
import { MusicWidget } from './components/MusicWidget';
import { InAppWebViewerModal } from './components/InAppWebViewerModal';
import { FloatingStudyCalendar } from './components/FloatingStudyCalendar';
import { NotebookLMSynapseBridge } from './components/NotebookLMSynapseBridge';
import { ConnectionsModal } from './components/ConnectionsModal';
import { ServiceLoginModal } from './components/ServiceLoginModal';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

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

export default function App() {
  const { user, isSuperAdmin, role } = useAuth();
  const isAdmin = (isSuperAdmin && isSuperAdminEmail(user?.email)) || role === 'admin' || isSuperAdminEmail(user?.email);
  const [courses, setCourses] = useState<CourseData[]>(() => getCoursesFromStorage());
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
  const [inAppWebItem, setInAppWebItem] = useState<{ url: string; title?: string } | null>(null);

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

    return () => {
      window.removeEventListener('open-gemini-chat', handleOpenGemini);
      window.removeEventListener('open-connections-modal', handleOpenConnections);
      window.removeEventListener('open-service-login', handleOpenServiceLogin);
      window.removeEventListener('open-inapp-web', handleOpenInAppWeb);
    };
  }, []);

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
    setActiveCourseId(id);
    setActiveCourseIdState(id);
  }, []);

  // Close Station handler (closeCourse)
  const handleCloseCourse = useCallback(() => {
    setActiveCourseId(null);
    setActiveCourseIdState(null);
    setActiveCourse(null);
    setActiveMediaItem(null);
  }, []);

  // Delete Station handler (deleteCourse)
  const handleDeleteCourse = useCallback(
    (id: string, ev?: React.MouseEvent, skipConfirm?: boolean) => {
      if (ev) ev.stopPropagation();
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
      if (isHttpUrl(url)) setInAppWebItem({ url, title });
    };
  }, [handleCloseCourse, handleDeleteCourse, handleSaveCourseNotes, refreshCourses]);

  // Station Updates
  const handleUpdateActiveCourse = (updated: CourseData) => {
    saveCourse(updated);
    setActiveCourse(updated);
    refreshCourses();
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
    const newCourse: CourseData = {
      id: `course-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title,
      banca,
      vagas,
      progress: 0,
      materials: [],
      questoes: [],
      updatedAt: Date.now(),
      ...extraData,
    };

    saveCourse(newCourse);
    refreshCourses();
    handleSelectCourse(newCourse.id);
    showToast('Nova Estação criada com sucesso!');
  };

  const handleLoadUnifiedModel = (type: 'policiais' | 'adm' | 'tribunais') => {
    const existedBefore = getCoursesFromStorage().some(
      (c) => c.demoType === type || c.id.startsWith(`estacao-${type}-`)
    );
    const station = createUnifiedStation(type);
    refreshCourses();
    handleSelectCourse(station.id);
    showToast(
      existedBefore
        ? 'Demonstração já existia — abrindo a mesma, sem duplicar.'
        : 'Estação de demonstração criada (dados de exemplo, não é edital real).',
      'info'
    );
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

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans flex flex-col antialiased selection:bg-indigo-500 selection:text-slate-800 dark:text-white">
      {/* Toast Notification Container */}
      <div className="fixed top-4 right-4 z-50 space-y-2 pointer-events-none max-w-sm w-full">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto p-4 rounded-2xl border shadow-xl flex items-center justify-between gap-3 text-xs font-bold animate-in slide-in-from-top-2 duration-200 ${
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

      {/* Floating Music Widget (Top Left) */}
      <MusicWidget />

      {/* Main Header Bar */}
      <Header
        courses={courses}
        activeCourseId={activeCourseId}
        onSelectCourse={handleSelectCourse}
        onOpenNewCourseModal={() => setShowNewCourseModal(true)}
        onOpenGeminiModal={() => setShowGeminiModal(true)}
        onOpenWorkspaceModal={() => setShowWorkspaceModal(true)}
        onOpenUserManagement={() => setShowUserManagementModal(true)}
        onOpenConnectionsModal={() => setShowConnectionsModal(true)}
        isSidebarCollapsed={isSidebarCollapsed}
        onToggleSidebar={handleToggleSidebar}
        onOpenPomodoro={() => {
          setShowPomodoroModal(true);
          setIsPomodoroMinimized(false);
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
          courses={courses}
          activeCourseId={activeCourseId}
          activeCourse={activeCourse}
          onSelectCourse={(id) => {
            if (id === null) {
              handleCloseCourse();
            } else {
              handleSelectCourse(id);
            }
          }}
          onOpenNewCourseModal={() => setShowNewCourseModal(true)}
          onOpenGeminiModal={() => setShowGeminiModal(true)}
          onOpenWorkspaceModal={() => setShowWorkspaceModal(true)}
          onOpenUserManagement={() => setShowUserManagementModal(true)}
          onOpenConnectionsModal={() => setShowConnectionsModal(true)}
          onLoadUnifiedModel={handleLoadUnifiedModel}
        />

        {/* Main Body */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden px-4 sm:px-6 lg:px-8 xl:px-10 py-4">
          <div className="max-w-7xl mx-auto w-full">
            <AnimatePresence mode="wait">
              {activeCourseId && activeCourse ? (
                <motion.div
                  key={`course-${activeCourseId}`}
                  initial={{ opacity: 0, y: 12, scale: 0.995 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -12, scale: 0.995 }}
                  transition={{ duration: 0.22, ease: [0.25, 1, 0.5, 1] }}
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
                    onOpenMedia={(item) => setActiveMediaItem(item)}
                    onDailyTimeUpdated={handleDailyTimeUpdated}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="dashboard"
                  initial={{ opacity: 0, y: 12, scale: 0.995 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -12, scale: 0.995 }}
                  transition={{ duration: 0.22, ease: [0.25, 1, 0.5, 1] }}
                >
                  <Dashboard
                    courses={courses}
                    onOpenCourse={handleSelectCourse}
                    onDeleteCourse={(id) => handleDeleteCourse(id, undefined, true)}
                    onCreateCourse={handleCreateCourse}
                    onUpdateCourse={(c) => {
                      saveCourse(c);
                      refreshCourses();
                    }}
                    onLoadUnifiedModel={handleLoadUnifiedModel}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </main>
      </div>

      {/* Split Media Panel Viewer */}
      {activeMediaItem && (
        <MediaPanel
          material={activeMediaItem}
          courseNotes={notesText}
          onSaveNotes={handleSaveCourseNotes}
          onClose={() => setActiveMediaItem(null)}
        />
      )}

      {/* In-App Web Browser with Side Notes */}
      {inAppWebItem && (
        <InAppWebViewerModal
          url={inAppWebItem.url}
          title={inAppWebItem.title}
          notesText={notesText}
          onSaveNotes={(newNotes) => handleSaveCourseNotes(newNotes)}
          onClose={() => setInAppWebItem(null)}
        />
      )}

      {/* Modal global de criação de estação — sempre acessível via Header/Sidebar/Dashboard,
          inclusive para a segunda estação em diante. */}
      {showNewCourseModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 md:p-8 max-w-md w-full shadow-2xl">
            <h3 className="text-xl font-bold text-slate-800 dark:text-white mb-2">Criar Nova Estação</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mb-6">
              Crie a estação e depois importe o edital (PDF) ou cadastre os materiais dentro dela.
            </p>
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
                <button
                  type="button"
                  onClick={() => setShowNewCourseModal(false)}
                  className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm px-5 py-2.5 rounded-xl shadow-lg shadow-indigo-600/20 transition-all"
                >
                  Criar Estação
                </button>
              </div>
            </form>
          </div>
        </div>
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

      {/* Pomodoro Floating / Modal Timer (Persistent) */}
      <div className={
        !showPomodoroModal 
          ? "hidden"
          : isPomodoroMinimized 
            ? "fixed bottom-6 left-6 z-[100] animate-in slide-in-from-bottom-4"
            : "fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950/80 backdrop-blur-sm animate-in fade-in"
      }>
        <PomodoroTimer
          isMinimized={isPomodoroMinimized}
          onDailyTimeUpdated={handleDailyTimeUpdated}
          onClose={() => setShowPomodoroModal(false)}
          onToggleMinimize={() => setIsPomodoroMinimized(!isPomodoroMinimized)}
          onTimerStateChange={handleTimerStateChange}
        />
      </div>

      {/* HUD-layer - Dedicated overlay for floating widgets with pointer-events-none to prevent overlapping layout conflicts */}
      <div id="HUD-layer" className="HUD-layer fixed inset-0 z-40 pointer-events-none overflow-hidden print:hidden">
        <FloatingStudyCalendar />
        <FloatingAIAssistant courses={courses} flashcards={flashcards} simulados={simulados} />
      </div>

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
