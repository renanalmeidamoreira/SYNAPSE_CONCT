import React, { useState } from 'react';
import { CourseData } from '../types';
import { extractTextFromPDF } from '../utils/pdfParser';
import { StudyAgendaCompactWidget } from './StudyCalendar';
import { StudyPlanAssistant } from './StudyPlanAssistant';
import {
  ExternalLink,
  Headphones,
  FileCode2,
  Search,
  X,
  BookOpen,
  Plus,
  Trash2,
  Sparkles,
  Award,
  ArrowRight,
  GraduationCap,
  Briefcase,
  Layers,
  FileCheck2,
  AlertCircle,
  BarChart3,
  Upload,
  Loader2,
  FileText,
  CheckCircle2,
  Edit3,
  Hammer,
  Send,
  Copy,
} from 'lucide-react';
import {
  loadStationRequests,
  deleteStationRequest,
  stationRequestSummary,
  submitStationRequest,
  fetchMyStationRequests,
  fetchAllStationRequests,
  updateStationRequestStatus,
  approveStationRequest,
  STATION_REQUEST_STATUS_LABEL,
  type StationRequestDraft,
} from '../utils/stationRequests';
import { ConcursosSearch, ConcursoResult } from './ConcursosSearch';
import { callGeminiAPI } from '../utils/gemini';
import { openCoupledWindow } from '../utils/media';
import { ModalShell, btnPrimary, btnSecondary, btnGhost } from './ui';
import { dedupeStations, isProtectedPreview } from '../utils/stationDedupe';
import { GuidedTour } from './GuidedTour';
import { PlansPixSupport } from './PlansPixSupport';
import { QuestaoDoDia } from './QuestaoDoDia';
import { RevisaoDoDia } from './RevisaoDoDia';
import type { StationCreationTab } from './StationCreationSystem';
import { PosterDashboardHero } from './PosterDashboardHero';
import { StationTitle, StationBadge, BancaBadge, StationCounters, stationQuestionCount } from './StationTitle';
import {
  buildEditalExtractionPrompt,
  parseEditalExtraction,
  formatTafValue,
} from '../utils/editalExtraction';

