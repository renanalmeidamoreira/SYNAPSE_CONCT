import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipForward,
  SkipBack,
  Volume2,
  VolumeX,
  X,
  Minimize2,
  Maximize2,
  Radio,
  AlertCircle,
  Headphones,
  Link2,
} from 'lucide-react';
import { useTheme } from './ThemeProvider';

// Player de foco simplificado (decisão de Renan em 2026-12-12): só fica no
// visual o que roda sem erro — colar o link de uma playlist/vídeo do
// YouTube e tocar incorporado oficialmente, sem login. Conectar conta,
// biblioteca, curtidas, busca e metadados/lista padrão saíram do visual
// porque dependiam de conta/chave ou mostravam dados desencontrados.
// Nenhum dado salvo do usuário é apagado; apenas não é mais exibido aqui.

const YTContainer = React.memo(
  () => <div id="yt-widget-iframe" className="w-full h-full" />,
  () => true
);

export function parseYouTubeUrl(
  url: string
): { type: 'playlist' | 'video'; id: string; listId?: string } | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();

  const listMatch = trimmed.match(/[?&]list=([a-zA-Z0-9_-]+)/);
  const listId = listMatch ? listMatch[1] : undefined;

  const videoMatch = trimmed.match(
    /(?:v=|\/embed\/|\/watch\?v=|youtu\.be\/|\/v\/|\/e\/|watch\?.*v=|music\.youtube\.com\/watch\?v=)([^#&?]*)/
  );
  const videoId =
    videoMatch && videoMatch[1] && videoMatch[1].length === 11 ? videoMatch[1] : undefined;

  if (videoId) return { type: 'video', id: videoId, listId };
  if (listId) return { type: 'playlist', id: listId, listId };

  // ID direto de playlist (ex.: PL...)
  if (/^[A-Za-z0-9_-]{2,}$/.test(trimmed) && !trimmed.includes('http') && !trimmed.includes('/')) {
    return { type: 'playlist', id: trimmed, listId: trimmed };
  }

  return null;
}

declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: () => void;
  }
}

