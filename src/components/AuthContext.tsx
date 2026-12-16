import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  User,
  GoogleAuthProvider,
  signInWithPopup,
  reauthenticateWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
} from 'firebase/auth';
import {
  auth,
  db,
  checkEmailAuthorization,
  isSuperAdminEmail,
} from '../lib/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  GOOGLE_PROFILE_SCOPES,
  TOKEN_CHANGED_EVENT,
  YOUTUBE_SCOPES,
  clearAllTokens,
  clearToken,
  fetchGrantedScopes,
  getTokenRecord,
  purgeLegacyTokenKeys,
  storeToken,
} from '../utils/tokenStore';
import { GUEST_OWNER_ID, ensureLocalNamespace } from '../utils/localData';

const SESSION_EXPIRED_KEY = 'synapse_session_expired_msg';
const OAUTH_IN_PROGRESS_KEY = 'synapse_oauth_in_progress_at';
export const AUTH_RECHECK_EVENT = 'synapse:auth-recheck';

/**
 * Popup OAuth em andamento (login, YouTube ou hook de música): a troca de
 * namespace/reload espera o token ser guardado, senão o reload o descartaria.
 */
export function markOAuthInProgress(): void {
  try {
    sessionStorage.setItem(OAUTH_IN_PROGRESS_KEY, String(Date.now()));
  } catch (e) {}
}

export function clearOAuthInProgress(): void {
  try {
    sessionStorage.removeItem(OAUTH_IN_PROGRESS_KEY);
  } catch (e) {}
}

function oauthInProgress(): boolean {
  try {
    const startedAt = Number(sessionStorage.getItem(OAUTH_IN_PROGRESS_KEY) || 0);
    return startedAt > 0 && Date.now() - startedAt < 10 * 60 * 1000;
  } catch {
    return false;
  }
}