interface DashboardProps {
  courses: CourseData[];
  /** Painel Geral primeiro para visitante e aluno; catálogo depois (decisão de Renan em 12/12/2026). */
  isGuest?: boolean;
  catalogSlot?: React.ReactNode;
  page?: 'home' | 'stations' | 'radar' | 'tools';
  onOpenCourse: (id: string) => void;
  onDeleteCourse: (id: string) => void;
  onCreateCourse: (title: string, banca: string, vagas: string, extraData?: Partial<CourseData>) => void;
  onUpdateCourse?: (updated: CourseData) => void;
  onLoadUnifiedModel?: (type: 'pcmg-teste') => void;
  currentUserId?: string;
  currentUserEmail?: string;
  isSuperAdmin?: boolean;
  onOpenPlans?: () => void;
  onCloseRadar?: () => void;
  onOpenCourseTab?: (courseId: string, tab: StationCreationTab) => void;
  onOpenCourseDiscipline?: (courseId: string, discipline: string) => void;
  onOpenPreviewTab?: (tab: StationCreationTab) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  courses,
  isGuest = false,
  catalogSlot,
  page = 'home',
  onOpenCourse,
  onDeleteCourse,
  onCreateCourse,
  onLoadUnifiedModel,
  onUpdateCourse,
  currentUserId,
  currentUserEmail,
  isSuperAdmin = false,
  onOpenPlans,
  onCloseRadar,
  onOpenCourseTab,
  onOpenCourseDiscipline,
  onOpenPreviewTab,
}) => {

  const [showNewModal, setShowNewModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newBanca, setNewBanca] = useState('');
  const [newVagas, setNewVagas] = useState('');
  
  // Edit mode states
  const [editCourseId, setEditCourseId] = useState<string | null>(null);

  // PDF import states
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfUrl, setPdfUrl] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractedData, setExtractedData] = useState<Partial<CourseData> | null>(null);
  const [extractedTextPreview, setExtractedTextPreview] = useState('');
  const [extractError, setExtractError] = useState('');
  const [step, setStep] = useState<'initial' | 'review'>('initial');
  // Dois caminhos de estação (19/12/2026): aluno cria a própria ou
  // solicita a criação. Solicitação hoje é rascunho honesto neste
  // aparelho (fila no servidor depende de decisão do Renan).
  const [creationPath, setCreationPath] = useState<'choose' | 'self' | 'request'>('choose');
  const [requestForm, setRequestForm] = useState({
    concurso: '',
    cargo: '',
    banca: '',
    editalUrl: '',
    disciplinas: '',
    observacoes: '',
  });
  const [stationRequests, setStationRequests] = useState<StationRequestDraft[]>(() =>
    loadStationRequests()
  );
  const [requestFeedback, setRequestFeedback] = useState('');
  const [serverRequests, setServerRequests] = useState<StationRequestDraft[]>([]);
  const [adminQueue, setAdminQueue] = useState<StationRequestDraft[]>([]);
  const [queueFeedback, setQueueFeedback] = useState('');
  React.useEffect(() => {
    if (currentUserId) {
      fetchMyStationRequests(currentUserId).then(setServerRequests).catch(() => setServerRequests([]));
    }
    if (isSuperAdmin) {
      fetchAllStationRequests()
        .then(setAdminQueue)
        .catch(() => setQueueFeedback('Fila no servidor ainda não abriu: a regra de solicitações aguarda publicação.'));
    }
  }, [currentUserId, isSuperAdmin]);
  
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  // Fechamento Fase 1 (13/12/2026): demonstrações genéricas fora do
  // visual; só a estação prévia PC MG e as estações do aluno aparecem.
  const visibleCourses = dedupeStations(courses.filter(
    (c) => !c.isDemo || c.demoType === 'pcmg-teste'
  ));
  const continueCourse = [...visibleCourses].sort(
    (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
  )[0];
  const [showConcursos, setShowConcursos] = useState(false);

  // NotebookLM URL state
  const [notebookUrl, setNotebookUrl] = useState(() => {
    return localStorage.getItem('synapse_notebooklm_url') || 'https://notebooklm.google.com';
  });
  const [isEditingNotebookUrl, setIsEditingNotebookUrl] = useState(false);
  const [tempNotebookUrl, setTempNotebookUrl] = useState(notebookUrl);

  const handleSaveNotebookUrl = () => {
    const formatted = tempNotebookUrl.trim() || 'https://notebooklm.google.com';
    setNotebookUrl(formatted);
    localStorage.setItem('synapse_notebooklm_url', formatted);
    setIsEditingNotebookUrl(false);
  };

  const handleOpenNotebookLM = () => {
    const targetUrl = localStorage.getItem('synapse_notebooklm_url') || notebookUrl || 'https://notebooklm.google.com';
    if (!openCoupledWindow(targetUrl)) {
      alert('Não foi possível abrir o NotebookLM: link inválido ou pop-ups bloqueados. Permita pop-ups e tente de novo.');
    }
  };
  const [searchInitialStatus, setSearchInitialStatus] = useState<string>('todos');
  const [searchInitialBanca, setSearchInitialBanca] = useState<string>('Todas');
  const [searchInitialEstado, setSearchInitialEstado] = useState<string>('TODOS');

  const openRadarWithFilter = (status = 'todos', banca = 'Todas', estado = 'TODOS') => {
    setSearchInitialStatus(status);
    setSearchInitialBanca(banca);
    setSearchInitialEstado(estado);
    setShowConcursos(true);
  };

  const resetModal = () => {
    setShowNewModal(false);
    setEditCourseId(null);
    setNewTitle('');
    setNewBanca('');
    setNewVagas('');
    setPdfFile(null);
    setPdfUrl('');
    setExtractedData(null);
    setExtractedTextPreview('');
    setExtractError('');
    setStep('initial');
    setIsExtracting(false);
    setCreationPath('choose');
    setRequestFeedback('');
  };

  const handleEditClick = (e: React.MouseEvent, course: CourseData) => {
    e.stopPropagation();
    setEditCourseId(course.id);
    setNewTitle(course.title);
    setNewBanca(course.banca || '');
    setNewVagas(course.vagas || '');
    setShowNewModal(true);
    setStep('initial');
    setCreationPath('self');
  };

  const handleSaveStationRequest = async () => {
    if (!requestForm.concurso.trim() || !requestForm.cargo.trim()) {
      setRequestFeedback('Informe pelo menos o concurso/órgão e o cargo.');
      return;
    }
    const { request, mode } = await submitStationRequest(
      {
        concurso: requestForm.concurso.trim(),
        cargo: requestForm.cargo.trim(),
        banca: requestForm.banca.trim() || undefined,
        editalUrl: requestForm.editalUrl.trim() || undefined,
        disciplinas: requestForm.disciplinas.trim() || undefined,
        observacoes: requestForm.observacoes.trim() || undefined,
      },
      currentUserId && currentUserEmail ? { uid: currentUserId, email: currentUserEmail } : undefined
    );
    setStationRequests(loadStationRequests());
    if (mode === 'servidor') setServerRequests((list) => [request, ...list]);
    setRequestForm({ concurso: '', cargo: '', banca: '', editalUrl: '', disciplinas: '', observacoes: '' });
    setRequestFeedback(
      mode === 'servidor'
        ? `Solicitação recebida na fila (${request.concurso} · ${request.cargo}). Acompanhe o status aqui.`
        : `Solicitação preparada neste aparelho (${request.concurso} · ${request.cargo}). A fila no servidor ainda não abriu: copie o resumo abaixo e envie ao Renan.`
    );
  };

  const handleQueueAction = async (
    req: StationRequestDraft,
    action: 'aprovar' | 'producao' | 'recusar'
  ) => {
    try {
      if (action === 'aprovar') {
        const stationId = await approveStationRequest(req);
        setQueueFeedback(`Aprovada: estação rascunho criada (${stationId}) para ${req.authorEmail || 'o aluno'}.`);
      } else {
        await updateStationRequestStatus(req.id, action === 'producao' ? 'em-producao' : 'recusada');
        setQueueFeedback(action === 'producao' ? 'Marcada em produção.' : 'Solicitação recusada.');
      }
      setAdminQueue(await fetchAllStationRequests());
    } catch (err: any) {
      setQueueFeedback(
        err?.message || 'Não foi possível atualizar a fila. Se a regra ainda não foi publicada, o servidor recusa — nada foi alterado.'
      );
    }
  };

  const handleCopyStationRequest = async (draft: StationRequestDraft) => {
    try {
      await navigator.clipboard.writeText(stationRequestSummary(draft));
      setRequestFeedback('Resumo copiado. É só colar e enviar ao Renan.');
    } catch {
      setRequestFeedback('Não foi possível copiar automaticamente neste aparelho.');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setPdfFile(e.target.files[0]);
    }
  };

  const handleExtractPDF = async () => {
    setExtractError('');
    if (!pdfFile) {
      setExtractError(
        'Edital não lido: o SYNAPSE não baixa o edital a partir do link. Abra a fonte, baixe o PDF oficial e selecione o arquivo aqui — ou preencha os dados manualmente.'
      );
      return;
    }
    setIsExtracting(true);
    try {
      const text = await extractTextFromPDF(pdfFile);
      setExtractedTextPreview(text.slice(0, 1200));
      const result = await callGeminiAPI(
        buildEditalExtractionPrompt(text),
        'Você é um especialista em análise de edital. Retorne apenas JSON válido conforme instruído, sem fundir disciplinas e sem inventar peso, questão ou teste do TAF.'
      );
      const extraction = parseEditalExtraction(result);
      const cleaned: Partial<CourseData> & { cargo?: string; avisos?: string[] } = {
        banca: extraction.banca || '',
        vagas: extraction.vagas || '',
        remuneracao: extraction.remuneracao,
        requisitos: extraction.requisitos,
        resumoIA: extraction.resumoIA,
        etapas: extraction.etapas,
        questoes: extraction.questoes,
        taf: extraction.taf.hasTaf ? extraction.taf : undefined,
        cargo: extraction.cargo,
        avisos: extraction.avisos,
      };
      setExtractedData(cleaned);
      setNewBanca(cleaned.banca || '');
      setNewVagas(cleaned.vagas || '');
      if (cleaned.cargo && !newTitle) setNewTitle(cleaned.cargo);
      setStep('review');
    } catch (err: any) {
      setExtractedData(null);
      setExtractError(err?.message || 'Falha na extração. O edital não foi importado; preencha os dados manualmente se quiser prosseguir.');
    } finally {
      setIsExtracting(false);
    }
  };

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    
    if (editCourseId) {
       const existing = courses.find(c => c.id === editCourseId);
       if (existing && onUpdateCourse) {
         onUpdateCourse({
           ...existing,
           title: newTitle.trim(),
           banca: newBanca.trim(),
           vagas: newVagas.trim(),
         });
       }
    } else {
       const { cargo: _cargo, avisos: _avisos, ...extra } = (extractedData || {}) as Partial<CourseData> & { cargo?: string; avisos?: string[] };
       onCreateCourse(newTitle.trim(), newBanca.trim(), newVagas.trim(), extractedData ? extra : undefined);
    }
    
    resetModal();
  };


  return (
    <div id="dashboard" className={page === 'home' ? 'w-full min-w-0 max-w-none overflow-x-clip px-0 py-0' : 'w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-6 space-y-6'}>
      {page === 'radar' ? (
        <ConcursosSearch
          initialStatusFilter={searchInitialStatus}
          initialBancaFilter={searchInitialBanca}
          initialEstadoFilter={searchInitialEstado}
          onClose={() => {
            setShowConcursos(false);
            setSearchInitialStatus('todos');
            setSearchInitialBanca('Todas');
            setSearchInitialEstado('TODOS');
            onCloseRadar?.();
          }}
          onImportEdital={(url, concurso?: ConcursoResult) => {
            setShowConcursos(false);
            setPdfUrl(url);
            setPdfFile(null);
            setExtractedData(null);
            setExtractedTextPreview('');
            if (concurso) {
              setNewTitle(`${concurso.orgao} — ${concurso.cargo}`);
              setNewBanca(concurso.banca || '');
              setNewVagas(concurso.vagas || '');
            }
            setExtractError(
              'Link da fonte guardado, mas o edital NÃO foi lido a partir dele. Baixe o PDF oficial na fonte e selecione o arquivo, ou crie a estação com os dados pré-preenchidos e confira tudo no edital oficial.'
            );
            setShowNewModal(true);
            setStep('initial');
          }}
        />
      ) : (
        <div className="flex flex-col gap-6">
          {page === 'stations' && (
            <div className="order-0 min-w-0">
              <p className="text-xs font-bold uppercase tracking-widest text-cyan-300">SYNAPSE Studeis</p>
              <h1 className="mt-1 text-2xl font-extrabold text-white">Estações</h1>
              <p className="mt-1 text-sm text-slate-400">Catálogo, prévia PC MG e suas estações numa página só.</p>
            </div>
          )}
          {/* Painel com a cara do cartaz (protótipo visual): saudação,
              anel e barras com progresso real; Continuar segue aqui. */}
          <div className={page === 'home' ? 'order-1 w-full min-w-0' : 'hidden'}>
            <PosterDashboardHero
              courses={visibleCourses}
              continueCourse={continueCourse}
              isGuest={isGuest}
              onOpenCourse={onOpenCourse}
              onOpenDiscipline={onOpenCourseDiscipline}
              onOpenPreview={() => onLoadUnifiedModel && onLoadUnifiedModel('pcmg-teste')}
            />
          </div>

          {/* Revisão do Dia: fila curta real no Início (28/12/2026). */}
          <div className={page === 'home' ? 'order-2 mx-auto w-full min-w-0 max-w-7xl px-4 pt-6 sm:px-6 lg:px-8 xl:px-10' : 'hidden'}>
            <RevisaoDoDia
              courses={visibleCourses}
              continueCourse={continueCourse}
              isGuest={isGuest}
              onOpenCourseTab={(id, tab) => (onOpenCourseTab ? onOpenCourseTab(id, tab) : onOpenCourse(id))}
              onOpenPreviewTab={(tab) =>
                onOpenPreviewTab
                  ? onOpenPreviewTab(tab)
                  : onLoadUnifiedModel && onLoadUnifiedModel('pcmg-teste')
              }
            />
          </div>

          {/* Questão do Dia: treino diário leve logo no Painel Geral (22/12/2026). */}
          <div className={page === 'home' ? 'syn-nav-destination order-3 mx-auto w-full min-w-0 max-w-7xl px-4 pt-6 sm:px-6 lg:px-8 xl:px-10' : 'hidden'} id="questao-do-dia">
            <QuestaoDoDia
              isGuest={isGuest}
              comentadaLabel="Abrir comentário na estação prévia"
              onOpenComentada={() => {
                if (onOpenPreviewTab) onOpenPreviewTab('prova-comentada');
                else {
                  const preview = visibleCourses.find((c) => c.demoType === 'pcmg-teste');
                  if (preview) onOpenCourse(preview.id);
                  else if (onLoadUnifiedModel) onLoadUnifiedModel('pcmg-teste');
                }
              }}
            />
          </div>

          {/* Catálogo depois do Painel Geral, também para o visitante (12/12/2026).
              Visitante: agenda de hoje, estação prévia aberta e Minhas Estações vêm antes. */}
          {catalogSlot && <div className={page === 'stations' ? 'order-4' : 'hidden'}>{catalogSlot}</div>}

          {/* Welcome & Stats Banner (Radar) */}
      <div className={`${'hidden'} relative overflow-hidden rounded-3xl bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 md:p-6 space-y-4`}>
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="text-xl md:text-2xl font-extrabold text-white tracking-tight font-display mb-1">
              Radar de Concursos
            </h1>
            <p className="text-xs md:text-sm text-slate-300 flex items-center gap-1.5">
              <span>Acompanhe editais e concursos quando quiser planejar a próxima estação.</span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => openRadarWithFilter('todos')}
              className={`${btnSecondary} group`}
            >
              <Search className="w-4 h-4 text-cyan-300 group-hover:scale-110 transition-transform" />
              <span>Radar de Concursos</span>
            </button>
          </div>
        </div>

        {/* Dynamic Quick Filters Bar on Dashboard */}
        <div className="relative z-10 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-400 font-semibold text-[11px] mr-1">Alertas Ativos:</span>
            <button
              onClick={() => openRadarWithFilter('todos', 'Todas', 'MG')}
              className="bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 px-3 py-1 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
              <span>🔺 Minas Gerais (MG)</span>
            </button>
            <button
              onClick={() => openRadarWithFilter('todos', 'Todas', 'BR')}
              className="bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 px-3 py-1 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span>🇧🇷 Federais (BR)</span>
            </button>
            <button
              onClick={() => openRadarWithFilter('aberto')}
              className="bg-slate-800/90 hover:bg-slate-700 border border-slate-700/80 text-slate-300 px-2.5 py-1 rounded-xl text-xs font-semibold transition-all cursor-pointer"
            >
              Inscrições Abertas
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => openRadarWithFilter('todos', 'FGV')}
              className="bg-slate-800/90 hover:bg-slate-700 border border-slate-700/80 text-slate-300 px-2.5 py-1 rounded-xl text-xs font-semibold transition-all cursor-pointer"
            >
              FGV
            </button>
            <button
              onClick={() => openRadarWithFilter('todos', 'Cebraspe')}
              className="bg-slate-800/90 hover:bg-slate-700 border border-slate-700/80 text-slate-300 px-2.5 py-1 rounded-xl text-xs font-semibold transition-all cursor-pointer"
            >
              Cebraspe
            </button>
          </div>
        </div>
      </div>

      {/* Estação prévia PC MG: aberta ao visitante logo após a agenda;
          base no edital anterior 04/2024 até o novo edital sair. */}
      <div className={page === 'stations' ? 'order-5' : 'hidden'}>
        <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-800 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-500" />
              <span>Estação prévia para o próximo edital</span>
            </h2>
          </div>
          <span className="text-sm text-slate-500 dark:text-slate-400">Base: edital anterior 04/2024</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* Estação prévia PC MG — base no edital anterior 04/2024 */}
          <div className="bg-white dark:bg-slate-900/80 border border-amber-300/70 dark:border-amber-800/70 hover:border-amber-500/50 rounded-2xl p-4 flex flex-col justify-between transition-all group shadow-xs">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <StationBadge>Prévia · base 04/2024</StationBadge>
              </div>
              <StationTitle title="PC MG Investigador — Prévia para o próximo edital" size="md" className="mb-1.5" />
              {(() => {
                const preview = visibleCourses.find((c) => c.demoType === 'pcmg-teste');
                return preview ? (
                  <StationCounters
                    materials={preview.materials?.length || 0}
                    questions={stationQuestionCount(preview.questoes)}
                    className="mb-2"
                  />
                ) : null;
              })()}
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                Preparação para o edital que vai sair, com base no edital anterior 04/2024. Matérias serão incluídas ou excluídas quando o novo edital sair.
              </p>
            </div>
            <button
              onClick={() => onLoadUnifiedModel && onLoadUnifiedModel('pcmg-teste')}
              className="w-full text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:hover:bg-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800 py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Abrir estação prévia PC MG e iniciar os estudos</span>
            </button>
          </div>
        </div>
      </div>


      {/* Ferramentas: um caminho por ação (Radar fica só no banner acima) */}
      <div className={page === 'tools' ? 'order-7 grid grid-cols-1 md:grid-cols-2 gap-3.5' : 'hidden'}>
        {/* Tutor IA Gemini */}
        <div className="bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between space-y-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-500 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">Tutor IA Gemini</h4>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Tire dúvidas doutrinárias, esquematize jurisprudências e resolva questões comentadas.
              </p>
            </div>
          </div>
          <button
            onClick={() => window.dispatchEvent(new CustomEvent('open-gemini-chat', { detail: 'Como você pode me ajudar a montar um plano de estudos eficiente hoje?' }))}
            className="w-full text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/50 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Consultar Tutor IA</span>
          </button>
        </div>

        {/* NotebookLM Bridge */}
        <div className="bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between space-y-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500 shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">Google NotebookLM</h4>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Link externo oficial do Google (abre em janela acoplada; login direto lá).
              </p>
            </div>
          </div>
          <button
            onClick={handleOpenNotebookLM}
            className="w-full text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>Abrir NotebookLM (janela acoplada)</span>
            <ExternalLink className="w-3.5 h-3.5 text-amber-500" />
          </button>
        </div>
      </div>

      {/* Study Agenda Compact Widget */}
      <div className={page === 'home' ? 'order-4 mx-auto w-full min-w-0 max-w-7xl px-4 pb-6 pt-6 sm:px-6 lg:px-8 xl:px-10' : 'hidden'}>
        <StudyAgendaCompactWidget
          onOpenFullCalendar={() => window.dispatchEvent(new CustomEvent('open-floating-calendar'))}
          planTitle={continueCourse ? continueCourse.title : undefined}
          planDetail={
            continueCourse
              ? (() => {
                  const next = (continueCourse.materials || []).find((m) => !m.completed);
                  const done = (continueCourse.materials || []).filter((m) => m.completed).length;
                  const total = continueCourse.materials?.length || 0;
                  return next
                    ? `Próximo material: ${next.title} · ${done} de ${total} concluídos`
                    : total > 0
                      ? `Todos os ${total} materiais concluídos. Revise flashcards e simulados.`
                      : 'Abra a estação para começar pelos materiais da grade.';
                })()
              : undefined
          }
          onOpenPlan={continueCourse ? () => onOpenCourse(continueCourse.id) : undefined}
        />
        <div className="mt-4">
          <StudyPlanAssistant course={continueCourse} onOpenCourse={onOpenCourse} isGuest={isGuest} onOpenPlans={onOpenPlans} />
        </div>
      </div>

      {/* Minhas Estações */}
      <section className={page === 'stations' ? 'order-3' : 'hidden'}>
      <div className="mb-6 flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Minhas Estações ({visibleCourses.length})
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Selecione uma estação para abrir a grade de estudos acoplada
          </p>
        </div>
        <div className="flex items-center gap-2">
          <GuidedTour tourId="criar-estacao" userId={currentUserId} autoOpen={!isGuest} />
          <button
            onClick={() => { if (isGuest && onOpenPlans) { onOpenPlans(); return; } setEditCourseId(null); setShowNewModal(true); setStep('initial'); }}
            className={btnPrimary}
          >
            <Plus className="w-4 h-4" /> Nova Estação
          </button>
        </div>
      </div>

      {visibleCourses.length === 0 ? (
        <div className="text-center py-16 bg-slate-100 dark:bg-slate-900/50 rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 p-8">
          <GraduationCap className="w-16 h-16 text-slate-600 mx-auto mb-4" />
          <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-2">
            Nenhuma Estação Cadastrada
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto mb-6">
            Crie sua primeira estação de estudos ou abra a estação prévia PC MG acima.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 max-w-lg mx-auto">
            <button
              onClick={() => { if (isGuest && onOpenPlans) { onOpenPlans(); return; } setShowNewModal(true); }}
              className={btnPrimary}
            >
              <Plus className="w-4 h-4" /> Criar Minha Estação
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleCourses.map((course) => {
            const completedCount = course.materials?.filter((m) => m.completed).length || 0;
            const totalMaterials = course.materials?.length || 0;
            const computedProgress =
              totalMaterials > 0 ? Math.round((completedCount / totalMaterials) * 100) : 0;

            return (
              <div
                key={course.id}
                className="group relative flex min-w-0 max-w-full flex-col justify-between overflow-hidden rounded-3xl border border-indigo-500/25 bg-slate-950 p-4 text-slate-100 transition-all duration-300 hover:border-cyan-400/50 hover:shadow-xl hover:shadow-indigo-500/20 sm:p-6"
              >
                <div>
                  {/* Top Badges: selo da banca horizontal em largura total */}
                  <div className="mb-4 space-y-2">
                    <BancaBadge banca={course.banca} />
                    <div className="flex items-center justify-between gap-2">
                      {(course.isDemo || course.id.startsWith('estacao-')) ? (
                        <StationBadge>
                          {course.demoType === 'pcmg-teste' ? 'Prévia' : 'Demonstração'}
                        </StationBadge>
                      ) : (
                        <span />
                      )}

                      {/* Trash Button */}
                      {!isGuest && (isSuperAdmin || (Boolean(course.authorId) && course.authorId === currentUserId)) && (
                      <div className="flex shrink-0 gap-1">
                        <button onClick={(e) => handleEditClick(e, course)} className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold text-slate-600 hover:bg-indigo-100 hover:text-indigo-700 dark:text-slate-300 dark:hover:bg-indigo-500/10" title="Editar estação"><Edit3 className="w-3.5 h-3.5" /> Editar</button>
                        {!isProtectedPreview(course) && <button onClick={(e) => { e.stopPropagation(); setDeleteConfirmId(course.id); }} className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold text-slate-600 hover:bg-rose-100 hover:text-rose-700 dark:text-slate-300 dark:hover:bg-rose-500/10" title="Excluir estação duplicada ou com erro"><Trash2 className="w-3.5 h-3.5" /> Excluir</button>}
                      </div>)}
                    </div>
                  </div>

                  {/* Title */}
                  <div
                    onClick={() => onOpenCourse(course.id)}
                    className="cursor-pointer mb-2"
                  >
                    <StationTitle title={course.title} size="md" />
                  </div>
                  <StationCounters
                    materials={totalMaterials}
                    questions={stationQuestionCount(course.questoes)}
                    className="mb-3"
                  />

                  {/* Details Badges */}
                  <div className="space-y-2 mb-6 text-xs text-slate-800 dark:text-slate-300">
                    {course.vagas && (
                      <div className="flex items-center gap-2">
                        <Briefcase className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <span className="min-w-0 break-words">Vagas: {course.vagas}</span>
                      </div>
                    )}
                    {course.remuneracao && (
                      <div className="flex items-center gap-2">
                        <Award className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="min-w-0 break-words">{course.remuneracao}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <FileCheck2 className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
                      <span>
                        {completedCount} de {totalMaterials} mídias concluídas
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  {/* Progress Bar */}
                  <div className="mb-4">
                    <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                      <span className="text-slate-600 dark:text-slate-400">Materiais concluídos</span>
                      <span className="text-indigo-300 font-mono">{computedProgress}%</span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-md overflow-hidden p-0.5 border border-slate-300 dark:border-slate-700/50">
                      <div
                        className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400 rounded-sm transition-all duration-500"
                        style={{ width: `${computedProgress}%` }}
                      />
                    </div>
                  </div>

                  {/* Action Button */}
                  <button
                    onClick={() => onOpenCourse(course.id)}
                    className={`${btnSecondary} w-full min-w-0 max-w-full whitespace-normal text-center`}
                  >
                    <span>Entrar na Estação</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      </section>

      {isSuperAdmin && page === 'stations' && (
        <section className="order-7 rounded-3xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/60 p-4 md:p-5 space-y-3 min-w-0">
          <h3 className="font-bold text-slate-800 dark:text-white">Fila de solicitações de estação (super admin)</h3>
          {queueFeedback && <p className="text-xs text-slate-600 dark:text-slate-400">{queueFeedback}</p>}
          {adminQueue.length === 0 ? (
            <p className="text-xs text-slate-500">Nenhuma solicitação na fila do servidor.</p>
          ) : (
            <ul className="space-y-2">
              {adminQueue.map((req) => (
                <li key={req.id} className="min-w-0 rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                  <p className="text-sm font-bold text-slate-800 dark:text-white break-words">{req.concurso} · {req.cargo}</p>
                  <p className="text-[11px] text-slate-500 break-words">
                    {STATION_REQUEST_STATUS_LABEL[req.status]} · {req.authorEmail || 'sem e-mail'}
                    {req.banca ? ` · Banca: ${req.banca}` : ''}
                    {req.disciplinas ? ` · Disciplinas: ${req.disciplinas}` : ''}
                  </p>
                  {req.status !== 'entregue' && req.status !== 'recusada' && (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={`${btnPrimary} flex-1`} onClick={() => handleQueueAction(req, 'aprovar')}>Aprovar e criar rascunho</button>
                      <button type="button" className={`${btnSecondary} flex-1`} onClick={() => handleQueueAction(req, 'producao')}>Em produção</button>
                      <button type="button" className="flex-1 rounded-xl border border-rose-300 dark:border-rose-800 px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-400" onClick={() => handleQueueAction(req, 'recusar')}>Recusar</button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div className={page === 'stations' ? 'syn-support-library order-8 space-y-3.5 min-w-0' : 'hidden'}>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/60 p-4 md:p-5">
          <p className="min-w-0 break-words text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Quer usar uma estação, criar a sua ou montar seu plano de estudos?
          </p>
          <button type="button" onClick={onOpenPlans} className={`${btnSecondary} shrink-0`}>Ver planos</button>
        </div>
        <PlansPixSupport mode="support-library" isSuperAdmin={isSuperAdmin} isGuest={isGuest} currentUserId={currentUserId} currentUserEmail={currentUserEmail} />
      </div>

      {/* New Course Modal */}
      {showNewModal && (
        <ModalShell onClose={resetModal} size="md" label={editCourseId ? 'Editar Estação' : 'Criar Nova Estação'}>
          <div className="p-6 md:p-8">
            <h3 className="text-xl font-bold text-slate-800 dark:text-white mb-2">
              {editCourseId ? 'Editar Estação' : 'Criar Nova Estação'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mb-6">
              {editCourseId
                ? 'Edite as informações do cartão de acesso.'
                : creationPath === 'choose'
                  ? 'Escolha como a sua estação nasce.'
                  : creationPath === 'request'
                    ? 'Conte o concurso e o cargo. A gente organiza a criação para você.'
                    : 'Importe o edital (PDF) ou defina o nome manualmente.'}
            </p>

            {!editCourseId && creationPath === 'choose' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-2">
                <button
                  type="button"
                  onClick={() => setCreationPath('self')}
                  className="min-w-0 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 text-left hover:border-indigo-500 transition-all"
                >
                  <Hammer className="w-6 h-6 text-indigo-500 mb-2" />
                  <span className="block text-sm font-bold text-slate-800 dark:text-white">Eu mesmo crio</span>
                  <span className="mt-1 block text-xs text-slate-600 dark:text-slate-400">
                    Importo o edital ou monto manualmente, confiro a grade e já começo.
                    Nasce em rascunho, só meu; publicar no catálogo passa pela aprovação do Renan.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setCreationPath('request')}
                  className="min-w-0 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 text-left hover:border-indigo-500 transition-all"
                >
                  <Send className="w-6 h-6 text-indigo-500 mb-2" />
                  <span className="block text-sm font-bold text-slate-800 dark:text-white">Solicitar criação</span>
                  <span className="mt-1 block text-xs text-slate-600 dark:text-slate-400">
                    Informo concurso e cargo e a criação é organizada para mim, com
                    material original ou os links da plataforma que já comprei.
                  </span>
                </button>
              </div>
            )}

            {!editCourseId && creationPath === 'request' && (
              <div className="mb-2 space-y-3">
                <button
                  type="button"
                  onClick={() => setCreationPath('choose')}
                  className="text-xs font-bold text-indigo-600 dark:text-indigo-300"
                >
                  ← Voltar aos caminhos
                </button>
                {(
                  [
                    ['concurso', 'Concurso / órgão *', 'Ex.: Polícia Civil de Minas Gerais'],
                    ['cargo', 'Cargo *', 'Ex.: Investigador de Polícia I'],
                    ['banca', 'Banca (se já definida)', 'Ex.: FGV'],
                    ['editalUrl', 'Link do edital na fonte oficial', 'Cole o link do órgão ou da banca'],
                    ['disciplinas', 'Disciplinas que mais precisa', 'Ex.: Direito Penal, Medicina Legal'],
                    ['observacoes', 'Observações', 'Já tem plataforma comprada? Qual?'],
                  ] as const
                ).map(([field, label, placeholder]) => (
                  <label key={field} className="block">
                    <span className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">{label}</span>
                    <input
                      value={requestForm[field]}
                      onChange={(e) => setRequestForm((f) => ({ ...f, [field]: e.target.value }))}
                      placeholder={placeholder}
                      className="w-full min-w-0 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-800 dark:text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </label>
                ))}
                <button type="button" onClick={handleSaveStationRequest} className={`${btnPrimary} w-full`}>
                  <Send className="w-4 h-4" /> Enviar solicitação
                </button>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Com conta conectada e a fila aberta, a solicitação entra no servidor
                  e você acompanha o status aqui. Se a fila ainda não tiver aberto,
                  ela fica preparada neste aparelho, com resumo para copiar — a tela
                  diz qual dos dois aconteceu, sem fingir envio.
                </p>
                {requestFeedback && (
                  <p className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 p-3 text-xs text-emerald-800 dark:text-emerald-300">
                    {requestFeedback}
                  </p>
                )}
                {serverRequests.length > 0 && (
                  <ul className="space-y-2">
                    {serverRequests.map((req) => (
                      <li key={req.id} className="min-w-0 rounded-xl border border-indigo-200 dark:border-indigo-900/50 p-3">
                        <span className="block truncate text-xs font-bold text-slate-800 dark:text-white">{req.concurso} · {req.cargo}</span>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">{STATION_REQUEST_STATUS_LABEL[req.status]}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {stationRequests.length > 0 && (
                  <ul className="space-y-2">
                    {stationRequests.map((draft) => (
                      <li
                        key={draft.id}
                        className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 p-3"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-bold text-slate-800 dark:text-white">
                            {draft.concurso} · {draft.cargo}
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                            {STATION_REQUEST_STATUS_LABEL[draft.status]}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyStationRequest(draft)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200"
                        >
                          <Copy className="w-3.5 h-3.5" /> Copiar resumo
                        </button>
                        <button
                          type="button"
                          onClick={() => setStationRequests(deleteStationRequest(draft.id))}
                          className="shrink-0 rounded-lg px-2 py-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-400"
                          aria-label={`Excluir solicitação ${draft.concurso} ${draft.cargo}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {step === 'initial' && !editCourseId && creationPath === 'self' && (
              <>
              <button
                type="button"
                onClick={() => setCreationPath('choose')}
                className="mb-3 text-xs font-bold text-indigo-600 dark:text-indigo-300"
              >
                ← Voltar aos caminhos
              </button>
              <div className="mb-6 bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-6 text-center">
                <Upload className="w-8 h-8 text-indigo-600 dark:text-indigo-400 mx-auto mb-3" />
                <h4 className="text-sm font-bold text-slate-800 dark:text-white mb-1">Importar Edital (PDF)</h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 mb-4">
                  A IA propõe disciplinas sem juntar matérias, questões, peso só se declarado e testes do TAF. Você confere a prévia editável antes de criar.
                </p>
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={handleFileChange}
                  className="hidden"
                  id="edital-upload"
                />
                <label
                  htmlFor="edital-upload"
                  className="inline-flex items-center gap-2 cursor-pointer bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 px-4 py-2 rounded-xl text-xs font-bold transition-all border border-slate-300 dark:border-transparent"
                >
                  Selecionar Arquivo PDF
                </label>
                {pdfFile && (
                  <div className="mt-3 text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-1">
                    <FileText className="w-3.5 h-3.5" /> {pdfFile.name}
                  </div>
                )}
                {pdfUrl && !pdfFile && (
                  <div className="mt-3 space-y-2">
                    <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                      Link da fonte guardado — o edital ainda NÃO foi lido a partir dele.
                    </p>
                    <button
                      type="button"
                      onClick={() => { if (!openCoupledWindow(pdfUrl)) alert('Não foi possível abrir a fonte: pop-ups bloqueados.'); }}
                      className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Abrir fonte em janela acoplada para baixar o PDF oficial
                    </button>
                  </div>
                )}
                {extractError && (
                  <div className="mt-3 p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs rounded-xl text-left">
                    {extractError}
                  </div>
                )}
                {(pdfFile || pdfUrl) && (
                  <button
                    onClick={handleExtractPDF}
                    disabled={isExtracting}
                    className="mt-3 w-full flex items-center justify-center gap-2 bg-indigo-600 dark:bg-indigo-600 hover:bg-indigo-500 dark:hover:bg-indigo-500 text-white font-bold px-4 py-2 rounded-xl transition-all disabled:opacity-50"
                  >
                    {isExtracting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-amber-300" />}
                    <span>{isExtracting ? 'Analisando Edital...' : pdfFile ? 'Ler PDF do Edital com IA' : 'Por que o link não é lido?'}</span>
                  </button>
                )}
              </div>
              </>
            )}

            {(editCourseId || creationPath === 'self') && (
            <form onSubmit={handleSubmitNew} className="space-y-4">
              {step === 'review' && extractedData && (
                <div className="mb-4 p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 rounded-xl max-h-64 overflow-y-auto">
                  <h4 className="text-sm font-bold text-emerald-800 dark:text-emerald-400 mb-2 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Extração Concluída
                  </h4>
                  <p className="text-xs text-emerald-700 dark:text-emerald-500 mb-3">Revise a estrutura extraída pela IA antes de confirmar — nada foi salvo ainda:</p>
                  {extractedTextPreview && (
                    <div className="mb-3 p-2 bg-white/60 dark:bg-slate-950/60 rounded-lg">
                      <p className="text-[10px] font-bold mb-1">Texto extraído do PDF (prévia):</p>
                      <p className="text-[10px] whitespace-pre-wrap max-h-24 overflow-y-auto">{extractedTextPreview}</p>
                    </div>
                  )}
                  <div className="space-y-2 text-xs text-emerald-800 dark:text-emerald-300">
                    <p><strong>Cargo:</strong> {(extractedData as any).cargo || newTitle}</p>
                    <p><strong>Remuneração:</strong> {extractedData.remuneracao || 'Não informada'}</p>
                    <p><strong>Requisitos:</strong> {extractedData.requisitos || 'Não informados'}</p>
                    <p><strong>Banca:</strong> {extractedData.banca || newBanca}</p>
                    <p><strong>Vagas:</strong> {extractedData.vagas || newVagas}</p>
                    
                    <div className="pt-2">
                      <strong className="block mb-1">Etapas ({extractedData.etapas?.length || 0}):</strong>
                      <ul className="list-disc list-inside pl-1">
                        {extractedData.etapas?.map((e: any, i: number) => (
                          <li key={i}>{e.nome} <span className="opacity-70">({e.caracter})</span></li>
                        ))}
                      </ul>
                    </div>

                    {(extractedData as any).avisos?.length > 0 && (
                      <ul className="space-y-1 font-semibold text-amber-700 dark:text-amber-400">
                        {(extractedData as any).avisos.map((a: string, i: number) => (
                          <li key={i}>⚠ {a}</li>
                        ))}
                      </ul>
                    )}

                    <div className="pt-2">
                      <strong className="block mb-1">
                        Disciplinas ({extractedData.questoes?.length || 0}) — prévia editável, uma linha por disciplina:
                      </strong>
                      <div className="space-y-1.5">
                        {extractedData.questoes?.map((q: any) => (
                          <div key={q.id} className="grid grid-cols-[1fr_56px_56px_auto] items-center gap-1.5">
                            <input
                              value={q.materia}
                              onChange={(e) =>
                                setExtractedData((prev: any) => ({
                                  ...prev,
                                  questoes: prev.questoes.map((x: any) =>
                                    x.id === q.id ? { ...x, materia: e.target.value } : x
                                  ),
                                }))
                              }
                              className="min-w-0 bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-900 rounded-lg px-2 py-1 text-xs text-slate-800 dark:text-white"
                              aria-label="Disciplina"
                            />
                            <input
                              type="number"
                              min="0"
                              value={q.questoes || ''}
                              placeholder="Q"
                              onChange={(e) =>
                                setExtractedData((prev: any) => ({
                                  ...prev,
                                  questoes: prev.questoes.map((x: any) =>
                                    x.id === q.id ? { ...x, questoes: Number(e.target.value) || 0 } : x
                                  ),
                                }))
                              }
                              className="bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-900 rounded-lg px-2 py-1 text-xs text-slate-800 dark:text-white"
                              aria-label="Questões"
                            />
                            <input
                              type="number"
                              min="0"
                              step="0.1"
                              value={q.pesoDeclarado ? q.peso : ''}
                              placeholder="Peso"
                              title="Só preencha se o edital declarar pontos por questão"
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                setExtractedData((prev: any) => ({
                                  ...prev,
                                  questoes: prev.questoes.map((x: any) =>
                                    x.id === q.id
                                      ? { ...x, peso: v > 0 ? v : 1, pesoDeclarado: v > 0 }
                                      : x
                                  ),
                                }));
                              }}
                              className="bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-900 rounded-lg px-2 py-1 text-xs text-slate-800 dark:text-white"
                              aria-label="Peso declarado por questão"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setExtractedData((prev: any) => ({
                                  ...prev,
                                  questoes: prev.questoes.filter((x: any) => x.id !== q.id),
                                }))
                              }
                              className="p-1 text-slate-500 hover:text-rose-400"
                              title="Remover linha"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExtractedData((prev: any) => ({
                            ...prev,
                            questoes: [
                              ...(prev.questoes || []),
                              { id: `manual-q-${Date.now()}`, materia: '', questoes: 0, peso: 1, pesoDeclarado: false },
                            ],
                          }))
                        }
                        className="mt-1.5 inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        <Plus className="w-3.5 h-3.5" /> Adicionar disciplina que faltou
                      </button>
                      <p className="opacity-70 mt-1">
                        Peso em branco = edital não declarou; o peso da disciplina é o percentual de questões.
                      </p>
                    </div>

                    <div className="pt-2">
                      <strong className="block mb-1">
                        TAF do edital ({extractedData.taf?.tests.length || 0} teste(s)):
                      </strong>
                      {extractedData.taf?.hasTaf ? (
                        <ul className="list-disc list-inside pl-1">
                          {extractedData.taf.tests.map((t: any) => (
                            <li key={t.id}>
                              {t.nome}
                              <span className="opacity-70">
                                {' '}({t.minM !== undefined ? `M ${formatTafValue(t.minM, t.unidade || t.unit)}` : 'M conferir no edital'}
                                {' · '}
                                {t.minF !== undefined ? `F ${formatTafValue(t.minF, t.unidade || t.unit)}` : 'F conferir no edital'})
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="opacity-70">
                          Nenhum teste extraído e nenhum inventado. Confira na aba TAF após criar.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-300 mb-1">
                  Nome do Concurso / Estação *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Polícia Civil / Inspetor 2026"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2.5 text-sm text-slate-800 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-300 mb-1">
                  Banca Organizadora
                </label>
                <input
                  type="text"
                  placeholder="Ex: VUNESP, CEBRASPE, FGV"
                  value={newBanca}
                  onChange={(e) => setNewBanca(e.target.value)}
                  className="w-full bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2.5 text-sm text-slate-800 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-300 mb-1">
                  Número de Vagas
                </label>
                <input
                  type="text"
                  placeholder="Ex: 150 + CR"
                  value={newVagas}
                  onChange={(e) => setNewVagas(e.target.value)}
                  className="w-full bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2.5 text-sm text-slate-800 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 mt-6">
                <button
                  type="button"
                  onClick={resetModal}
                  className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-800 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-indigo-600 dark:bg-indigo-600 hover:bg-indigo-500 dark:hover:bg-indigo-500 text-white font-bold text-sm px-5 py-2.5 rounded-xl shadow-lg shadow-indigo-600/20 dark:shadow-indigo-500/20 transition-all"
                >
                  {editCourseId ? 'Salvar Alterações' : (step === 'review' ? 'Confirmar e Criar Estação' : 'Criar Estação')}
                </button>
              </div>
            </form>
            )}
          </div>
        </ModalShell>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <ModalShell onClose={() => setDeleteConfirmId(null)} size="sm" label="Excluir esta estação?">
          <div className="p-6">
            <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-2">Excluir esta estação?</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mb-6">
              Excluir permanentemente “{courses.find(c=>c.id===deleteConfirmId)?.title}”? Materiais, flashcards e progresso desta cópia serão perdidos. A estação prévia PC MG publicada é protegida e não entra nesta exclusão.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-200 dark:bg-slate-800 hover:bg-slate-100 transition-all"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  onDeleteCourse(deleteConfirmId);
                  setDeleteConfirmId(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 dark:bg-rose-600 hover:bg-indigo-500 dark:hover:bg-rose-500 transition-all"
              >
                Excluir definitivamente
              </button>
            </div>
          </div>
        </ModalShell>
      )}
        </div>
      )}
    </div>
  );
};
