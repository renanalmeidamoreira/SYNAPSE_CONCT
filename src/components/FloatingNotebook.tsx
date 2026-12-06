import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Pin,
  Save,
  Check,
  RotateCcw,
  Sparkles,
  Clock,
  AlertCircle,
  Lightbulb,
  Crosshair,
  Maximize2,
  X,
  FileText,
} from 'lucide-react';

interface FloatingNotebookProps {
  targetWindow: Window | null;
  isPiP: boolean;
  title: string;
  category?: string;
  notes: string;
  onChange: (text: string) => void;
  onSave: (text: string) => void;
  onClose: () => void;
}

export const FloatingNotebook: React.FC<FloatingNotebookProps> = ({
  targetWindow,
  isPiP,
  title,
  category,
  notes,
  onChange,
  onSave,
  onClose,
}) => {
  const [localNotes, setLocalNotes] = useState(notes);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'dirty'>('saved');
  const [lastSavedTime, setLastSavedTime] = useState<string>('');
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const dirtyRef = useRef(false);
  const latestTextRef = useRef(notes);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  // Só sincroniza de fora quando não há edição pendente — nunca reverte o
  // texto que o estudante acabou de digitar.
  useEffect(() => {
    if (!dirtyRef.current) {
      setLocalNotes(notes);
      latestTextRef.current = notes;
    }
  }, [notes]);

  // Ao fechar/desmontar com edição pendente, salva o texto mais recente.
  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
      if (dirtyRef.current) onSaveRef.current(latestTextRef.current);
    };
  }, []);

  // Handle saving
  const handlePerformSave = (textToSave: string) => {
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    latestTextRef.current = textToSave;
    onSave(textToSave);
    dirtyRef.current = false;
    setSaveStatus('saved');
    setLastSavedTime(
      new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    );
  };

  // Debounced auto-save on typing (2.5 seconds)
  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newText = e.target.value;
    dirtyRef.current = true;
    latestTextRef.current = newText;
    setLocalNotes(newText);
    onChange(newText);
    setSaveStatus('dirty');

    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = setTimeout(() => {
      handlePerformSave(newText);
    }, 2500);
  };

  // Insert helper tags at cursor position
  const handleInsertTag = (tag: string) => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const before = localNotes.substring(0, start);
    const after = localNotes.substring(end);
    const insert = `\n${tag} `;
    const updated = before + insert + after;

    dirtyRef.current = true;
    latestTextRef.current = updated;
    setLocalNotes(updated);
    onChange(updated);
    setSaveStatus('dirty');

    setTimeout(() => {
      textarea.focus();
      textarea.selectionStart = textarea.selectionEnd = start + insert.length;
    }, 50);

    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => handlePerformSave(updated), 2500);
  };

  const handleInsertTimestamp = () => {
    const time = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    handleInsertTag(`⏱️ [${time}]`);
  };

  if (!targetWindow || !targetWindow.document || !targetWindow.document.body) {
    return null;
  }

  const content = (
    <div className="h-screen w-screen flex flex-col bg-slate-950 text-slate-100 font-sans select-none overflow-hidden antialiased">
      {/* Top Header */}
      <div className="px-3.5 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
              isPiP
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-400'
                : 'bg-indigo-500/20 border-indigo-500/40 text-indigo-400'
            }`}
            title={isPiP ? 'Janela Pinned / Sempre no Topo' : 'Janela Flutuante Independente'}
          >
            <Pin className="w-3.5 h-3.5" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                {isPiP ? '📌 Sempre no Topo' : '🪟 Flutuante'}
              </span>
              <span className="text-[11px] text-slate-400 truncate max-w-[140px]">
                {category || 'SYNAPSE'}
              </span>
            </div>
            <h4 className="text-xs font-bold text-white truncate max-w-[200px]" title={title}>
              {title}
            </h4>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Save Status Badge */}
          <div className="text-[11px] font-medium flex items-center gap-1">
            {saveStatus === 'saving' && (
              <span className="text-indigo-400 animate-pulse flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-ping" />
                Salvando...
              </span>
            )}
            {saveStatus === 'saved' && (
              <span className="text-emerald-400 flex items-center gap-1">
                <Check className="w-3 h-3 text-emerald-400" />
                <span>{lastSavedTime ? `Salvo às ${lastSavedTime}` : 'Salvo'}</span>
              </span>
            )}
            {saveStatus === 'dirty' && (
              <span className="text-amber-400/90 text-[10px]">Pendente</span>
            )}
          </div>

          <button
            onClick={() => handlePerformSave(localNotes)}
            className="bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white font-bold text-xs px-2.5 py-1.5 rounded-lg flex items-center gap-1 shadow-sm transition-all cursor-pointer"
            title="Salvar agora no Caderno de Estudos"
          >
            <Save className="w-3 h-3" />
            <span className="hidden sm:inline">Salvar</span>
          </button>

          <button
            onClick={onClose}
            className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white p-1.5 rounded-lg transition-colors cursor-pointer"
            title="Voltar ao leitor principal"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Helper Quick Toolbar */}
      <div className="px-3 py-1.5 bg-slate-900/60 border-b border-slate-800/80 flex items-center gap-1.5 overflow-x-auto text-[11px] shrink-0">
        <span className="text-slate-400 text-[10px] uppercase font-bold shrink-0">Atalhos:</span>
        <button
          onClick={handleInsertTimestamp}
          className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white px-2 py-0.5 rounded-md border border-slate-700/60 flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
        >
          <Clock className="w-3 h-3 text-cyan-400" />
          <span>Hora</span>
        </button>
        <button
          onClick={() => handleInsertTag('💡 [DICA DO PROFESSOR]:')}
          className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white px-2 py-0.5 rounded-md border border-slate-700/60 flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
        >
          <Lightbulb className="w-3 h-3 text-amber-400" />
          <span>Dica</span>
        </button>
        <button
          onClick={() => handleInsertTag('⚠️ [PONTO CRÍTICO / LEI]:')}
          className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white px-2 py-0.5 rounded-md border border-slate-700/60 flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
        >
          <AlertCircle className="w-3 h-3 text-rose-400" />
          <span>Atenção</span>
        </button>
        <button
          onClick={() => handleInsertTag('🎯 [PEGADINHA DE BANCA]:')}
          className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white px-2 py-0.5 rounded-md border border-slate-700/60 flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
        >
          <Crosshair className="w-3 h-3 text-emerald-400" />
          <span>Pegadinha</span>
        </button>
      </div>

      {/* Main Textarea */}
      <div className="flex-1 p-3 flex flex-col min-h-0 bg-slate-950">
        <textarea
          ref={textareaRef}
          value={localNotes}
          onChange={handleTextChange}
          placeholder="Digite aqui suas anotações, comentários da aula, artigos de lei ou esquemas mnemônicos..."
          className="flex-1 w-full bg-slate-900/90 border border-slate-800 rounded-xl p-3 text-xs md:text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 resize-none font-mono leading-relaxed select-text"
          autoFocus
        />
      </div>

      {/* Footer Info */}
      <div className="px-3.5 py-2 bg-slate-900 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400 shrink-0">
        <div className="flex items-center gap-2">
          <span>{localNotes.length} caracteres</span>
          <span>•</span>
          <span>{localNotes.split('\n').filter(Boolean).length} linhas</span>
        </div>
        <div className="text-[10px] text-slate-400 flex items-center gap-1">
          <span>Salva no caderno da estação</span>
        </div>
      </div>
    </div>
  );

  return createPortal(content, targetWindow.document.body);
};