export interface AuthContextType {
  user: User | null;
  loading: boolean;
  isAuthorized: boolean;
  isSuperAdmin: boolean;
  role: 'admin' | 'student' | 'guest';
  userEmail: string;
  /** Token base do Google (profile+email) válido, ou null. Nunca é o do YouTube. */
  googleAccessToken: string | null;
  googleTokenExpiresAt: number | null;
  /** Token com escopo youtube.readonly válido, ou null. */
  youtubeAccessToken: string | null;
  youtubeTokenExpiresAt: number | null;
  sessionExpiredMessage: string | null;
  isRefreshingToken: boolean;
  login: () => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginAsGuest: () => void;
  authorizeYouTube: () => Promise<string | null>;
  /** Desconecta só o YouTube/Music: apaga e revoga esse token. */
  disconnectYouTube: () => Promise<void>;
  /** Desconecta o Google por completo: tokens, revogação e dados locais separados. */
  logout: () => Promise<void>;
  recheckAccess: () => Promise<void>;
  refreshAuthToken: (force?: boolean) => Promise<string | null>;
  notifySessionExpired: (customMessage?: string) => Promise<void>;
  clearSessionExpiredMessage: () => void;
}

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
  googleTokenExpiresAt: null,
  youtubeAccessToken: null,
  youtubeTokenExpiresAt: null,
  sessionExpiredMessage: null,
  isRefreshingToken: false,
  login: async () => {},
  loginWithGoogle: async () => {},
  loginAsGuest: () => {},
  authorizeYouTube: async () => null,
  disconnectYouTube: async () => {},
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
  // Tokens começam null: só são expostos depois de conferir identidade,
  // escopo e validade no tokenStore (nada de ler localStorage cru).
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(null);
  const [googleTokenExpiresAt, setGoogleTokenExpiresAt] = useState<number | null>(null);
  const [youtubeAccessToken, setYoutubeAccessToken] = useState<string | null>(null);
  const [youtubeTokenExpiresAt, setYoutubeTokenExpiresAt] = useState<number | null>(null);

  // Evita processar o resultado do redirect duas vezes (ex.: StrictMode em dev).
  const redirectHandledRef = useRef(false);
  // A reconciliação de identidade espera o getRedirectResult: sem isso, o
  // reload da troca de namespace poderia descartar o token do redirect.
  const redirectGateRef = useRef<{ promise: Promise<void>; resolve: () => void } | null>(null);
  if (!redirectGateRef.current) {
    let resolveGate: () => void = () => {};
    const promise = new Promise<void>((resolve) => {
      resolveGate = resolve;
    });
    redirectGateRef.current = { promise, resolve: resolveGate };
  }
  const currentUidRef = useRef<string | null>(null);
  const reloadingRef = useRef(false);

  const clearSessionExpiredMessage = useCallback(() => {
    try {
      sessionStorage.removeItem(SESSION_EXPIRED_KEY);
    } catch (e) {}
    setSessionExpiredMessage(null);
  }, []);

  // Volta (ou permanece) no modo local/visitante, sem tela de login.
  const applyGuestLocal = useCallback(() => {
    currentUidRef.current = null;
    setUser(createGuestUser());
    setIsAuthorized(true);
    setIsSuperAdmin(false);
    setRole('guest');
    setLoading(false);
  }, []);

  /** Relê os tokens válidos do usuário atual e reflete no estado. */
  const refreshTokenState = useCallback((uid: string | null) => {
    if (!uid) {
      setGoogleAccessToken(null);
      setGoogleTokenExpiresAt(null);
      setYoutubeAccessToken(null);
      setYoutubeTokenExpiresAt(null);
      return;
    }
    const google = getTokenRecord('google', { uid, requiredScopes: GOOGLE_PROFILE_SCOPES });
    setGoogleAccessToken(google?.accessToken || null);
    setGoogleTokenExpiresAt(google?.expiresAt || null);
    const youtube = getTokenRecord('youtube', { uid, requiredScopes: YOUTUBE_SCOPES });
    setYoutubeAccessToken(youtube?.accessToken || null);
    setYoutubeTokenExpiresAt(youtube?.expiresAt || null);
  }, []);

  /**
   * Separa os dados locais do novo dono. Como o App lê o localStorage na
   * montagem, uma troca efetiva exige reload controlado para reler o
   * namespace certo; o marcador de dono impede loop após o reload.
   * Retorna true se um reload foi iniciado (quem chama deve parar).
   */
  const reconcileLocalNamespace = useCallback((ownerId: string): boolean => {
    const result = ensureLocalNamespace(ownerId);
    if (!result.ok) {
      console.warn('[AuthContext] Falha ao separar dados locais:', result.error);
      setSessionExpiredMessage(
        'Não foi possível separar os dados locais deste navegador (armazenamento cheio?). ' +
          'Libere espaço e tente novamente para não misturar contas.'
      );
      return false;
    }
    if (result.changed && !reloadingRef.current) {
      reloadingRef.current = true;
      window.location.reload();
      return true;
    }
    return false;
  }, []);

  const notifySessionExpired = useCallback(
    async (
      customMessage = 'Sua sessão expirou (Token expirado - 401 Não Autorizado). Por motivos de segurança, faça login novamente para revalidar seu acesso.'
    ) => {
      console.warn('[AuthContext] Sessão expirada. Voltando ao modo local:', customMessage);
      try {
        sessionStorage.setItem(SESSION_EXPIRED_KEY, customMessage);
      } catch (e) {}
      setSessionExpiredMessage(customMessage);

      // Sessão expirada = desconexão completa: apaga/revoga tokens, arquiva
      // os dados do usuário e restaura o namespace do visitante.
      clearAllTokens({ revoke: true });
      refreshTokenState(null);
      try {
        await signOut(auth);
      } catch (e) {
        console.warn('Erro ao deslogar após expiração:', e);
      } finally {
        applyGuestLocal();
        reconcileLocalNamespace(GUEST_OWNER_ID);
      }
    },
    [applyGuestLocal, reconcileLocalNamespace, refreshTokenState]
  );

  const refreshAuthToken = useCallback(
    async (force = true): Promise<string | null> => {
      const currentUser = auth.currentUser;
      if (!currentUser) return null;

      setIsRefreshingToken(true);
      try {
        // ID token do Firebase não é persistido: vive só nesta chamada.
        // (Antes ficava em localStorage sem validade registrada.)
        purgeLegacyTokenKeys();
        return await currentUser.getIdToken(force);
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
    },
    [notifySessionExpired]
  );

  // Configurar persistência local da sessão Firebase (não dos access tokens,
  // que ficam em sessionStorage com validade — ver tokenStore).
  useEffect(() => {
    purgeLegacyTokenKeys();
    setPersistence(auth, browserLocalPersistence).catch((err) => {
      console.warn('Persistência local Firebase configurada:', err);
    });
  }, []);

  // Mantém o estado de tokens em sincronia com outras frentes (MusicWidget,
  // hook de música) e com a expiração pelo relógio.
  useEffect(() => {
    const onTokensChanged = () => refreshTokenState(currentUidRef.current);
    const onFocus = () => refreshTokenState(currentUidRef.current);
    window.addEventListener(TOKEN_CHANGED_EVENT, onTokensChanged);
    window.addEventListener('focus', onFocus);
    const intervalId = setInterval(onFocus, 30 * 1000);
    return () => {
      window.removeEventListener(TOKEN_CHANGED_EVENT, onTokensChanged);
      window.removeEventListener('focus', onFocus);
      clearInterval(intervalId);
    };
  }, [refreshTokenState]);

  // Outra aba trocou o dono dos dados locais: recarrega para não continuar
  // exibindo/gravando no namespace da conta anterior.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== 'synapse_local_owner_v1') return;
      const expectedOwner = currentUidRef.current || GUEST_OWNER_ID;
      if (e.newValue && e.newValue !== expectedOwner && !reloadingRef.current) {
        reloadingRef.current = true;
        window.location.reload();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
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
  }, [notifySessionExpired]);

  // Verificação periódica proativa de expiração do ID token Firebase
  // (a cada 5 minutos e ao voltar foco na aba). Não persiste o ID token.
  useEffect(() => {
    const checkAndProactivelyRefreshToken = async () => {
      const currentUser = auth.currentUser;
      if (!currentUser) return;

      try {
        const tokenResult = await currentUser.getIdTokenResult(false);
        const expirationTime = new Date(tokenResult.expirationTime).getTime();
        const timeRemaining = expirationTime - Date.now();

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
  }, [notifySessionExpired]);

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
  const verifyUserAccess = useCallback(
    async (currentUser: User | null) => {
      // Espera o token do redirect ser guardado antes de trocar de namespace.
      await redirectGateRef.current?.promise;
      // Popup OAuth em andamento: quem chamou guarda o token e pede recheck.
      if (oauthInProgress()) return;

      if (!currentUser || isGuestUser(currentUser)) {
        // Sem conta Google, nenhum token de ferramenta pode continuar ativo.
        clearAllTokens({ revoke: true });
        refreshTokenState(null);
        applyGuestLocal();
        reconcileLocalNamespace(GUEST_OWNER_ID);
        return;
      }

      currentUidRef.current = currentUser.uid;
      // Troca de identidade: arquiva o dono anterior, restaura este usuário
      // e recarrega para o App reler os dados certos.
      if (reconcileLocalNamespace(currentUser.uid)) return;
      refreshTokenState(currentUser.uid);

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
    },
    [applyGuestLocal, reconcileLocalNamespace, refreshTokenState]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      await verifyUserAccess(u);
    });
    const onRecheck = () => {
      void verifyUserAccess(auth.currentUser);
    };
    window.addEventListener(AUTH_RECHECK_EVENT, onRecheck);

    return () => {
      unsubscribe();
      window.removeEventListener(AUTH_RECHECK_EVENT, onRecheck);
    };
  }, [verifyUserAccess]);

  // Detecta se o app está embutido em um iframe (ex.: preview do AI Studio).
  // Nesse contexto NUNCA usar signInWithRedirect: ele navega o próprio
  // iframe para o handler do Google, que responde 403 sem seletor de conta
  // e o SYNAPSE some do preview (visto em 13/12/2026). O popup abre janela
  // separada e não tira o app da tela; se o popup falhar, erro honesto.
  const isEmbeddedInIframe = () => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  };

  const buildGoogleProvider = (scopes: readonly string[]) => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    scopes.forEach((scope) => provider.addScope(scope));
    return provider;
  };

  /**
   * Guarda o token base (profile+email) somente na ferramenta 'google'.
   * Não copia para YouTube/Music: esses escopos não foram concedidos aqui.
   * Se a conta trocou, tokens da conta anterior são apagados/revogados.
   */
  const persistGoogleAccessToken = (token: string | null, user: User | null) => {
    if (!token || !user) return;
    const previousGoogle = getTokenRecord('google');
    const previousYoutube = getTokenRecord('youtube');
    const accountChanged =
      (previousGoogle && previousGoogle.uid !== user.uid) ||
      (previousYoutube && previousYoutube.uid !== user.uid);
    if (accountChanged) clearAllTokens({ revoke: true });
    storeToken('google', {
      accessToken: token,
      scopes: GOOGLE_PROFILE_SCOPES,
      uid: user.uid,
      email: user.email,
    });
    refreshTokenState(user.uid);
  };

  // Captura o resultado do login por redirect ao carregar o app.
  useEffect(() => {
    if (redirectHandledRef.current) return;
    redirectHandledRef.current = true;
    getRedirectResult(auth)
      .then(async (result) => {
        if (result?.user) {
          const credential = GoogleAuthProvider.credentialFromResult(result);
          // O redirect pode ter sido do login base ou de uma ferramenta;
          // sem saber o escopo concedido, só registramos como base quando
          // ele veio do login principal (marcador abaixo). Na dúvida, o
          // status fica desconectado em vez de fingir escopo.
          let pendingTool: string | null = null;
          try {
            pendingTool = sessionStorage.getItem('synapse_pending_oauth_tool');
            sessionStorage.removeItem('synapse_pending_oauth_tool');
          } catch (e) {}
          if (credential?.accessToken && pendingTool === 'google') {
            persistGoogleAccessToken(credential.accessToken, result.user);
          } else if (credential?.accessToken && pendingTool === 'youtube') {
            const granted = await fetchGrantedScopes(credential.accessToken);
            // Só registra como conectado se o Google confirmar o escopo
            // (ou se o tokeninfo não respondeu: aí o servidor confere).
            if (!granted.scopes || granted.scopes.includes(YOUTUBE_SCOPES[0])) {
              storeToken('youtube', {
                accessToken: credential.accessToken,
                scopes: granted.scopes || YOUTUBE_SCOPES,
                uid: result.user.uid,
                email: result.user.email,
                expiresInSeconds: granted.expiresInSeconds,
              });
              refreshTokenState(result.user.uid);
            }
          }
        }
      })
      .catch((err) => {
        console.warn('[AuthContext] Falha ao processar resultado do redirect:', err);
      })
      .finally(() => {
        redirectGateRef.current?.resolve();
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loginWithGoogleHandler = async () => {
    try {
      clearSessionExpiredMessage();

      // Login principal pede SÓ profile + email. youtube.readonly fica sob
      // demanda em authorizeYouTubeHandler.
      const provider = buildGoogleProvider(GOOGLE_PROFILE_SCOPES);

      try {
        markOAuthInProgress();
        const result = await signInWithPopup(auth, provider);
        const credential = GoogleAuthProvider.credentialFromResult(result);
        persistGoogleAccessToken(credential?.accessToken || null, result.user);
        clearOAuthInProgress();
        await verifyUserAccess(result.user);
      } catch (popupErr: any) {
        clearOAuthInProgress();
        const code = popupErr?.code || '';
        const msg = String(popupErr?.message || '');
        const popupFailed =
          code === 'auth/popup-blocked' ||
          code === 'auth/popup-closed-by-user' ||
          code === 'auth/cancelled-popup-request' ||
          msg.includes('popup-blocked') ||
          msg.includes('popup-closed-by-user') ||
          msg.includes('cancelled-popup-request');
        if (isEmbeddedInIframe()) {
          // Dentro do preview incorporado não há redirect seguro: ele
          // navega o iframe para o 403 do Google. Erro honesto, app fica
          // na tela em Modo Local, sem fingir conexão.
          const error = new Error(
            'Conectar o Google não abriu dentro do preview incorporado. Você continua estudando em Modo Local; para conectar e publicar/estudar no catálogo, abra o SYNAPSE fora do preview (app publicado) e toque em Conectar Google lá.'
          );
          (error as any).code = 'synapse/google-connect-embedded';
          throw error;
        }
        if (!popupFailed) throw popupErr;
        console.warn('[AuthContext] Popup de login falhou, tentando por redirect:', code || msg);
        try {
          sessionStorage.setItem('synapse_pending_oauth_tool', 'google');
        } catch (e) {}
        await signInWithRedirect(auth, provider);
      }
    } catch (err: any) {
      console.error('Erro no login Google:', err);
      throw err;
    }
  };

  // youtube.readonly só aqui, sob demanda, quando o usuário abrir
  // Música/YouTube. O token vai só para a ferramenta 'youtube'.
  const authorizeYouTubeHandler = async (): Promise<string | null> => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'consent', include_granted_scopes: 'true' });
    YOUTUBE_SCOPES.forEach((scope) => provider.addScope(scope));

    // Dentro de iframe (preview do AI Studio) NÃO tentar OAuth do
    // YouTube: o redirect nesse contexto caiu na página Google 400
    // (malformed request) em 09/12, mesmo já logado no AI Studio.
    // Conectar é opcional (playlists/curtidas); tocar por link de
    // playlist/vídeo incorporado não exige login. Erro honesto, sem
    // repetir a solicitação que o Google mandou não retentar.
    if (isEmbeddedInIframe()) {
      const error = new Error(
        'Conectar o YouTube não funciona dentro do preview incorporado. Cole o link da sua playlist para tocar sem login, ou abra o SYNAPSE fora do preview para conectar e carregar playlists e curtidas.'
      );
      (error as any).code = 'synapse/youtube-connect-embedded';
      throw error;
    }

    try {
      markOAuthInProgress();
      // Já logado no Firebase: reautenticar pedindo o escopo novo é o fluxo
      // de autorização incremental. signInWithPopup com sessão ativa podia
      // devolver token só com profile/email, sem youtube.readonly, e o
      // player tratava como conectado até a biblioteca responder 403.
      const currentUser = auth.currentUser;
      const result = currentUser
        ? await reauthenticateWithPopup(currentUser, provider)
        : await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const token = credential?.accessToken || null;

      if (token) {
        const granted = await fetchGrantedScopes(token);
        if (granted.scopes && !granted.scopes.includes(YOUTUBE_SCOPES[0])) {
          clearToken('youtube');
          refreshTokenState(result.user.uid);
          clearOAuthInProgress();
          const error = new Error(
            'A autorização voltou sem a permissão de leitura do YouTube. Toque em Conectar YouTube de novo e marque a permissão de ver suas playlists, curtidas e recentes antes de continuar.'
          );
          (error as any).code = 'synapse/youtube-scope-not-granted';
          throw error;
        }
        const previousGoogle = getTokenRecord('google');
        if (previousGoogle && previousGoogle.uid !== result.user.uid) {
          clearAllTokens({ revoke: true });
        }
        storeToken('youtube', {
          accessToken: token,
          scopes: granted.scopes || YOUTUBE_SCOPES,
          uid: result.user.uid,
          email: result.user.email,
          expiresInSeconds: granted.expiresInSeconds,
        });
        refreshTokenState(result.user.uid);
      }

      // Se isso também trocou a identidade (visitante -> conta), o namespace
      // local troca e a página recarrega; o token sobrevive em sessionStorage.
      clearOAuthInProgress();
      await verifyUserAccess(result.user);
      return token;
    } catch (err: any) {
      clearOAuthInProgress();
      const code = err?.code || '';
      const msg = String(err?.message || '');
      if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
        // Popup bloqueado fora de iframe: tenta o redirect em vez de
        // deixar a conexão morta.
        try {
          sessionStorage.setItem('synapse_pending_oauth_tool', 'youtube');
        } catch (e) {}
        await signInWithRedirect(auth, provider);
        return null;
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

  const disconnectYouTubeHandler = async () => {
    // Sem revogar no Google: o token é do mesmo cliente OAuth do login
    // base; revogar derrubaria a concessão inteira (profile/email junto)
    // e a reconexão voltava sem reconhecer o escopo. Só apaga local.
    clearToken('youtube');
    refreshTokenState(currentUidRef.current);
  };

  // Visitante local: modo padrão de entrada, sem consultar o Firestore.
  // Sair da conta para o visitante é uma desconexão completa (logout).
  const loginAsGuestHandler = async () => {
    clearSessionExpiredMessage();
    await logoutHandler();
  };

  const logoutHandler = async () => {
    // 1) Apaga e revoga TODOS os tokens/identidades Google/YouTube/Music.
    clearAllTokens({ revoke: true });
    refreshTokenState(null);
    try {
      sessionStorage.removeItem('synapse_pending_oauth_tool');
    } catch (e) {}

    // 2) Encerra a sessão Firebase antes de recarregar, para a conta não
    //    voltar sozinha no próximo carregamento.
    try {
      await signOut(auth);
    } catch (e) {
      console.warn('Erro ao deslogar:', e);
    } finally {
      // 3) Arquiva os dados locais do usuário e restaura o visitante
      //    (ou estado vazio honesto), recarregando para reler o namespace.
      applyGuestLocal();
      reconcileLocalNamespace(GUEST_OWNER_ID);
    }
  };

  const recheckAccessHandler = async () => {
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
        googleTokenExpiresAt,
        youtubeAccessToken,
        youtubeTokenExpiresAt,
        sessionExpiredMessage,
        isRefreshingToken,
        login: loginWithGoogleHandler,
        loginWithGoogle: loginWithGoogleHandler,
        loginAsGuest: loginAsGuestHandler,
        authorizeYouTube: authorizeYouTubeHandler,
        disconnectYouTube: disconnectYouTubeHandler,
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
