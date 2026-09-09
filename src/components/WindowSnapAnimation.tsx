import React, { useState, useEffect } from 'react';
import {
  ExternalLink,
  ShieldAlert,
  Sparkles,
  Monitor,
  ArrowRight,
  Play,
  RotateCcw,
  CheckCircle2,
  Lock,
  Keyboard,
  Layers,
  FileText,
  Video,
} from 'lucide-react';

interface WindowSnapAnimationProps {
  url: string;
  title: string;
  category?: string;
  onOpenCoupled: () => void;
  onOpenExternal: () => void;
}

export const WindowSnapAnimation: React.FC<WindowSnapAnimationProps> = ({
  url,
  title,
  category,
  onOpenCoupled,
  onOpenExternal,
}) => {
  const [animStep, setAnimStep] = useState<1 | 2 | 3>(1);
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(true);

  // Auto-cycle through the 3 steps of the snap animation
  useEffect(() => {
    if (!isAutoPlaying) return;
    const timer = setInterval(() => {
      setAnimStep((prev) => (prev === 1 ? 2 : prev === 2 ? 3 : 1));
    }, 2800);
    return () => clearInterval(timer);
  }, [isAutoPlaying]);

  // Extract domain for display
  let domain = 'Site Externo';
  try {
    const parsed = new URL(url);
    domain = parsed.hostname.replace('www.', '');
  } catch {}

  const isGoogle = domain.includes('google');

  return (
    <div className="flex-1 w-full h-full bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 sm:p-6 md:p-8 overflow-y-auto select-none">
      <div className="max-w-2xl w-full bg-slate-900/90 border border-indigo-500/30 rounded-3xl p-5 sm:p-7 shadow-2xl shadow-indigo-950/60 backdrop-blur-xl space-y-6 animate-in fade-in zoom-in-95">
        
        {/* Header Alert Badge */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0 shadow-inner">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[11px] font-bold">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                <span>Bloqueio de Segurança Web (X-Frame-Options)</span>
              </div>
              <h3 className="text-base sm:text-lg font-bold text-white mt-1">
                {title || domain}
              </h3>
            </div>
          </div>

          <div className="text-right hidden sm:block">
            <span className="text-[11px] text-slate-400 font-mono block truncate max-w-[200px]">
              {domain}
            </span>
            <span className="text-[10px] text-indigo-400 font-semibold uppercase tracking-wider">
              Protegido pelo Provedor
            </span>
          </div>
        </div>

        {/* Why can't it run inside directly? */}
        <div className="text-xs text-slate-300 leading-relaxed bg-slate-950/60 border border-slate-800 rounded-2xl p-3.5 space-y-1.5">
          <p>
            <strong className="text-white">Por que as duas páginas não abrem embutidas sozinhas?</strong>
            <br />
            {isGoogle ? (
              <span>
                O <strong>Google ({domain})</strong> e grandes portais de cursos ativam por padrão a proteção contra <em>Clickjacking</em> (<code className="text-indigo-300 text-[11px] font-mono">X-Frame-Options: SAMEORIGIN</code>). O navegador bloqueia a exibição interna para que suas senhas e dados fiquem 100% protegidos.
              </span>
            ) : (
              <span>
                Este provedor não autoriza embutimento em iframe para proteger sua sessão e autenticação contra <em>Clickjacking</em> (<code className="text-indigo-300 text-[11px] font-mono">X-Frame-Options: SAMEORIGIN</code>).
              </span>
            )}
          </p>
          <p className="text-indigo-200/90 text-[11px]">
            ✨ <strong>Como ter a experiência profissional:</strong> Abaixo criamos a animação mostrando como o SYNAPSE se acopla à sua aula perfeitamente lado a lado em 2 segundos!
          </p>
        </div>

        {/* Animated Virtual Screen Simulation */}
        <div className="bg-slate-950 rounded-2xl border border-slate-800 p-4 relative overflow-hidden shadow-inner">
          <div className="flex items-center justify-between mb-3 text-[11px] text-slate-400">
            <div className="flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5 text-indigo-400" />
              <span className="font-semibold text-slate-200">Demonstração Visual: Encaixe Lado a Lado 50/50</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setAnimStep(1)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors cursor-pointer ${
                  animStep === 1 ? 'bg-indigo-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
                }`}
              >
                1. Abrir
              </button>
              <button
                onClick={() => setAnimStep(2)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors cursor-pointer ${
                  animStep === 2 ? 'bg-indigo-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
                }`}
              >
                2. Teclas Win
              </button>
              <button
                onClick={() => setAnimStep(3)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors cursor-pointer ${
                  animStep === 3 ? 'bg-indigo-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
                }`}
              >
                3. Lado a Lado
              </button>
              <button
                onClick={() => setIsAutoPlaying(!isAutoPlaying)}
                className="text-slate-400 hover:text-white p-1 rounded transition-colors cursor-pointer"
                title={isAutoPlaying ? 'Pausar animação' : 'Reproduzir animação'}
              >
                {isAutoPlaying ? <RotateCcw className="w-3 h-3 text-cyan-400" /> : <Play className="w-3 h-3 text-emerald-400" />}
              </button>
            </div>
          </div>

          {/* Screen Canvas Area */}
          <div className="w-full h-48 sm:h-52 bg-slate-900/90 rounded-xl border border-slate-800 relative overflow-hidden flex p-2 gap-2 transition-all duration-500">
            
            {/* Window Left: Content / Class / Google */}
            <div
              className={`h-full rounded-lg border border-slate-700/80 bg-slate-950 flex flex-col overflow-hidden transition-all duration-700 ease-out shadow-lg ${
                animStep === 1
                  ? 'w-[85%] absolute left-4 top-2 bottom-2 z-20 shadow-2xl'
                  : animStep === 2
                  ? 'w-1/2 relative z-10 ring-2 ring-indigo-500/50'
                  : 'w-1/2 relative z-10 border-indigo-500/40'
              }`}
            >
              {/* Window Header */}
              <div className="bg-slate-800/90 px-2.5 py-1.5 border-b border-slate-700/60 flex items-center justify-between text-[10px]">
                <div className="flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full bg-rose-500/80" />
                  <div className="w-2 h-2 rounded-full bg-amber-500/80" />
                  <div className="w-2 h-2 rounded-full bg-emerald-500/80" />
                  <span className="font-semibold text-slate-200 ml-1 truncate max-w-[110px]">{domain}</span>
                </div>
                <span className="text-[9px] text-slate-400">Aula / Navegador</span>
              </div>
              {/* Window Body Mock */}
              <div className="flex-1 p-2.5 flex flex-col justify-center items-center text-center bg-slate-950/70 space-y-1.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
                  <Video className="w-4 h-4" />
                </div>
                <span className="text-[11px] font-bold text-slate-200 truncate max-w-[130px]">{title || domain}</span>
                <span className="text-[9px] text-emerald-400">Vídeo / Conteúdo 100% Interativo</span>
              </div>
            </div>

            {/* Window Right: SYNAPSE + Caderno */}
            <div
              className={`h-full rounded-lg border border-slate-700/80 bg-slate-950 flex flex-col overflow-hidden transition-all duration-700 ease-out shadow-lg ${
                animStep === 1
                  ? 'w-full relative opacity-50 blur-[0.5px]'
                  : animStep === 2
                  ? 'w-1/2 relative z-10 ring-2 ring-indigo-500/50'
                  : 'w-1/2 relative z-10 border-indigo-500/40 shadow-indigo-950/40'
              }`}
            >
              {/* Window Header */}
              <div className="bg-indigo-950/90 px-2.5 py-1.5 border-b border-indigo-800/60 flex items-center justify-between text-[10px]">
                <div className="flex items-center gap-1.5 text-indigo-200 font-bold">
                  <FileText className="w-3 h-3 text-indigo-400" />
                  <span>SYNAPSE - Caderno de Notas</span>
                </div>
                <span className="text-[9px] text-emerald-400 font-semibold">Auto-Save</span>
              </div>
              {/* Caderno Mock Body */}
              <div className="flex-1 p-2 bg-slate-950 flex flex-col justify-between">
                <div className="space-y-1">
                  <div className="h-1.5 w-3/4 bg-slate-800 rounded" />
                  <div className="h-1.5 w-full bg-slate-800 rounded" />
                  <div className="h-1.5 w-5/6 bg-slate-800 rounded" />
                  <div className="h-1.5 w-2/3 bg-indigo-900/60 rounded" />
                </div>
                <div className="text-[9px] text-slate-400 pt-1 border-t border-slate-900 flex justify-between">
                  <span>Anotações do curso</span>
                  <span className="text-emerald-400">Salvo ✓</span>
                </div>
              </div>
            </div>

            {/* Keyboard Animation Overlay in Step 2 */}
            {animStep === 2 && (
              <div className="absolute inset-x-0 bottom-3 flex justify-center z-30 animate-in fade-in duration-300">
                <div className="bg-slate-950/95 border border-indigo-500/60 rounded-xl px-4 py-2 shadow-2xl flex items-center gap-2">
                  <Keyboard className="w-4 h-4 text-cyan-400 animate-pulse" />
                  <span className="text-xs text-slate-200">
                    Aperte <kbd className="px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-amber-300 font-mono font-bold text-[11px]">Win</kbd> + <kbd className="px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-amber-300 font-mono font-bold text-[11px]">Setas</kbd>
                  </span>
                </div>
              </div>
            )}

            {/* Success Overlay in Step 3 */}
            {animStep === 3 && (
              <div className="absolute top-3 inset-x-0 flex justify-center z-30 animate-in fade-in duration-300">
                <div className="bg-emerald-950/90 border border-emerald-500/50 rounded-full px-3 py-1 text-[11px] font-bold text-emerald-300 flex items-center gap-1.5 shadow-lg shadow-emerald-950/50">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Encaixe 50/50 Perfeito: Nada some ao clicar!</span>
                </div>
              </div>
            )}
          </div>

          {/* Step description legend */}
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
            <div className={`p-2 rounded-xl border transition-all ${animStep === 1 ? 'bg-indigo-950/40 border-indigo-500/50 text-white' : 'bg-slate-950/40 border-slate-800/80 text-slate-400'}`}>
              <span className="font-bold block text-indigo-300">1. Clique em "Janela Acoplada"</span>
              <span>Abre o conteúdo em janela nativa livre.</span>
            </div>
            <div className={`p-2 rounded-xl border transition-all ${animStep === 2 ? 'bg-indigo-950/40 border-indigo-500/50 text-white' : 'bg-slate-950/40 border-slate-800/80 text-slate-400'}`}>
              <span className="font-bold block text-indigo-300">2. Divida com Win + Setas</span>
              <span>Win+⬅ no SYNAPSE e Win+➡ na aula.</span>
            </div>
            <div className={`p-2 rounded-xl border transition-all ${animStep === 3 ? 'bg-indigo-950/40 border-indigo-500/50 text-white' : 'bg-slate-950/40 border-slate-800/80 text-slate-400'}`}>
              <span className="font-bold block text-emerald-300">3. Estudo 100% Fluido</span>
              <span>Assista e digite sem alternar telas.</span>
            </div>
          </div>
        </div>

        {/* Main Action Buttons */}
        <div className="space-y-2.5 pt-1">
          <button
            onClick={onOpenCoupled}
            className="w-full bg-gradient-to-r from-indigo-600 via-indigo-500 to-indigo-600 hover:from-indigo-500 hover:to-indigo-500 text-white font-bold py-3.5 px-6 rounded-2xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xl shadow-indigo-600/30 active:scale-[0.99] transition-all cursor-pointer"
          >
            <ExternalLink className="w-4 h-4 text-cyan-300" />
            <span>Abrir em Janela Acoplada Automatizada (Recomendado)</span>
          </button>

          <button
            onClick={onOpenExternal}
            className="w-full bg-slate-800/80 hover:bg-slate-800 text-slate-300 hover:text-white font-medium py-2.5 px-4 rounded-xl text-xs transition-colors cursor-pointer"
          >
            Abrir em Nova Aba Normal do Navegador
          </button>
        </div>

      </div>
    </div>
  );
};
