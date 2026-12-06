import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  User,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
  onIdTokenChanged,
  setPersistence,
  browserLocalPersistence,
} from 'firebase/auth';
import {
  auth,
  db,
  googleProvider,
  checkEmailAuthorization,
  isSuperAdminEmail,
  SUPER_ADMIN_EMAIL,
} from '../lib/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';

const AUTH_STORAGE_KEY = 'synapse_auth_session_v2';
const GOOGLE_TOKEN_KEY = 'synapse_google_access_token';
const GOOGLE_ID_TOKEN_KEY = 'synapse_google_id_token';
const SESSION_EXPIRED_KEY = 'synapse_session_expired_msg';

export interface AuthContextType {
  user: User | null;
  loading: boolean;
  isAuthorized: boolean;
  isSuperAdmin: boolean;
  role: 'admin' | 'student' | 'guest';
  userEmail: string;
  googleAccessToken: string | null;
  sessionExpiredMessage: string | null;
  isRefreshingToken: boolean;
  login: () => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginAsGuest: () => void;
  authorizeYouTube: () => Promise<string | null>;
  logout: () => Promise<void>;
  recheckAccess: () => Promise<void>;
  refreshAuthToken: (force?: boolean) => Promise<string | null>;
  notifySessionExpired: (customMessage?: string) => Promise<void>;
  clearSessionExpiredMessage: () => void;
}

const GUEST_STORAGE_KEY = 'synapse_guest_session_active';
const GUEST_EMAIL = 'visitante@synapse.edu.br';

// Entrada direta sem login: o estado padrão do SYNAPSE é o visitante local.
// A conta Google é uma conexão opcional, pedida depois, dentro do app, só
// para player/YouTube, ferramentas Google, administração e sincronização.
const createGuestUser = (): User =>
  ({
    uid: 'guest_synapse_user',
    email: GUEST_EMAIL,
    displayName: 'Estudante Convidado',
    photoURL: '',
    emailVerified: true,
    isAnonymous: true,
    isGuest: true,
  }) as unknown as User;

const isGuestUser = (u: User | null | undefined): boolean =>
  !u || u.uid === 'guest_synapse_user' || Boolean((u as any).isGuest);

