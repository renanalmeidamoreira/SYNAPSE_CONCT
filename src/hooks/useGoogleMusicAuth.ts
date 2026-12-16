import { useState, useEffect, useCallback, useRef } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  reauthenticateWithPopup,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import {
  TOKEN_CHANGED_EVENT,
  YOUTUBE_SCOPES,
  clearAllTokens,
  clearToken,
  fetchGrantedScopes,
  getTokenRecord,
  storeToken,
} from '../utils/tokenStore';
import { ensureLocalNamespace } from '../utils/localData';
import {
  AUTH_RECHECK_EVENT,
  clearOAuthInProgress,
  markOAuthInProgress,
} from '../components/AuthContext';

export interface GoogleMusicAuthState {
  isAuthenticated: boolean;
  accessToken: string | null;
  isLoading: boolean;
  error: string | null;
  userEmail: string | null;
}

const DISCONNECTED: GoogleMusicAuthState = {
  isAuthenticated: false,
  accessToken: null,
  isLoading: false,
  error: null,
  userEmail: null,
};

/**
 * Música/YouTube usa o mesmo tokenStore do restante do app: um único token
 * da ferramenta 'youtube' (escopo youtube.readonly), com validade registrada
 * e vinculado ao uid. Token base profile+email nunca autentica aqui, e token
 * expirado ou de outra conta é ignorado/apagado.
 */
export function useGoogleMusicAuth() {
  const [authState, setAuthState] = useState<GoogleMusicAuthState>(DISCONNECTED);
  const uidRef = useRef<string | null>(null);

  const refreshFromStore = useCallback(() => {
    const uid = uidRef.current;
    if (!uid) {
      setAuthState((prev) => (prev.isLoading ? prev : DISCONNECTED));
      return;
    }
    const record = getTokenRecord('youtube', { uid, requiredScopes: YOUTUBE_SCOPES });
    if (!record) {
      setAuthState((prev) => (prev.isLoading ? prev : DISCONNECTED));
      return;
    }
    setAuthState({
      isAuthenticated: true,
      accessToken: record.accessToken,
      isLoading: false,
      error: null,
      userEmail: record.email,
    });
  }, []);

  // Só expõe o token quando a sessão Firebase confirma ser o mesmo usuário.
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      uidRef.current = currentUser?.uid || null;
      refreshFromStore();
    });
    const onTokensChanged = () => refreshFromStore();
    window.addEventListener(TOKEN_CHANGED_EVENT, onTokensChanged);
    window.addEventListener('focus', onTokensChanged);
    const intervalId = setInterval(onTokensChanged, 30 * 1000);
    return () => {
      unsubscribe();
      window.removeEventListener(TOKEN_CHANGED_EVENT, onTokensChanged);
      window.removeEventListener('focus', onTokensChanged);
      clearInterval(intervalId);
    };
  }, [refreshFromStore]);

  const loginGoogleMusic = async (): Promise<string | null> => {
    setAuthState((prev) => ({ ...prev, isLoading: true, error: null }));
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'consent', include_granted_scopes: 'true' });
      YOUTUBE_SCOPES.forEach((scope) => provider.addScope(scope));

      // Dentro de iframe (preview do AI Studio) NÃO tentar OAuth:
      // o redirect caiu no Google 400 em 09/12. Tocar por link não
      // exige login; conectar fica para fora do preview.
      let embedded = false;
      try {
        embedded = window.self !== window.top;
      } catch {
        embedded = true;
      }
      if (embedded) {
        const message =
          'Conectar o YouTube não funciona dentro do preview incorporado. Cole o link da sua playlist para tocar sem login, ou abra o SYNAPSE fora do preview para conectar.';
        setAuthState((prev) => ({ ...prev, isLoading: false, error: message }));
        return null;
      }

      // Segura a troca de namespace do AuthContext até o token ser guardado.
      markOAuthInProgress();
      const currentUser = auth.currentUser;
      const result = currentUser
        ? await reauthenticateWithPopup(currentUser, provider)
        : await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const token = credential?.accessToken || null;
      const email = result.user?.email || null;

      if (!token) {
        clearOAuthInProgress();
        window.dispatchEvent(new CustomEvent(AUTH_RECHECK_EVENT));
        setAuthState((prev) => ({ ...prev, isLoading: false }));
        return null;
      }

      // Troca de conta: tokens da conta anterior não sobrevivem.
      const previousGoogle = getTokenRecord('google');
      if (previousGoogle && previousGoogle.uid !== result.user.uid) {
        clearAllTokens({ revoke: true });
      }
      const granted = await fetchGrantedScopes(token);
      if (granted.scopes && !granted.scopes.includes(YOUTUBE_SCOPES[0])) {
        clearToken('youtube');
        clearOAuthInProgress();
        window.dispatchEvent(new CustomEvent(AUTH_RECHECK_EVENT));
        setAuthState({ ...DISCONNECTED, error: 'A autorização voltou sem a permissão de leitura do YouTube. Conecte de novo marcando essa permissão.' });
        return null;
      }
      storeToken('youtube', {
        accessToken: token,
        scopes: granted.scopes || YOUTUBE_SCOPES,
        uid: result.user.uid,
        email,
        expiresInSeconds: granted.expiresInSeconds,
      });
      uidRef.current = result.user.uid;
      setAuthState({
        isAuthenticated: true,
        accessToken: token,
        isLoading: false,
        error: null,
        userEmail: email,
      });

      // Se o popup também trocou a identidade (visitante -> conta), separa
      // os dados locais e recarrega para o App reler o namespace certo.
      // O token sobrevive em sessionStorage.
      clearOAuthInProgress();
      const namespace = ensureLocalNamespace(result.user.uid);
      if (namespace.ok && namespace.changed) {
        window.location.reload();
      } else {
        window.dispatchEvent(new CustomEvent(AUTH_RECHECK_EVENT));
      }
      return token;
    } catch (err: unknown) {
      clearOAuthInProgress();
      window.dispatchEvent(new CustomEvent(AUTH_RECHECK_EVENT));
      const errorObj = err as { code?: string; message?: string };
      const code = errorObj?.code || '';
      const rawMsg = String(errorObj?.message || '');

      const isClosedByUser =
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        rawMsg.includes('popup-closed-by-user') ||
        rawMsg.includes('fechada');

      const isBlocked =
        code === 'auth/popup-blocked' ||
        rawMsg.includes('popup-blocked') ||
        rawMsg.includes('POPUP_BLOCKED');

      if (isClosedByUser) {
        setAuthState((prev) => ({ ...prev, isLoading: false, error: null }));
        return null;
      }

      let message = 'Falha ao autenticar no Google Music / YouTube.';
      if (isBlocked) {
        message = 'A janela pop-up foi bloqueada pelo navegador. Permita pop-ups para autenticar.';
      } else if (rawMsg) {
        message = rawMsg;
      }

      setAuthState((prev) => ({ ...prev, isLoading: false, error: message }));
      return null;
    }
  };

  const logoutGoogleMusic = useCallback(() => {
    // Só apaga local: revogar derrubaria a concessão OAuth compartilhada
    // com o login base do mesmo cliente.
    clearToken('youtube');
    setAuthState(DISCONNECTED);
  }, []);

  return {
    ...authState,
    loginGoogleMusic,
    logoutGoogleMusic,
    refreshGoogleMusic: refreshFromStore,
  };
}