export const MusicWidget: React.FC = () => {
  const { theme } = useTheme();
  const isSwat = theme === 'swat';
  const isPink = theme === 'pink';

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const [linkInput, setLinkInput] = useState<string>('');
  const [hasMedia, setHasMedia] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(80);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [errorToast, setErrorToast] = useState<string | null>(null);

  const playerRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const pendingLoadRef = useRef<(() => void) | null>(null);
  const volumeRef = useRef<number>(volume);
  volumeRef.current = volume;

  const safeCall = (method: string, ...args: any[]) => {
    if (playerRef.current && typeof playerRef.current[method] === 'function') {
      try {
        playerRef.current[method](...args);
        return true;
      } catch (err) {
        console.warn(`[MusicWidget] safeCall warning on ${method}:`, err);
      }
    }
    return false;
  };

  // Player leve: a API do YouTube só carrega depois que o usuário abre o
  // player pela primeira vez. Fechar/minimizar não desmonta o iframe,
  // então o que já estava tocando continua tocando. Sem mídia padrão:
  // nada toca nem é exibido até o usuário colar um link.
  useEffect(() => {
    if (!isOpen) return;
    if (!window.YT) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      const firstScriptTag = document.getElementsByTagName('script')[0];
      if (firstScriptTag && firstScriptTag.parentNode) {
        firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);
      } else {
        document.head.appendChild(tag);
      }
    }

    const initPlayer = () => {
      if (!containerRef.current || playerRef.current) return;

      playerRef.current = new window.YT.Player('yt-widget-iframe', {
        height: '100%',
        width: '100%',
        host: 'https://www.youtube-nocookie.com',
        playerVars: {
          autoplay: 0,
          controls: 1,
          modestbranding: 1,
          rel: 0,
        },
        events: {
          onReady: (event: any) => {
            event.target.setVolume(volumeRef.current);
            if (pendingLoadRef.current) {
              pendingLoadRef.current();
              pendingLoadRef.current = null;
            }
          },
          onStateChange: (event: any) => {
            if (event.data === 1) {
              setIsPlaying(true);
              setErrorToast(null);
            } else if (event.data === 2 || event.data === 0) {
              setIsPlaying(false);
            }
          },
          onError: (errEvent: any) => {
            console.warn('[MusicWidget] YouTube embed error:', errEvent?.data);
            setIsPlaying(false);
            setErrorToast(
              'Este link não permite reprodução incorporada. Cole o link de outra playlist ou vídeo público.'
            );
          },
        },
      });
    };

    if (window.YT && window.YT.Player) {
      initPlayer();
    } else {
      window.onYouTubeIframeAPIReady = () => {
        initPlayer();
      };
    }
  }, [isOpen]);

  const handlePlayDirect = () => {
    const raw = linkInput.trim();
    if (!raw) return;

    const parsed = parseYouTubeUrl(raw);
    if (!parsed) {
      setErrorToast('Link não reconhecido. Cole o link de uma playlist ou vídeo do YouTube.');
      return;
    }

    // Músicas curtidas (LM/LL) não tocam incorporadas sem a sessão da
    // conta; em vez de fingir sucesso, erro honesto.
    if (parsed.id === 'LM' || parsed.id === 'LL') {
      setErrorToast(
        'A lista de músicas curtidas não toca incorporada. Cole o link de uma playlist sua para tocar sem login.'
      );
      return;
    }

    setErrorToast(null);
    setHasMedia(true);
    setIsMinimized(false);

    const load = () => {
      if (parsed.type === 'playlist') {
        safeCall('loadPlaylist', { list: parsed.id, listType: 'playlist', index: 0 });
      } else if (parsed.listId) {
        safeCall('loadVideoById', {
          videoId: parsed.id,
          list: parsed.listId,
          listType: 'playlist',
        });
      } else {
        safeCall('loadVideoById', parsed.id);
      }
      setIsPlaying(true);
    };

    if (playerRef.current && typeof playerRef.current.loadPlaylist === 'function') {
      load();
    } else {
      // API ainda carregando: toca assim que o player ficar pronto.
      pendingLoadRef.current = load;
    }
    setLinkInput('');
  };

  const handleTogglePlay = () => {
    if (!hasMedia) return;
    if (isPlaying) {
      safeCall('pauseVideo');
      setIsPlaying(false);
    } else {
      safeCall('playVideo');
      setIsPlaying(true);
    }
  };

  const handleVolumeChange = (newVol: number) => {
    setVolume(newVol);
    safeCall('setVolume', newVol);
    if (newVol === 0) {
      setIsMuted(true);
    } else if (isMuted) {
      setIsMuted(false);
    }
  };

  const handleToggleMute = () => {
    if (isMuted) {
      safeCall('unMute');
      setIsMuted(false);
    } else {
      safeCall('mute');
      setIsMuted(true);
    }
  };

  return (
    <div className="fixed bottom-4 left-4 sm:bottom-6 sm:left-6 z-[95] select-none font-sans print:hidden">
      {/* Cápsula fechada: player nunca abre sozinho */}
      {!isOpen && (
        <div
          className={`flex items-center backdrop-blur-xl p-1.5 rounded-full shadow-2xl transition-all hover:scale-105 border ${
            isSwat
              ? 'bg-[#070b12]/95 border-cyan-500/40 text-cyan-200 shadow-cyan-500/20'
              : isPink
              ? 'bg-[#120718]/95 border-rose-500/40 text-rose-200 shadow-rose-500/20'
              : 'bg-slate-900/85 hover:bg-slate-800/90 text-white border-slate-700/60'
          }`}
        >
          <button
            onClick={() => setIsOpen(true)}
            aria-label="Abrir Música e Foco"
            className={`flex items-center gap-2 px-3 py-1 rounded-full font-bold text-xs transition-all cursor-pointer ${
              isPlaying
                ? isSwat
                  ? 'bg-cyan-500 text-black shadow-lg shadow-cyan-500/30 font-extrabold'
                  : isPink
                  ? 'bg-rose-600 text-white shadow-lg shadow-rose-600/30 font-extrabold'
                  : 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-lg shadow-indigo-600/30 animate-pulse'
                : isSwat
                ? 'text-cyan-200 hover:text-cyan-100'
                : isPink
                ? 'text-rose-200 hover:text-rose-100'
                : 'text-slate-200 hover:text-white'
            }`}
            title="Música & Foco de Estudo"
          >
            <Radio className={`w-3.5 h-3.5 ${isPlaying ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{isPlaying ? 'Tocando Foco' : 'Música & Foco'}</span>
          </button>
        </div>
      )}

      {/* Janela do player */}
      <div
        className={`w-[min(400px,calc(100vw-2rem))] max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-3xl shadow-2xl backdrop-blur-2xl transition-all animate-in fade-in border ${
          isOpen ? 'block' : 'hidden'
        } ${
          isSwat
            ? 'bg-[#070b12]/95 text-slate-200 border-cyan-500/30'
            : isPink
            ? 'bg-[#120718]/95 text-rose-100 border-rose-500/30'
            : 'bg-slate-900/90 text-white border-slate-700/60'
        }`}
      >
        {/* Cabeçalho sem metadados de faixa */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
              <Headphones className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-extrabold text-white leading-tight flex items-center gap-1.5">
                <span>Player de Foco</span>
                <span className="text-[9px] font-bold text-cyan-400 bg-cyan-500/10 border border-cyan-500/30 px-1.5 py-0.2 rounded-full">
                  SYNAPSE
                </span>
              </h3>
              <p className="text-[10px] text-slate-400 font-medium">
                Cole o link da playlist para tocar sem login
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setIsMinimized(!isMinimized)}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              title={isMinimized ? 'Expandir' : 'Minimizar'}
            >
              {isMinimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={() => setIsOpen(false)}
              className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              title="Fechar janela (música continuará tocando)"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Minimizado: só estado e tocar/pausar */}
        <div className={`p-3 flex items-center justify-between gap-2 bg-slate-950/40 ${isMinimized ? 'block' : 'hidden'}`}>
          <div className="flex items-center gap-2 truncate">
            <span
              className={`w-2.5 h-2.5 rounded-full ${isPlaying ? 'bg-emerald-400 animate-ping' : 'bg-slate-500'}`}
            />
            <span className="text-xs text-slate-200 font-medium">
              {hasMedia ? (isPlaying ? 'Tocando' : 'Pausado') : 'Nenhum link carregado'}
            </span>
          </div>
          {hasMedia && (
            <button
              onClick={handleTogglePlay}
              className="p-2 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-white transition-all shadow-md cursor-pointer shrink-0"
              title={isPlaying ? 'Pausar' : 'Tocar'}
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        {/* Expandido: link, incorporado e controles */}
        <div className={`p-4 space-y-3 select-text cursor-default ${isMinimized ? 'hidden' : 'block'}`}>
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Link2 className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="url"
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handlePlayDirect();
                }}
                placeholder="Link da playlist ou vídeo do YouTube"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-indigo-500"
              />
            </div>
            <button
              onClick={handlePlayDirect}
              disabled={!linkInput.trim()}
              className="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-600/20 flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Tocar Direto</span>
            </button>
          </div>

          {errorToast && (
            <div className="bg-rose-500/20 border border-rose-500/40 text-rose-300 text-xs p-2.5 rounded-xl flex items-start gap-2 animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
              <span className="flex-1">{errorToast}</span>
            </div>
          )}

          {/* Incorporado oficial (youtube-nocookie), com controles próprios */}
          <div
            ref={containerRef}
            className="w-full h-36 bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 relative shadow-inner"
          >
            <YTContainer />
            {!hasMedia && (
              <div className="absolute inset-0 flex items-center justify-center px-6 text-center pointer-events-none">
                <p className="text-[11px] text-slate-500">
                  Cole o link da sua playlist acima e toque em Tocar Direto.
                </p>
              </div>
            )}
          </div>

          {/* Controles simples */}
          <div className="bg-slate-950/70 border border-slate-800 p-3 rounded-2xl space-y-3">
            <div className="flex items-center justify-center gap-4">
              <button
                onClick={() => safeCall('previousVideo')}
                disabled={!hasMedia}
                className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl transition-colors cursor-pointer"
                title="Faixa anterior"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                onClick={handleTogglePlay}
                disabled={!hasMedia}
                className="p-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed rounded-2xl text-white transition-all shadow-md cursor-pointer"
                title={isPlaying ? 'Pausar' : 'Tocar'}
              >
                {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
              </button>
              <button
                onClick={() => safeCall('nextVideo')}
                disabled={!hasMedia}
                className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl transition-colors cursor-pointer"
                title="Próxima faixa"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleToggleMute}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0"
                title={isMuted ? 'Ativar som' : 'Silenciar'}
              >
                {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={isMuted ? 0 : volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                className="flex-1 accent-indigo-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                aria-label="Volume"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
