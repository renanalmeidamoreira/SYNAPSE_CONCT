import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, Clock3, LibraryBig, Lock, Send, Undo2 } from 'lucide-react';
import { CourseData } from '../types';
import { useAuth } from './AuthContext';
import { btnPrimary, btnSecondary } from './ui';
import { dedupeStations } from '../utils/stationDedupe';
import { StationTitle, StationBadge, StationCounters, stationQuestionCount, shortBancaLabel } from './StationTitle';
import {
  StationDoc,
  approveStation,
  fetchPendingStations,
  fetchPublishedStations,
  returnStationToDraft,
} from '../utils/stations';

interface Props {
  /** Estações locais do usuário (para enviar à aprovação). */
  courses: CourseData[];
  /** Abre a estação publicada para estudar (App cuida de matrícula/progresso). */
  onOpenStation: (station: StationDoc) => void;
  /** Envia estação local para aprovação (ou publica, se super admin). */
  onSubmitStation: (course: CourseData) => Promise<void>;
  onToast: (text: string, type?: 'success' | 'warning' | 'info') => void;
}

/**
 * Catálogo de estações publicadas (Fase 1).
 * Visitante vê o catálogo; estudar exige cadastro (Google dentro do app).
 * Aluno envia a própria estação para aprovação; super admin aprova aqui.
 */
