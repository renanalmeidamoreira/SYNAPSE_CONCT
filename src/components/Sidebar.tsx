import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Plus,
  Layers,
  X,
} from 'lucide-react';
import { CourseData } from '../types';
import { shortBancaLabel } from './StationTitle';
import { useTheme } from './ThemeProvider';
import { dedupeStations } from '../utils/stationDedupe';

interface SidebarProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  // Tela estreita (< lg): a sidebar vira gaveta sobreposta, fechada por
  // padrão, para não cobrir/espremer os cards. Em tela larga ela segue
  // em linha, colapsável, como antes.
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  courses: CourseData[];
  activeCourseId: string | null;
  onSelectCourse: (id: string | null) => void;
  onOpenNewCourseModal: () => void;
  onOpenGeminiModal: () => void;
  onOpenWorkspaceModal?: () => void;
  onOpenUserManagement?: () => void;
  onOpenConnectionsModal?: () => void;
  onLoadUnifiedModel?: (type: 'pcmg-teste') => void;
  activeCourse?: CourseData | null;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isCollapsed,
  onToggleCollapse,
  isMobileOpen = false,
  onCloseMobile,
  courses,
  activeCourseId,
  onSelectCourse,
  onOpenNewCourseModal,
  activeCourse,
}) => {
  const { theme } = useTheme();
  const visibleCourses = dedupeStations(courses.filter((c) => !c.isDemo || c.demoType === 'pcmg-teste'));
  const [coursesExpanded, setCoursesExpanded] = useState(true);

  const [isNarrow, setIsNarrow] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches
  );
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const onChange = (e: MediaQueryListEvent) => setIsNarrow(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Na gaveta estreita os rótulos sempre aparecem, mesmo se o modo
  // colapsado de tela larga estiver salvo.
  const effectiveCollapsed = isCollapsed && !isNarrow;

  useEffect(() => {
    if (!isMobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMobileOpen, onCloseMobile]);

  const isSwat = theme === 'swat';
  const isPink = theme === 'pink';

  return (
    <>
      {/* Fundo da gaveta em tela estreita: tocar fora fecha o menu. */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
    <aside
      aria-hidden={isNarrow && !isMobileOpen ? true : undefined}
      inert={isNarrow && !isMobileOpen}
      onClickCapture={(e) => {
        // Ao navegar/abrir uma ferramenta na gaveta, ela fecha e o
        // conteúdo volta a ocupar a tela toda.
        if (isNarrow && (e.target as HTMLElement).closest('button')) {
          onCloseMobile?.();
        }
      }}
      className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-72 max-w-[85vw] flex-col shrink-0 border-r select-none transition-transform duration-300 lg:static lg:z-20 lg:h-[calc(100vh-61px)] lg:max-w-none lg:translate-x-0 ${
        isMobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
      } ${
        isSwat
          ? 'bg-[#070b12] border-cyan-500/25 text-slate-200'
          : isPink
          ? 'bg-[#120718] border-rose-500/25 text-rose-100'
          : 'bg-slate-950 border-indigo-500/25 text-slate-200'
      } ${effectiveCollapsed ? 'lg:w-18' : 'lg:w-72'}`}
    >
      {/* Sidebar Header & Collapse Toggle */}
      <div className="flex items-center justify-between p-3 border-b border-inherit">
        {!effectiveCollapsed && <span className="truncate text-[11px] font-extrabold uppercase tracking-widest text-cyan-300">Menu de estudo</span>}

        <button
          onClick={() => (isNarrow ? onCloseMobile?.() : onToggleCollapse())}
          className={`p-1.5 rounded-xl border transition-colors cursor-pointer ml-auto ${
            isSwat
              ? 'border-cyan-500/30 text-cyan-400 hover:bg-cyan-950/50'
              : isPink
              ? 'border-rose-500/30 text-rose-400 hover:bg-rose-950/50'
              : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
          }`}
          title={isNarrow ? 'Fechar Menu' : effectiveCollapsed ? 'Expandir Menu Lateral' : 'Ocultar Menu Lateral'}
          aria-label={isNarrow ? 'Fechar Menu' : effectiveCollapsed ? 'Expandir Menu Lateral' : 'Ocultar Menu Lateral'}
        >
          {isNarrow ? (
            <X className="w-4 h-4" />
          ) : effectiveCollapsed ? (
            <ChevronRight className="w-4 h-4" />
          ) : (
            <ChevronLeft className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Navigation Scroll Area */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden p-2.5 space-y-4 custom-scrollbar">
        {/* Navigation Core Items */}
        <div className="space-y-1">
          {/* Active Course Quick Focus (if a station is active) */}
          {activeCourse && (
            <div
              className={`p-2 rounded-xl border text-xs transition-all ${
                isSwat
                  ? 'bg-cyan-950/40 border-cyan-500/40 text-cyan-200'
                  : isPink
                  ? 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                  : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
              }`}
            >
              {!effectiveCollapsed ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <BookOpen className="w-3 h-3 text-cyan-400" />
                      Estação Ativa
                    </span>
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  </div>
                  <p className="font-bold text-xs truncate leading-snug">{activeCourse.title}</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate" title={activeCourse.banca || undefined}>
                    {shortBancaLabel(activeCourse.banca) || 'Banca Geral'} • {activeCourse.materials?.length || 0} materiais
                  </p>
                </div>
              ) : (
                <div className="flex justify-center" title={`Estação Ativa: ${activeCourse.title}`}>
                  <BookOpen className="w-4 h-4 text-cyan-400" />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Estações de Estudo List */}
        <div className="space-y-1.5">
          {!effectiveCollapsed ? (
            <div
              onClick={() => setCoursesExpanded(!coursesExpanded)}
              className="w-full flex items-center justify-between px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer select-none group"
            >
              <span className="flex items-center gap-1.5">
                <Layers className={`w-3 h-3 ${isSwat ? 'text-cyan-400' : isPink ? 'text-rose-400' : 'text-indigo-400'}`} />
                <span>Minhas Estações ({visibleCourses.length})</span>
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenNewCourseModal();
                  }}
                  className={`p-0.5 rounded cursor-pointer transition-colors ${
                    isSwat
                      ? 'hover:text-cyan-300'
                      : isPink
                      ? 'hover:text-rose-300'
                      : 'hover:text-indigo-500 dark:hover:text-cyan-400'
                  }`}
                  title="Criar Nova Estação"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${coursesExpanded ? '' : '-rotate-90'}`} />
              </div>
            </div>
          ) : (
            <div className="flex justify-center py-1 border-t border-inherit">
              <button
                onClick={onOpenNewCourseModal}
                className={`p-1.5 rounded-xl transition-colors ${
                  isSwat
                    ? 'hover:bg-cyan-950/60 text-cyan-400'
                    : isPink
                    ? 'hover:bg-rose-950/60 text-rose-400'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-indigo-500 dark:text-cyan-400'
                }`}
                title="Criar Nova Estação"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          )}

          {(!effectiveCollapsed ? coursesExpanded : true) && (
            <div className="space-y-1 animate-fade-in">
              {visibleCourses.slice(0, 8).map((c) => {
                const isSelected = activeCourseId === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => onSelectCourse(c.id)}
                    className={`w-full text-left flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer truncate ${
                      isSelected
                        ? isSwat
                          ? 'bg-cyan-950/80 border border-cyan-500/60 text-cyan-300 font-bold'
                          : isPink
                          ? 'bg-rose-950/80 border border-rose-500/60 text-rose-200 font-bold'
                          : 'bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-300 dark:border-indigo-700 text-indigo-600 dark:text-indigo-300 font-bold'
                        : isSwat
                        ? 'hover:bg-cyan-950/40 text-slate-400 hover:text-cyan-200 border border-transparent'
                        : isPink
                        ? 'hover:bg-rose-950/40 text-slate-400 hover:text-rose-200 border border-transparent'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-600 dark:text-slate-400 border border-transparent'
                    }`}
                    title={c.title}
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isSelected
                          ? isSwat
                            ? 'bg-cyan-400 animate-pulse'
                            : isPink
                            ? 'bg-rose-400 animate-pulse'
                            : 'bg-indigo-500 animate-pulse'
                          : 'bg-slate-400/50'
                      }`}
                    />
                    {!effectiveCollapsed && <span className="truncate">{c.title}</span>}
                  </button>
                );
              })}

              {visibleCourses.length === 0 && !effectiveCollapsed && (
                <p className="text-[11px] text-slate-400 px-3 py-1 italic">Nenhuma estação criada.</p>
              )}
            </div>
          )}
        </div>

      </div>

      {/* Sidebar Footer */}
      <div className="p-3 border-t border-inherit bg-slate-50/50 dark:bg-slate-950/50">
        {!effectiveCollapsed ? (
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              'SYNAPSE ONLINE'
            </span>
          </div>
        ) : (
          <div className="flex justify-center" title="Status: Online">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
          </div>
        )}
      </div>
    </aside>
    </>
  );
};
