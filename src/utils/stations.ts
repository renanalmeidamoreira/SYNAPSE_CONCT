/**
 * Estações publicadas — Fase 1.
 *
 * Decisões do Renan (2026-12-07):
 * 1. Visitante vê o catálogo, mas só estuda cadastrado (progresso privado).
 * 2. Aluno também cria estação, com aprovação do Renan (super admin)
 *    antes de publicar.
 * 3. Materiais no Drive compartilhado do Renan; Focus sempre por link
 *    direto, com login do próprio aluno (sem proxy).
 *
 * Separação de dados:
 * - `stations/{id}`: CONTEÚDO da estação (título, disciplinas, materiais
 *   sem `completed`, autor, status). Publicado = leitura pública do
 *   catálogo; escrita só do autor (rascunho/pendente) ou do super admin.
 * - `users/{uid}/progress/{stationId}`: progresso PRIVADO do aluno
 *   (materiais concluídos). Só o dono lê/escreve — nem o super admin.
 *
 * As regras correspondentes estão em firestore.rules (publicação manual
 * no gate; enquanto não publicadas, as consultas aqui falham com erro
 * honesto e o catálogo aparece vazio/indisponível, sem dado inventado).
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { CourseData, MaterialItem, MaterialProvider } from '../types';
import { isHttpUrl, isValidFocusEntryId } from './media';

/** Documento público de conteúdo da estação (sem progresso de ninguém). */
export interface StationDoc {
  id: string;
  title: string;
  banca?: string;
  vagas?: string;
  remuneracao?: string;
  requisitos?: string;
  carreira?: string[];
  etapas?: CourseData['etapas'];
  questoes?: CourseData['questoes'];
  taf?: CourseData['taf'];
  disciplines?: CourseData['disciplines'];
  materials: MaterialItem[];
  status: 'draft' | 'pending' | 'published';
  authorId: string;
  authorEmail: string;
  createdAt: number;
  updatedAt: number;
  publishedAt?: number;
  approvedBy?: string;
}

export interface StationProgress {
  userId: string;
  stationId: string;
  completedMaterialIds: string[];
  enrolledAt: number;
  updatedAt: number;
}

/** Provedor do material a partir do tipo/URL cadastrados (sem inventar). */
export function detectProvider(material: MaterialItem): MaterialProvider {
  if (material.provider) return material.provider;
  if (material.type === 'focus') return 'focus';
  if (material.type === 'text') return 'text';
  if (material.url && isHttpUrl(material.url)) {
    const host = new URL(material.url).hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'drive.google.com' || host === 'docs.google.com') return 'drive';
    if (host === 'youtube.com' || host === 'youtu.be' || host === 'youtube-nocookie.com') {
      return 'youtube';
    }
  }
  return 'link';
}

/**
 * Valida os links dos materiais antes de enviar para aprovação.
 * Drive precisa ser link do Drive/Docs (arquivo compartilhado do Renan);
 * Focus precisa de link direto http(s) ou Entry ID válido. Nada de proxy.
 * Retorna a lista de problemas (vazia = ok).
 */
export function validateStationMaterials(materials: MaterialItem[]): string[] {
  const problems: string[] = [];
  for (const m of materials) {
    const provider = detectProvider(m);
    const url = (m.url || '').trim();
    if (url && /\/api\/(proxy|reader|popout)/i.test(url)) {
      problems.push(`"${m.title}": link via proxy não é permitido; use o link direto da fonte.`);
      continue;
    }
    if (provider === 'drive') {
      const host = isHttpUrl(url) ? new URL(url).hostname.toLowerCase() : '';
      // Aviso identificado sem link direto (ex.: os 6 títulos de lei
      // seca da prévia PC MG, pendentes de conferência) é texto
      // honesto, não link inventado: publica como aviso. Link do
      // Drive, quando existe, precisa ser do Drive/Docs compartilhado.
      const isPendingNotice = !url && m.type === 'text';
      if (!isPendingNotice && host !== 'drive.google.com' && host !== 'docs.google.com') {
        problems.push(`"${m.title}": material do Drive precisa de link drive.google.com/docs.google.com compartilhado.`);
      }
    }
    if (provider === 'focus') {
      const ok = isHttpUrl(url) || isValidFocusEntryId(m.entryId) || isValidFocusEntryId(url);
      if (!ok) {
        problems.push(`"${m.title}": material do Focus precisa do link direto da aula (login do próprio aluno) ou Entry ID válido.`);
      }
    }
  }
  return problems;
}