export function StationCatalog({ courses, onOpenStation, onSubmitStation, onToast }: Props) {
  const { user, isSuperAdmin, loginWithGoogle } = useAuth();
  const isGuest = !user || user.uid === 'guest_synapse_user' || Boolean((user as any).isGuest);

  const [published, setPublished] = useState<StationDoc[] | null>(null);
  const [pending, setPending] = useState<StationDoc[]>([]);
  const [catalogError, setCatalogError] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setPublished(dedupeStations(await fetchPublishedStations() as any) as any);
      setCatalogError(false);
    } catch (e) {
      console.warn('Catálogo de estações indisponível:', e);
      setPublished([]);
      setCatalogError(true);
    }
    if (isSuperAdmin) {
      try {
        setPending(await fetchPendingStations());
      } catch (e) {
        console.warn('Pendentes indisponíveis:', e);
        setPending([]);
      }
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    reload();
  }, [reload, user?.uid]);

  const handleApprove = async (station: StationDoc) => {
    setBusyId(station.id);
    try {
      await approveStation(station.id, user?.email || '');
      onToast(`Estação "${station.title}" publicada no catálogo.`);
      await reload();
    } catch (e) {
      console.warn(e);
      onToast('Não foi possível aprovar agora. Tente de novo.', 'warning');
    } finally {
      setBusyId(null);
    }
  };

  const handleReturn = async (station: StationDoc) => {
    setBusyId(station.id);
    try {
      await returnStationToDraft(station.id);
      onToast(`Estação "${station.title}" devolvida como rascunho ao autor.`, 'info');
      await reload();
    } catch (e) {
      console.warn(e);
      onToast('Não foi possível devolver agora. Tente de novo.', 'warning');
    } finally {
      setBusyId(null);
    }
  };

  // Demonstrações genéricas nunca são publicáveis. Exceção única
  // (13/12/2026): a estação prévia PC MG, promovida a estação de
  // estudos para o próximo edital, pode ser publicada no catálogo —
  // só pelo super admin (Renan), que é quem aprova. O id é o mesmo da
  // estação local, então publicar não duplica: grava em
  // stations/{mesmo id} e o progresso local continua onde estava.
  const isPublishablePreview = (c: CourseData) =>
    isSuperAdmin && c.demoType === 'pcmg-teste';
  const myLocalStations = dedupeStations(Array.from(
    new Map(
      courses
        .filter(
          (c) =>
            c.source !== 'catalog' && (!c.isDemo || isPublishablePreview(c))
        )
        .map((c) => [c.id, c] as const)
    ).values()
  ));
  // Status efetivo: se a estação já está no catálogo (publicada ou
  // pendente no servidor), não oferece publicar de novo, mesmo que o
  // status local esteja desatualizado (ex.: publicada em outro aparelho).
  const publishedIds = new Set((published || []).map((s) => s.id));
  const pendingIds = new Set(pending.map((s) => s.id));
  const effectiveStatus = (course: CourseData) =>
    publishedIds.has(course.id)
      ? 'published'
      : pendingIds.has(course.id)
        ? 'pending'
        : course.status;

  return (
    <section id="station-catalog" className="scroll-mt-24 min-w-0 max-w-full overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 p-4 sm:p-5 md:p-6">
      <div className="flex items-center gap-2 mb-1">
        <LibraryBig className="w-5 h-5 text-indigo-500" />
        <h2 className="text-lg font-bold text-slate-800 dark:text-white">
          Catálogo de Estações
        </h2>
      </div>
      <p className="text-xs text-slate-600 dark:text-slate-400 mb-4">
        Estações publicadas por edital. Materiais no Drive compartilhado e aulas do Focus
        por link direto, com login do próprio aluno.
      </p>

      {isGuest && (
        <div className="mb-4 flex min-w-0 max-w-full flex-wrap items-center gap-3 overflow-hidden rounded-2xl border border-indigo-500/40 bg-indigo-500/10 p-4">
          <Lock className="w-4 h-4 text-indigo-500 shrink-0" />
          <p className="min-w-0 flex-1 basis-48 break-words text-xs text-slate-700 dark:text-slate-200">
            Você está como visitante: pode ver o catálogo e conhecer a estação de
            estação prévia PC MG, mas estudar numa estação real do catálogo exige cadastro, para o seu
            progresso ficar salvo e privado.
          </p>
          <button
            onClick={async () => {
              try {
                await loginWithGoogle();
              } catch (e: any) {
                onToast(
                  e?.code === 'synapse/google-connect-embedded'
                    ? e.message
                    : 'Não foi possível conectar o Google agora. Você continua em Modo Local.',
                  'warning'
                );
              }
            }}
            className={`${btnPrimary} max-w-full whitespace-normal text-center`}
          >
            Conectar Google
          </button>
        </div>
      )}

      {published === null ? (
        <p className="text-xs text-slate-500">Carregando catálogo…</p>
      ) : catalogError ? (
        <p className="text-xs text-slate-500">
          Catálogo indisponível no momento (sem conexão ou publicação ainda não liberada).
          Nenhuma estação é exibida sem confirmação do servidor.
        </p>
      ) : published.length === 0 ? (
        <p className="text-xs text-slate-500">
          Nenhuma estação publicada ainda. Quando uma for aprovada, ela aparece aqui para
          todos os cadastrados estudarem.
        </p>
      ) : (
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {published.map((station) => (
            <article
              key={station.id}
              className="flex min-w-0 max-w-full flex-col gap-2 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950"
            >
              <div className="flex min-w-0 items-start justify-between gap-2">
                <StationTitle title={station.title} size="sm" />
                {/pr[ée]via/i.test(station.title) && <StationBadge>Prévia</StationBadge>}
              </div>
              <p className="min-w-0 max-w-full break-words text-xs leading-relaxed text-slate-500" title={station.banca || undefined}>
                {[shortBancaLabel(station.banca), station.vagas ? `${station.vagas} vagas` : '']
                  .filter(Boolean)
                  .join(' · ') || 'Edital publicado'}
              </p>
              <StationCounters
                materials={station.materials?.length || 0}
                questions={stationQuestionCount(station.questoes)}
              />
              <button
                onClick={() => onOpenStation(station)}
                className={`${btnPrimary} mt-auto w-full min-w-0 max-w-full whitespace-normal text-center leading-snug`}
              >
                {isGuest ? <Lock className="w-3.5 h-3.5" /> : <BookOpen className="w-3.5 h-3.5" />}
                {isGuest ? 'Cadastrar para estudar' : 'Estudar nesta estação'}
              </button>
            </article>
          ))}
        </div>
      )}

      {!isGuest && myLocalStations.length > 0 && (
        <div className="mt-6">
          <h3 className="text-sm font-bold text-slate-800 dark:text-white mb-2">
            Suas estações
          </h3>
          <ul className="space-y-2">
            {myLocalStations.map((course) => (
              <li
                key={course.id}
                className="flex min-w-0 max-w-full flex-wrap items-center gap-3 overflow-hidden rounded-2xl border border-slate-200 p-3 dark:border-slate-800"
              >
                <span className="min-w-0 flex-1 basis-40">
                  <StationTitle title={course.title} size="sm" />
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  {effectiveStatus(course) === 'published' ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Publicada
                    </>
                  ) : effectiveStatus(course) === 'pending' ? (
                    <>
                      <Clock3 className="w-3.5 h-3.5 text-amber-500" /> Aguardando aprovação
                    </>
                  ) : course.demoType === 'pcmg-teste' ? (
                    'Estação prévia'
                  ) : (
                    'Rascunho'
                  )}
                </span>
                {effectiveStatus(course) !== 'published' &&
                  effectiveStatus(course) !== 'pending' && (
                  <button
                    disabled={busyId === course.id}
                    onClick={async () => {
                      setBusyId(course.id);
                      try {
                        await onSubmitStation(course);
                        await reload();
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className={btnSecondary}
                  >
                    <Send className="w-3.5 h-3.5" />
                    {isSuperAdmin ? 'Publicar no catálogo' : 'Enviar para aprovação'}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-slate-500 mt-2">
            {isSuperAdmin
              ? 'Como super admin, sua estação é publicada direto.'
              : 'Sua estação só entra no catálogo depois da aprovação do Renan. Seu progresso não vai junto: só o conteúdo.'}
          </p>
        </div>
      )}

      {isSuperAdmin && pending.length > 0 && (
        <div className="mt-6">
          <h3 className="text-sm font-bold text-slate-800 dark:text-white mb-2">
            Aguardando sua aprovação ({pending.length})
          </h3>
          <ul className="space-y-2">
            {pending.map((station) => (
              <li
                key={station.id}
                className="flex min-w-0 max-w-full flex-wrap items-center gap-3 overflow-hidden rounded-2xl border border-amber-500/40 p-3"
              >
                <span className="min-w-0 flex-1 basis-40">
                  <StationTitle title={station.title} size="sm" />
                  <span className="block font-normal text-slate-500">
                    por {station.authorEmail} · {station.materials?.length || 0} materiais
                  </span>
                </span>
                <button
                  disabled={busyId === station.id}
                  onClick={() => handleApprove(station)}
                  className={`${btnPrimary} max-w-full whitespace-normal text-center`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Aprovar e publicar
                </button>
                <button
                  disabled={busyId === station.id}
                  onClick={() => handleReturn(station)}
                  className={`${btnSecondary} max-w-full whitespace-normal text-center`}
                >
                  <Undo2 className="w-3.5 h-3.5" /> Devolver
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
