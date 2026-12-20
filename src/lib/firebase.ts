import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signOut as fbSignOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import config from '../../firebase-applet-config.json';

const firebaseConfig = {
  apiKey: config.apiKey,
  authDomain: config.authDomain,
  projectId: config.projectId,
  storageBucket: config.storageBucket,
  messagingSenderId: config.messagingSenderId,
  appId: config.appId,
};

export const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const auth = getAuth(app);
// O SYNAPSE usa um banco Firestore NOMEADO, não o (default). Se o ambiente
// (ex.: AI Studio) gerar o config sem firestoreDatabaseId, usa o ID conhecido
// para nunca cair silenciosamente no banco (default), que não existe.
const FIRESTORE_DATABASE_ID =
  (config as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-synapseestaodees-8a0aeae7-7e78-495b-8c0b-4ded7a7e6529';
export const db = getFirestore(app, FIRESTORE_DATABASE_ID);

export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Sem testConnection: visitante nao consulta Firestore so para entrar,
// e nao existe mais documento publico test/connection (Fase 0).

// ÚNICO lugar para designar super admins no visual/código.
// Para designar outro e-mail: adicione-o a esta lista E à função
// isSuperAdmin() em firestore.rules, depois publique a regra com
// aprovação do Renan — sem os dois lados, o designado vê a tela mas
// o banco nega, ou o banco libera sem a tela mostrar.
export const SUPER_ADMIN_EMAILS: readonly string[] = [
  'r.fabulous.30@gmail.com',
];
export const SUPER_ADMIN_EMAIL = SUPER_ADMIN_EMAILS[0];

export interface AuthorizedUserRecord {
  email: string;
  role: 'admin' | 'student' | 'guest';
  addedBy: string;
  addedAt: string;
  notes?: string;
  status: 'active' | 'revoked';
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: 'admin' | 'student' | 'guest';
  createdAt: string;
  lastLoginAt: string;
}

/**
 * Normaliza e-mails para garantir comparação sem case sensitive
 */
export function normalizeEmail(email?: string | null): string {
  if (!email) return '';
  return email.trim().toLowerCase();
}

/**
 * Verifica se um e-mail é o Super Administrador
 */
export function isSuperAdminEmail(email?: string | null): boolean {
  return SUPER_ADMIN_EMAILS.some((e) => normalizeEmail(e) === normalizeEmail(email));
}

/**
 * Verifica se um e-mail está na lista de autorizados
 */
export async function checkEmailAuthorization(email?: string | null): Promise<{
  authorized: boolean;
  role: 'admin' | 'student' | 'guest';
  isSuperAdmin: boolean;
}> {
  const norm = normalizeEmail(email);
  if (!norm) {
    return { authorized: false, role: 'guest', isSuperAdmin: false };
  }

  // Super Admin sempre tem acesso total
  if (isSuperAdminEmail(norm)) {
    return { authorized: true, role: 'admin', isSuperAdmin: true };
  }

  try {
    const docRef = doc(db, 'authorizedUsers', norm);
    const snap = await getDoc(docRef);

    if (snap.exists()) {
      const data = snap.data() as AuthorizedUserRecord;
      if (data.status === 'active') {
        return {
          authorized: true,
          role: data.role || 'student',
          isSuperAdmin: false,
        };
      }
    }
  } catch (err) {
    console.warn('Erro ao consultar autorização no Firestore:', err);
  }

  return { authorized: false, role: 'guest', isSuperAdmin: false };
}

/**
 * Salva ou atualiza um usuário na whitelist (apenas Super Admin ou Admin)
 */
export async function addAuthorizedEmail(
  targetEmail: string,
  role: 'admin' | 'student' | 'guest' = 'student',
  notes: string = '',
  addedByEmail: string = SUPER_ADMIN_EMAIL
): Promise<boolean> {
  const norm = normalizeEmail(targetEmail);
  if (!norm) return false;

  try {
    const docRef = doc(db, 'authorizedUsers', norm);
    await setDoc(docRef, {
      email: norm,
      role,
      addedBy: addedByEmail,
      addedAt: new Date().toISOString(),
      notes,
      status: 'active',
    });
    return true;
  } catch (err) {
    console.error('Erro ao adicionar e-mail autorizado:', err);
    throw err;
  }
}

/**
 * Remove/Revoga permissão de um usuário
 */
export async function revokeAuthorizedEmail(targetEmail: string): Promise<boolean> {
  const norm = normalizeEmail(targetEmail);
  if (!norm || isSuperAdminEmail(norm)) return false;

  try {
    const docRef = doc(db, 'authorizedUsers', norm);
    await setDoc(
      docRef,
      {
        status: 'revoked',
        revokedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.error('Erro ao revogar e-mail:', err);
    throw err;
  }
}

/**
 * Exclui definitivamente um registro da whitelist
 */
export async function deleteAuthorizedEmail(targetEmail: string): Promise<boolean> {
  const norm = normalizeEmail(targetEmail);
  if (!norm || isSuperAdminEmail(norm)) return false;

  try {
    const docRef = doc(db, 'authorizedUsers', norm);
    await deleteDoc(docRef);
    return true;
  } catch (err) {
    console.error('Erro ao excluir e-mail:', err);
    throw err;
  }
}

/**
 * Lista todos os e-mails cadastrados na whitelist
 */
export async function listAuthorizedUsers(): Promise<AuthorizedUserRecord[]> {
  try {
    const colRef = collection(db, 'authorizedUsers');
    const snap = await getDocs(colRef);
    const list: AuthorizedUserRecord[] = [];

    // Inclui o Super Admin implicitamente
    list.push({
      email: SUPER_ADMIN_EMAIL,
      role: 'admin',
      addedBy: 'Sistema SYNAPSE',
      addedAt: '2026-01-01T00:00:00.000Z',
      notes: 'Super Administrador / Proprietário',
      status: 'active',
    });

    snap.forEach((d) => {
      const data = d.data() as AuthorizedUserRecord;
      if (normalizeEmail(data.email) !== normalizeEmail(SUPER_ADMIN_EMAIL)) {
        list.push(data);
      }
    });

    return list;
  } catch (err) {
    console.warn('Erro ao listar usuários autorizados:', err);
    return [
      {
        email: SUPER_ADMIN_EMAIL,
        role: 'admin',
        addedBy: 'Sistema SYNAPSE',
        addedAt: '2026-01-01T00:00:00.000Z',
        notes: 'Super Administrador / Proprietário',
        status: 'active',
      },
    ];
  }
}

/**
 * Logout do SYNAPSE
 */
export async function logOutFromSynapse(): Promise<void> {
  await fbSignOut(auth);
}