/** Conteúdo da estação sem o progresso de ninguém (completed removido). */
export function stationContentFromCourse(
  course: CourseData,
  author: { uid: string; email: string },
  status: StationDoc['status']
): StationDoc {
  const now = Date.now();
  const materials = (course.materials || []).map((m) => {
    const { completed: _completed, ...rest } = m;
    return { ...rest, provider: detectProvider(m) };
  });
  const content: StationDoc = {
    id: course.id,
    title: course.title,
    materials,
    status,
    authorId: author.uid,
    authorEmail: author.email,
    createdAt: course.createdAt || now,
    updatedAt: now,
  };
  // Campos opcionais só entram se existirem (Firestore não aceita undefined).
  if (course.banca) content.banca = course.banca;
  if (course.vagas) content.vagas = course.vagas;
  if (course.remuneracao) content.remuneracao = course.remuneracao;
  if (course.requisitos) content.requisitos = course.requisitos;
  if (course.carreira?.length) content.carreira = course.carreira;
  if (course.etapas?.length) content.etapas = course.etapas;
  if (course.questoes?.length) content.questoes = course.questoes;
  if (course.taf?.hasTaf && course.taf.tests.length) content.taf = course.taf;
  if (course.disciplines?.length) content.disciplines = course.disciplines;
  if (status === 'published') {
    content.publishedAt = now;
    content.approvedBy = author.email;
  }
  return content;
}

/** Catálogo público: só estações publicadas. Visitante pode ler. */
export async function fetchPublishedStations(): Promise<StationDoc[]> {
  const snap = await getDocs(
    query(collection(db, 'stations'), where('status', '==', 'published'))
  );
  return snap.docs.map((d) => ({ ...(d.data() as StationDoc), id: d.id }));
}

/** Estações pendentes de aprovação (só o super admin consegue listar). */
export async function fetchPendingStations(): Promise<StationDoc[]> {
  const snap = await getDocs(
    query(collection(db, 'stations'), where('status', '==', 'pending'))
  );
  return snap.docs.map((d) => ({ ...(d.data() as StationDoc), id: d.id }));
}

/**
 * Envia a estação do autor para aprovação (status pending).
 * Super admin publica direto, pois é ele quem aprova.
 */
export async function submitStationForApproval(
  course: CourseData,
  author: { uid: string; email: string },
  opts: { publishDirectly: boolean }
): Promise<StationDoc> {
  const problems = validateStationMaterials(course.materials || []);
  if (problems.length) {
    throw new Error(problems.join(' '));
  }
  const content = stationContentFromCourse(
    course,
    author,
    opts.publishDirectly ? 'published' : 'pending'
  );
  if (JSON.stringify(content).length > 900_000) {
    throw new Error(
      'Estação grande demais para publicar (limite do documento). Mova arquivos pesados para links do Drive compartilhado.'
    );
  }
  await setDoc(doc(db, 'stations', content.id), content);
  return content;
}

/** Aprovação do super admin: pendente -> publicada. */
export async function approveStation(stationId: string, adminEmail: string): Promise<void> {
  await updateDoc(doc(db, 'stations', stationId), {
    status: 'published',
    publishedAt: Date.now(),
    approvedBy: adminEmail,
    updatedAt: Date.now(),
  });
}

/** Não aprovada: volta a rascunho do autor (nada é apagado). */
export async function returnStationToDraft(stationId: string): Promise<void> {
  await updateDoc(doc(db, 'stations', stationId), {
    status: 'draft',
    updatedAt: Date.now(),
  });
}

/** Progresso privado do aluno numa estação (null = ainda não matriculado). */
export async function loadStationProgress(
  uid: string,
  stationId: string
): Promise<StationProgress | null> {
  const snap = await getDoc(doc(db, 'users', uid, 'progress', stationId));
  return snap.exists() ? (snap.data() as StationProgress) : null;
}

/** Salva o progresso privado (matrícula implícita na primeira vez). */
export async function saveStationProgress(
  uid: string,
  stationId: string,
  completedMaterialIds: string[],
  enrolledAt?: number
): Promise<void> {
  const progress: StationProgress = {
    userId: uid,
    stationId,
    completedMaterialIds,
    enrolledAt: enrolledAt || Date.now(),
    updatedAt: Date.now(),
  };
  await setDoc(doc(db, 'users', uid, 'progress', stationId), progress);
}

/**
 * Cópia local de estudo a partir da estação publicada + progresso privado.
 * O conteúdo continua sendo do autor (source: 'catalog'); o aluno só
 * altera `completed`, que volta para users/{uid}/progress.
 */
export function courseFromStation(
  station: StationDoc,
  completedMaterialIds: string[]
): CourseData {
  const done = new Set(completedMaterialIds);
  const materials = (station.materials || []).map((m) => ({
    ...m,
    completed: done.has(m.id),
  }));
  const completedCount = materials.filter((m) => m.completed).length;
  return {
    id: station.id,
    title: station.title,
    banca: station.banca,
    vagas: station.vagas,
    remuneracao: station.remuneracao,
    requisitos: station.requisitos,
    carreira: station.carreira,
    etapas: station.etapas,
    questoes: station.questoes,
    taf: station.taf,
    disciplines: station.disciplines,
    materials,
    progress: materials.length
      ? Math.round((completedCount / materials.length) * 100)
      : 0,
    status: 'published',
    authorId: station.authorId,
    authorEmail: station.authorEmail,
    createdAt: station.createdAt,
    publishedAt: station.publishedAt,
    approvedBy: station.approvedBy,
    source: 'catalog',
    updatedAt: station.updatedAt,
  };
}