const AuthContext = createContext<AuthContextType>({
  user: createGuestUser(),
  loading: false,
  isAuthorized: true,
  isSuperAdmin: false,
  role: 'guest',
  userEmail: GUEST_EMAIL,
  googleAccessToken: null,
  sessionExpiredMessage: null,
  isRefreshingToken: false,
  login: async () => {},
  loginWithGoogle: async () => {},
  loginAsGuest: () => {},
  authorizeYouTube: async () => null,
  logout: async () => {},
  recheckAccess: async () => {},
  refreshAuthToken: async () => null,
  notifySessionExpired: async () => {},
  clearSessionExpiredMessage: () => {},
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => createGuestUser());
  const [loading, setLoading] = useState(false);
  const [isAuthorized, setIsAuthorized] = useState(true);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [role, setRole] = useState<'admin' | 'student' | 'guest'>('guest');
  const [isRefreshingToken, setIsRefreshingToken] = useState(false);
  const [sessionExpiredMessage, setSessionExpiredMessage] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(SESSION_EXPIRED_KEY) || null;
    } catch {
      return null;
    }
  });
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(() => {
    try {
      return localStorage.getItem(GOOGLE_TOKEN_KEY);
    } catch {
      return null;
    }
  });

  // Evita processar o resultado do redirect duas vezes (ex.: StrictMode em dev).
  const redirectHandledRef = useRef(false);

  const clearSessionExpiredMessage = () => {
    try {
      sessionStorage.removeItem(SESSION_EXPIRED_KEY);
    } catch (e) {}
    setSessionExpiredMessage(null);
  };

  // Volta (ou permanece) no modo local/visitante, sem tela de login.
  const applyGuestLocal = () => {
    setUser(createGuestUser());
    setIsAuthorized(true);
    setIsSuperAdmin(false);
    setRole('guest');
    setLoading(false);
  };

  const notifySessionExpired = async (
    customMessage = 'Sua sessão expirou (Token expirado - 401 Não Autorizado). Por motivos de segurança, faça login novamente para revalidar seu acesso.'
  ) => {
    console.warn('[AuthContext] Sessão expirada. Redirecionando para login:', customMessage);
    try {
      sessionStorage.setItem(SESSION_EXPIRED_KEY, customMessage);
    } catch (e) {}
    setSessionExpiredMessage(customMessage);

    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      localStorage.removeItem(GOOGLE_TOKEN_KEY);
      localStorage.removeItem(GOOGLE_ID_TOKEN_KEY);
      localStorage.removeItem(GUEST_STORAGE_KEY);
      await signOut(auth);
    } catch (e) {
      console.warn('Erro ao deslogar após expiração:', e);
    } finally {
      // Sessão Google expirada não bloqueia o SYNAPSE: volta ao modo local.
      setGoogleAccessToken(null);
      applyGuestLocal();
    }
  };

  const refreshAuthToken = async (force = true): Promise<string | null> => {
    const currentUser = auth.currentUser;
    if (!currentUser) return null;

    setIsRefreshingToken(true);
    try {
      const newToken = await currentUser.getIdToken(force);
      localStorage.setItem(GOOGLE_ID_TOKEN_KEY, newToken);
      console.info('[AuthContext] Token de autenticação renovado silenciosamente.');
      return newToken;
    } catch (err: any) {
      console.warn('[AuthContext] Falha na renovação silenciosa do token:', err);
      const errCode = err?.code || '';
      if (
        errCode === 'auth/user-token-expired' ||
        errCode === 'auth/user-disabled' ||
        errCode === 'auth/id-token-expired' ||
        errCode === 'auth/invalid-user-token' ||
        errCode === 'auth/null-user'
      ) {
        await notifySessionExpired(
          'O token de autenticação expirou (401 Unauthorized) e não pôde ser renovado silenciosamente. Faça login novamente para continuar.'
        );
      }
      return null;
    } finally {
      setIsRefreshingToken(false);
    }
  };

  // Configurar persistência local
  useEffect(() => {
    setPersistence(auth, browserLocalPersistence).catch((err) => {
      console.warn('Persistência local Firebase configurada:', err);
    });
  }, []);

  // Listener para capturar eventos 401 Unauthorized e disparar silent refresh ou redirect
  useEffect(() => {
    const handleAuth401 = async (e: Event) => {
      const customEvent = e as CustomEvent<{ url?: string; reason?: string }>;
      const urlStr = customEvent.detail?.url || '';
      console.warn(`[AuthContext] Evento 401 Unauthorized recebido (${urlStr})`);

      const currentUser = auth.currentUser;
      if (currentUser) {
        try {
          console.info('[AuthContext] Tentando renovação silenciosa do token via refresh após 401...');
          const refreshedToken = await currentUser.getIdToken(true);
          if (refreshedToken) {
            localStorage.setItem(GOOGLE_ID_TOKEN_KEY, refreshedToken);
            console.info('[AuthContext] Token renovado com sucesso.');
            return;
          }
        } catch (refreshErr) {
          console.warn('[AuthContext] Falha no silent refresh após 401:', refreshErr);
        }
      }

      await notifySessionExpired(
        customEvent.detail?.reason ||
          'Sua sessão expirou (Token expirado - 401 Não Autorizado). Faça login novamente para prosseguir.'
      );
    };

    const handleRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      if (
        reason?.status === 401 ||
        reason?.code === 'auth/user-token-expired' ||
        reason?.code === 'auth/id-token-expired' ||
        String(reason?.message || '').includes('401')
      ) {
        console.warn('[AuthContext] Rejeição com 401/Token Expired detectada:', reason);
        window.dispatchEvent(
          new CustomEvent('synapse:auth-401', {
            detail: { reason: 'Sua sessão expirou (401 Não Autorizado).' },
          })
        );
      }
    };

    window.addEventListener('synapse:auth-401', handleAuth401);
    window.addEventListener('unhandledrejection', handleRejection);

    return () => {
      window.removeEventListener('synapse:auth-401', handleAuth401);
      window.removeEventListener('unhandledrejection', handleRejection);
    };
  }, []);

  // Escutar eventos de token ID alterado/renovado pelo Firebase
  useEffect(() => {
    const unsubscribe = onIdTokenChanged(auth, async (currentUser) => {
      if (currentUser) {
        try {
          const idToken = await currentUser.getIdToken();
          localStorage.setItem(GOOGLE_ID_TOKEN_KEY, idToken);
        } catch (e) {}
      }
    });
    return () => unsubscribe();
  }, []);

  // Verificação periódica proativa de expiração do token (a cada 5 minutos e ao voltar foco na aba)
  useEffect(() => {
    const checkAndProactivelyRefreshToken = async () => {
      const currentUser = auth.currentUser;
      if (!currentUser) return;

      try {
        const tokenResult = await currentUser.getIdTokenResult(false);
        const expirationTime = new Date(tokenResult.expirationTime).getTime();
        const timeRemaining = expirationTime - Date.now();

        // Se faltar menos de 5 minutos para expirar, renova proativamente
        if (timeRemaining > 0 && timeRemaining < 5 * 60 * 1000) {
          console.info(
            `[AuthContext] Token a ${Math.round(timeRemaining / 1000)}s do vencimento. Renovando proativamente...`
          );
          await currentUser.getIdToken(true);
        } else if (timeRemaining <= 0) {
          console.warn('[AuthContext] Token expirado detectado na verificação periódica.');
          await notifySessionExpired(
            'Seu token de autenticação expirou por inatividade. Faça login novamente para prosseguir com segurança.'
          );
        }
      } catch (err: any) {
        console.warn('[AuthContext] Falha na verificação proativa do token:', err);
        if (err?.code === 'auth/user-token-expired' || err?.code === 'auth/user-disabled') {
          await notifySessionExpired();
        }
      }
    };

    const intervalId = setInterval(checkAndProactivelyRefreshToken, 5 * 60 * 1000);
    const handleFocus = () => {
      checkAndProactivelyRefreshToken();
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, []);

  // Timeout curto para consultas ao Firestore: a UI nunca espera a nuvem.
  const withTimeout = async <T,>(promise: Promise<T>, ms = 4000): Promise<T> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Firestore timeout')), ms);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  // Sincroniza o perfil na nuvem sem bloquear a entrada (fire-and-forget).
  const syncUserProfile = async (
    currentUser: User,
    userRole: 'admin' | 'student' | 'guest'
  ) => {
    try {
      const userRef = doc(db, 'users', currentUser.uid);
      const snap = await withTimeout(getDoc(userRef));
      if (!snap.exists()) {
        await withTimeout(
          setDoc(userRef, {
            uid: currentUser.uid,
            email: currentUser.email || '',
            displayName: currentUser.displayName || 'Estudante SYNAPSE',
            photoURL: currentUser.photoURL || '',
            role: userRole,
            createdAt: new Date().toISOString(),
            lastLoginAt: new Date().toISOString(),
          })
        );
      } else {
        await withTimeout(
          setDoc(userRef, { lastLoginAt: new Date().toISOString() }, { merge: true })
        );
      }
    } catch (e) {
      console.warn('Sync do perfil no Firestore:', e);
    }
  };

  // Nunca bloqueia a UI: visitante entra direto; usuário Google real é
  // reconhecido em segundo plano. isAuthorized significa "pode usar o app"
  // (modo local liberado); administração/nuvem dependem de role/isSuperAdmin.
  const verifyUserAccess = async (currentUser: User | null) => {
    if (!currentUser || isGuestUser(currentUser)) {
      applyGuestLocal();
      return;
    }

    const email = currentUser.email || '';
    const superAdmin = isSuperAdminEmail(email);
    setUser(currentUser);
    setIsSuperAdmin(superAdmin);
    setIsAuthorized(true);
    setRole(superAdmin ? 'admin' : 'guest');
    setLoading(false);

    try {
      const authResult = await withTimeout(checkEmailAuthorization(email));
      // Se a sessão mudou (logout/troca de conta) durante a consulta, ignora.
      if (auth.currentUser?.uid !== currentUser.uid) return;
      const cloudAuthorized = superAdmin || Boolean(authResult.authorized);
      const userRole = superAdmin
        ? 'admin'
        : cloudAuthorized
          ? authResult.role || 'student'
          : 'guest';
      setRole(userRole);
      setIsAuthorized(true);
      if (cloudAuthorized) {
        void syncUserProfile(currentUser, userRole);
      }
    } catch (err) {
      console.warn('Erro ao verificar lista de autorizados:', err);
      if (auth.currentUser?.uid !== currentUser.uid) return;
      // Sem whitelist/nuvem, continua no modo local, sem UnauthorizedScreen.
      setIsAuthorized(true);
      setRole(superAdmin ? 'admin' : 'guest');
      if (superAdmin) {
        void syncUserProfile(currentUser, 'admin');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      await verifyUserAccess(u);
    });

    return () => unsubscribe();
  }, []);

  // B2 — Detecta se o app está embutido em um iframe (ex.: preview do AI Studio).
  // Popups do Google são bloqueados ou se comportam mal nesse contexto; o
  // redirect é o fluxo suportado pelo Firebase dentro de iframes.
  const isEmbeddedInIframe = () => {
    try {
      return window.self !== window.top;
    } catch {
      // Acesso a window.top bloqueado por cross-origin = estamos em iframe.
      return true;
    }
  };

  const buildGoogleProvider = (scopes: string[]) => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    scopes.forEach((scope) => provider.addScope(scope));
    return provider;
  };

  // Persiste o accessToken do Google exatamente como o login atual já faz:
  // synapse_google_access_token + synapse_youtube_token +
  // synapse_google_music_token + synapse_google_music_email.
  const persistGoogleAccessToken = (token: string | null, email?: string | null) => {
    if (!token) return;
    setGoogleAccessToken(token);
    try {
      localStorage.setItem(GOOGLE_TOKEN_KEY, token);
      localStorage.setItem('synapse_youtube_token', token);
      localStorage.setItem('synapse_google_music_token', token);
      if (email) {
        localStorage.setItem('synapse_google_music_email', email);
      }
    } catch (e) {}
  };

  // B2 — Captura o resultado do login por redirect ao carregar o app.
  // Sem isso, o accessToken obtido após o redirect seria perdido.
  useEffect(() => {
    if (redirectHandledRef.current) return;
    redirectHandledRef.current = true;
    getRedirectResult(auth)
      .then(async (result) => {
        if (!result?.user) return;
        const credential = GoogleAuthProvider.credentialFromResult(result);
        persistGoogleAccessToken(credential?.accessToken || null, result.user.email);
        await verifyUserAccess(result.user);
      })
      .catch((err) => {
        console.warn('[AuthContext] Falha ao processar resultado do redirect:', err);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loginWithGoogleHandler = async () => {
    try {
      clearSessionExpiredMessage();
      // Remove any prior guest session flag
      try {
        localStorage.removeItem(GUEST_STORAGE_KEY);
      } catch (e) {}

      // B2 — O login principal pede SÓ profile + email. O escopo
      // youtube.readonly foi removido daqui: ele forçava uma tela extra de
      // consentimento (e um novo 2FA) a cada login. O YouTube continua sendo
      // autorizado sob demanda em authorizeYouTubeHandler.
      const provider = buildGoogleProvider([
        'https://www.googleapis.com/auth/userinfo.profile',
        'https://www.googleapis.com/auth/userinfo.email',
      ]);

      // B2 — Dentro de iframe (preview do AI Studio), o popup do Google é
      // bloqueado ou se comporta mal: usa redirect. O resultado é capturado
      // pelo getRedirectResult na inicialização; a página recarrega e o
      // onAuthStateChanged completa o login ao voltar.
      if (isEmbeddedInIframe()) {
        await signInWithRedirect(auth, provider);
        return;
      }

      // Fora de iframe, tenta o popup (preserva o contexto do gesto do usuário).
      try {
        const result = await signInWithPopup(auth, provider);
        const credential = GoogleAuthProvider.credentialFromResult(result);
        persistGoogleAccessToken(credential?.accessToken || null, result.user?.email);
        await verifyUserAccess(result.user);
      } catch (popupErr: any) {
        const code = popupErr?.code || '';
        const msg = String(popupErr?.message || '');
        const popupFailed =
          code === 'auth/popup-blocked' ||
          code === 'auth/popup-closed-by-user' ||
          code === 'auth/cancelled-popup-request' ||
          msg.includes('popup-blocked') ||
          msg.includes('popup-closed-by-user') ||
          msg.includes('cancelled-popup-request');
        if (!popupFailed) throw popupErr;
        // B2 — Fallback: popup falhou/bloqueado/fechado, tenta por redirect.
        console.warn('[AuthContext] Popup de login falhou, tentando por redirect:', code || msg);
        await signInWithRedirect(auth, provider);
      }
    } catch (err: any) {
      console.error('Erro no login Google:', err);
      throw err;
    }
  };

  // B2 — O escopo youtube.readonly fica SÓ aqui, sob demanda, quando o usuário
  // abrir Música/YouTube. O login principal não o pede mais.
  const authorizeYouTubeHandler = async (): Promise<string | null> => {
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'consent' });
      provider.addScope('https://www.googleapis.com/auth/youtube.readonly');

      const result = await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const token = credential?.accessToken || null;

      if (token) {
        setGoogleAccessToken(token);
        try {
          localStorage.setItem(GOOGLE_TOKEN_KEY, token);
          localStorage.setItem('synapse_youtube_token', token);
          localStorage.setItem('synapse_google_music_token', token);
          if (result.user?.email) {
            localStorage.setItem('synapse_google_music_email', result.user.email);
          }
        } catch (e) {}
      }

      await verifyUserAccess(result.user);
      return token;
    } catch (err: any) {
      const code = err?.code || '';
      const msg = String(err?.message || '');
      if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
        const error = new Error('POPUP_BLOCKED: O navegador bloqueou a janela de autorização do Google/YouTube.');
        (error as any).code = 'auth/popup-blocked';
        throw error;
      }
      if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
        const error = new Error('A janela de autorização foi fechada antes de concluir.');
        (error as any).code = 'auth/popup-closed-by-user';
        throw error;
      }
      console.warn('[YouTube Auth Warning]:', err?.message || err);
      throw err;
    }
  };

  // Visitante local: é o modo padrão de entrada, sem consultar o Firestore
  // e sem acesso a dados de outros usuários. O Google é conectado depois,
  // dentro do app, só para as ferramentas que precisam dele.
  const loginAsGuestHandler = async () => {
    clearSessionExpiredMessage();
    setGoogleAccessToken(null);
    applyGuestLocal();
    if (auth.currentUser) {
      try {
        await signOut(auth);
      } catch (e) {
        console.warn('Erro ao sair da conta Google para o modo local:', e);
      } finally {
        applyGuestLocal();
      }
    }
  };

  const logoutHandler = async () => {
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      localStorage.removeItem(GOOGLE_TOKEN_KEY);
      localStorage.removeItem(GOOGLE_ID_TOKEN_KEY);
      localStorage.removeItem(GUEST_STORAGE_KEY);
      await signOut(auth);
    } catch (e) {
      console.warn('Erro ao deslogar:', e);
    } finally {
      // Desconectar o Google volta ao modo local, não à tela de login.
      setGoogleAccessToken(null);
      applyGuestLocal();
    }
  };

  const recheckAccessHandler = async () => {
    // Rechecagem em segundo plano, sem travar a tela.
    await verifyUserAccess(auth.currentUser);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthorized,
        isSuperAdmin,
        role,
        userEmail: user?.email || '',
        googleAccessToken,
        sessionExpiredMessage,
        isRefreshingToken,
        login: loginWithGoogleHandler,
        loginWithGoogle: loginWithGoogleHandler,
        loginAsGuest: loginAsGuestHandler,
        authorizeYouTube: authorizeYouTubeHandler,
        logout: logoutHandler,
        recheckAccess: recheckAccessHandler,
        refreshAuthToken,
        notifySessionExpired,
        clearSessionExpiredMessage,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

/**
 * Utilitário seguro para chamadas de API autenticadas que emite o evento
 * synapse:auth-401 automaticamente em caso de resposta 401 Unauthorized.
 */
export async function authFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const response = await fetch(input, init);
  if (response.status === 401) {
    const urlStr = typeof input === 'string' ? input : (input as Request).url || '';
    window.dispatchEvent(
      new CustomEvent('synapse:auth-401', {
        detail: { url: urlStr, status: 401 },
      })
    );
  }
  return response;
}

