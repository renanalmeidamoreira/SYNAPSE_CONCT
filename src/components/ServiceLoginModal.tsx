import React, { useState } from 'react';
import {
  X,
  Music2,
  Cpu,
  Server,
  CheckCircle2,
  AlertCircle,
  LogIn,
  LogOut,
  Save,
  Radio,
  ExternalLink,
  Shield,
  Loader2,
  HardDrive,
  Folder,
  Terminal,
  Copy,
  Check,
  Download,
  Zap,
  Laptop,
  Usb,
  Sparkles,
  Info,
} from 'lucide-react';
import { useServiceAuthContext } from '../context/ServiceAuthContext';
import { useModalDismiss } from './ui';

interface ServiceLoginModalProps {
  onClose: () => void;
  initialTab?: 'music' | 'gemini' | 'llamafile';
}

export const ServiceLoginModal: React.FC<ServiceLoginModalProps> = ({
  onClose,
  initialTab = 'music',
}) => {
  const modalDismiss = useModalDismiss(onClose);
  const { googleMusic, gemini, getServiceStatusList } = useServiceAuthContext();
  const [activeTab, setActiveTab] = useState<'music' | 'gemini' | 'llamafile'>(initialTab);

  // Gemini state
  const [customKeyInput, setCustomKeyInput] = useState(gemini.apiKey || '');
  const [selectedModel, setSelectedModel] = useState(gemini.preferredModel);
  const [geminiSaved, setGeminiSaved] = useState(false);

  // Llamafile state
  const [llamaEnabled, setLlamaEnabled] = useState(gemini.useLocalLlamafile);
  const [llamaEndpoint, setLlamaEndpoint] = useState(gemini.llamafileEndpoint);
  const [llamaSaved, setLlamaSaved] = useState(false);
  const [copiedCommand, setCopiedCommand] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'idle' | 'testing' | 'success' | 'failed'>('idle');
  const [statusMessage, setStatusMessage] = useState<string>('');

  // Google Music Login
  const handleGoogleMusicLogin = async () => {
    try {
      await googleMusic.loginGoogleMusic();
    } catch (err) {
      if (process.env.NODE_ENV !== 'production') {
        console.warn('Erro ao conectar Google Music:', err);
      }
    }
  };

  // Gemini Save
  const handleSaveGemini = () => {
    gemini.saveCustomApiKey(customKeyInput);
    gemini.setPreferredModel(selectedModel);
    setGeminiSaved(true);
    setTimeout(() => setGeminiSaved(false), 2500);
  };

  // Llamafile Save
  const handleSaveLlamafile = () => {
    gemini.toggleLocalLlamafile(llamaEnabled, llamaEndpoint);
    setLlamaSaved(true);
    setTimeout(() => setLlamaSaved(false), 2500);
  };

  // Copy command handler
  const handleCopyCommand = (text: string) => {
    try {
      navigator.clipboard.writeText(text);
      setCopiedCommand(true);
      setTimeout(() => setCopiedCommand(false), 2000);
    } catch {}
  };

  // Llamafile test connection handler
  const handleTestConnection = async () => {
    setTestingConnection(true);
    setConnectionStatus('testing');
    setStatusMessage('Testando conexão com o Llamafile local...');
    try {
      const url = (llamaEndpoint || 'http://127.0.0.1:8080').replace(/\/+$/, '');
      
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);

      const res = await fetch(`${url}/v1/models`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }).catch(() => null);
      clearTimeout(timeoutId);

      if (res && res.ok) {
        setConnectionStatus('success');
        setStatusMessage('🟢 Llamafile detectado com sucesso! Servidor ativo em ' + url);
        return;
      }

      // Tenta rota raiz
      const rootRes = await fetch(`${url}/`, {
        method: 'GET',
        signal: AbortSignal.timeout(2000),
      }).catch(() => null);

      if (rootRes && (rootRes.ok || rootRes.status === 404)) {
        setConnectionStatus('success');
        setStatusMessage('🟢 Servidor Llamafile respondendo com sucesso em ' + url);
        return;
      }

      setConnectionStatus('failed');
      setStatusMessage('🔴 Não foi possível conectar em ' + url + '. Certifique-se de que o executável está aberto no computador.');
    } catch {
      setConnectionStatus('failed');
      setStatusMessage('🔴 Servidor local offline ou bloqueado. Siga o Passo 3 abaixo para iniciar o executável.');
    } finally {
      setTestingConnection(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200" {...modalDismiss.backdropProps}>
      <div className="bg-slate-900 border border-slate-700/80 rounded-3xl p-5 sm:p-6 max-w-xl w-full shadow-2xl text-slate-100 font-sans flex flex-col max-h-[90vh] overflow-hidden" {...modalDismiss.panelProps}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3.5 mb-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shadow-sm">
              <Shield className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white leading-tight">
                Gerenciador de Serviços & Autenticações
              </h3>
              <p className="text-xs text-slate-400">
                Configure acessos segregados a serviços externos e IAs locais
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
            title="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center bg-slate-950 p-1 rounded-2xl border border-slate-800 text-xs font-bold mb-4 shrink-0">
          <button
            onClick={() => setActiveTab('music')}
            className={`flex-1 py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'music'
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Music2 className="w-4 h-4" />
            <span>Google Music</span>
          </button>

          <button
            onClick={() => setActiveTab('gemini')}
            className={`flex-1 py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'gemini'
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Cpu className="w-4 h-4" />
            <span>Gemini AI</span>
          </button>

          <button
            onClick={() => setActiveTab('llamafile')}
            className={`flex-1 py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'llamafile'
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Server className="w-4 h-4" />
            <span>Llamafile Local</span>
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto pr-1 space-y-4 text-xs custom-scrollbar">
          {/* TAB 1: GOOGLE MUSIC */}
          {activeTab === 'music' && (
            <div className="space-y-4">
              <div className="bg-slate-950/80 border border-slate-800 p-4 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Music2 className="w-4 h-4 text-red-400" />
                    <span className="font-bold text-white text-sm">YouTube / Google Music</span>
                  </div>
                  {googleMusic.isAuthenticated ? (
                    <span className="flex items-center gap-1 text-[11px] bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 px-2.5 py-0.5 rounded-full font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Conectado
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-[11px] bg-slate-800 text-slate-400 px-2.5 py-0.5 rounded-full font-semibold">
                      Desconectado
                    </span>
                  )}
                </div>

                <p className="text-slate-400 leading-relaxed text-xs">
                  Conecte sua conta do YouTube para sincronizar suas playlists personalizadas de estudo diretamente no Player de Foco SYNAPSE.
                </p>

                {googleMusic.error && (
                  <div className="bg-rose-500/20 border border-rose-500/40 text-rose-300 text-xs p-3 rounded-xl flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
                    <span>{googleMusic.error}</span>
                  </div>
                )}

                <div className="pt-2 flex items-center justify-between">
                  {googleMusic.isAuthenticated ? (
                    <div className="flex items-center justify-between w-full">
                      <span className="text-slate-300 text-xs truncate max-w-[220px]">
                        {googleMusic.userEmail || 'Conta vinculada'}
                      </span>
                      <button
                        onClick={googleMusic.logoutGoogleMusic}
                        className="px-3 py-2 bg-rose-950/80 hover:bg-rose-900 border border-rose-700/50 text-rose-300 rounded-xl font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Desconectar</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={handleGoogleMusicLogin}
                      disabled={googleMusic.isLoading}
                      className="w-full bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-red-600/30 transition-all cursor-pointer"
                    >
                      {googleMusic.isLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <LogIn className="w-4 h-4" />
                      )}
                      <span>Autenticar com Google Music / YouTube</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: GEMINI AI CONFIG */}
          {activeTab === 'gemini' && (
            <div className="space-y-4">
              <div className="bg-slate-950/80 border border-slate-800 p-4 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Cpu className="w-4 h-4 text-cyan-400" />
                    <span className="font-bold text-white text-sm">Google Gemini AI</span>
                  </div>
                  <span className="flex items-center gap-1 text-[11px] bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 px-2.5 py-0.5 rounded-full font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Integrado
                  </span>
                </div>

                <p className="text-slate-400 leading-relaxed text-xs">
                  Por padrão, o SYNAPSE utiliza a chave integrada do servidor. Você pode configurar uma chave própria ou selecionar o modelo preferido.
                </p>

                <div className="space-y-2">
                  <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                    Modelo Preferido de IA
                  </label>
                  <select
                    value={selectedModel}
                    onChange={(e) => setSelectedModel(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash-Lite (Ultra Baixa Latência / Recomendado)</option>
                    <option value="gemini-3.8-flash">Gemini 3.8 Flash (Geral Alta Performance)</option>
                    <option value="gemini-3.1-pro-preview">Gemini 3.1 Pro (Raciocínio Jurídico Profundo)</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                    Chave Gemini API Customizada (Opcional)
                  </label>
                  <input
                    type="password"
                    value={customKeyInput}
                    onChange={(e) => setCustomKeyInput(e.target.value)}
                    placeholder="Deixe em branco para usar a chave padrão do SYNAPSE..."
                    className="w-full bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono"
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    onClick={handleSaveGemini}
                    className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      geminiSaved
                        ? 'bg-emerald-600 text-white'
                        : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/30'
                    }`}
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{geminiSaved ? 'Configurações Salvas!' : 'Salvar Preferências'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: LLAMAFILE LOCAL (GUIA DE INSTALAÇÃO & USO NO PC OU PEN DRIVE) */}
          {activeTab === 'llamafile' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              {/* Card de Configuração & Status */}
              <div className="bg-slate-950/80 border border-slate-800 p-4 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Server className="w-4 h-4 text-emerald-400" />
                    <span className="font-bold text-white text-sm">Llamafile (IA Local Offline)</span>
                  </div>
                  {llamaEnabled ? (
                    <span className="flex items-center gap-1 text-[11px] bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 px-2.5 py-0.5 rounded-full font-bold">
                      Ativo no SYNAPSE
                    </span>
                  ) : (
                    <span className="text-[11px] bg-slate-800 text-slate-400 px-2.5 py-0.5 rounded-full font-semibold">
                      Inativo
                    </span>
                  )}
                </div>

                <p className="text-slate-400 leading-relaxed text-xs">
                  O <strong>Llamafile</strong> é uma tecnologia da Mozilla que compacta um modelo de Inteligência Artificial completo em um <strong>único arquivo executável</strong> que roda 100% offline, sem gastar dados nem enviar suas perguntas para a internet.
                </p>

                {/* Switch de Ativação */}
                <div className="flex items-center gap-3 p-3 bg-slate-900/80 rounded-xl border border-slate-800">
                  <input
                    type="checkbox"
                    id="enable-llamafile-check"
                    checked={llamaEnabled}
                    onChange={(e) => setLlamaEnabled(e.target.checked)}
                    className="w-4 h-4 accent-emerald-500 cursor-pointer"
                  />
                  <label htmlFor="enable-llamafile-check" className="text-xs font-semibold text-slate-200 cursor-pointer">
                    Habilitar roteamento para Llamafile local no Assistente de IA
                  </label>
                </div>

                {/* Endpoint & Teste de Conexão */}
                <div className="space-y-2">
                  <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                    Endereço Local do Llamafile (Endpoint)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={llamaEndpoint}
                      onChange={(e) => setLlamaEndpoint(e.target.value)}
                      placeholder="http://127.0.0.1:8080"
                      disabled={!llamaEnabled}
                      className="flex-1 bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 disabled:opacity-40 font-mono"
                    />
                    <button
                      type="button"
                      onClick={handleTestConnection}
                      disabled={testingConnection}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 disabled:opacity-50"
                      title="Verificar se o servidor Llamafile está rodando no computador"
                    >
                      {testingConnection ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                      ) : (
                        <Zap className="w-3.5 h-3.5 text-amber-400" />
                      )}
                      <span>Testar Conexão</span>
                    </button>
                  </div>
                </div>

                {/* Status Message */}
                {statusMessage && (
                  <div
                    className={`p-2.5 rounded-xl text-xs border animate-in fade-in ${
                      connectionStatus === 'success'
                        ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                        : 'bg-rose-950/50 border-rose-500/40 text-rose-200'
                    }`}
                  >
                    {statusMessage}
                  </div>
                )}

                <div className="pt-1 flex justify-end">
                  <button
                    onClick={handleSaveLlamafile}
                    className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      llamaSaved
                        ? 'bg-emerald-600 text-white'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/30'
                    }`}
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{llamaSaved ? 'Configurações Salvas!' : 'Salvar Configurações'}</span>
                  </button>
                </div>
              </div>

              {/* GUIA PASSO A PASSO ILUSTRADO: PC vs PEN DRIVE */}
              <div className="bg-slate-950/80 border border-slate-800 p-4 rounded-2xl space-y-4">
                <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
                  <div className="w-8 h-8 rounded-xl bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                      Guia Completo: Como Rodar no Computador ou Pen Drive
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Funciona 100% offline em qualquer máquina Windows, Linux ou Mac
                    </p>
                  </div>
                </div>

                {/* Comparativo de Desempenho PC vs Pen Drive */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-xl bg-slate-900/90 border border-emerald-500/30 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                      <Laptop className="w-4 h-4 text-emerald-400" />
                      <span>No Computador (Recomendado)</span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      ⚡ <strong>Velocidade Máxima:</strong> Rodando no SSD ou HD do PC, o modelo carrega em 2 segundos e responde até 10x mais rápido do que no pen drive.
                    </p>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                      <Usb className="w-4 h-4 text-amber-400" />
                      <span>No Pen Drive (Portabilidade)</span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      🧳 <strong>Portabilidade Total:</strong> Você pode levar a IA no bolso e plugar em qualquer computador para estudar, limitada apenas pela taxa de transferência USB.
                    </p>
                  </div>
                </div>

                {/* Passo 1 */}
                <div className="space-y-2 p-3 bg-slate-900/60 rounded-xl border border-slate-800/80">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold flex items-center justify-center">
                      1
                    </span>
                    <span className="font-bold text-white text-xs">Baixar o Arquivo do Modelo Oficial</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Escolha e baixe um modelo pronto dos repositórios oficiais da Mozilla no GitHub:
                  </p>
                  <div className="space-y-1.5 text-[11px]">
                    <div className="p-2 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-slate-200">Mistral 7B Instruct</span>
                        <span className="text-slate-500 ml-1.5">(~4.1 GB - Mais equilibrado e inteligente)</span>
                      </div>
                      <a
                        href="https://github.com/Mozilla-Ocho/llamafile/releases"
                        target="_blank"
                        rel="noreferrer"
                        className="text-emerald-400 hover:text-emerald-300 flex items-center gap-1 font-bold shrink-0 ml-2"
                      >
                        <span>Releases Mozilla</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-slate-200">Phi-2</span>
                        <span className="text-slate-500 ml-1.5">(~1.8 GB - Ultra leve para qualquer notebook simples)</span>
                      </div>
                      <a
                        href="https://huggingface.co/Mozilla"
                        target="_blank"
                        rel="noreferrer"
                        className="text-cyan-400 hover:text-cyan-300 flex items-center gap-1 font-bold shrink-0 ml-2"
                      >
                        <span>HuggingFace</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                </div>

                {/* Passo 2 */}
                <div className="space-y-2 p-3 bg-slate-900/60 rounded-xl border border-slate-800/80">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold flex items-center justify-center">
                      2
                    </span>
                    <span className="font-bold text-white text-xs">Criar a Pasta no PC ou Pen Drive</span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    • <strong>No PC (Recomendado):</strong> Crie uma pasta simples como <code className="text-emerald-300 font-mono px-1 py-0.5 bg-slate-950 rounded">C:\SYNAPSE_AI</code> e coloque o arquivo lá dentro.
                    <br />
                    • <strong>No Pen Drive:</strong> Crie a mesma pasta na raiz da unidade do pen drive (ex: <code className="text-amber-300 font-mono px-1 py-0.5 bg-slate-950 rounded">D:\SYNAPSE_AI</code>).
                    <br />
                    • <strong>Dica Windows:</strong> Renomeie o arquivo baixado para terminar com <code className="text-cyan-300 font-mono">.exe</code> (por exemplo, <code className="text-cyan-300 font-mono">llamafile.exe</code>).
                  </p>
                </div>

                {/* Passo 3 */}
                <div className="space-y-2 p-3 bg-slate-900/60 rounded-xl border border-slate-800/80">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold flex items-center justify-center">
                      3
                    </span>
                    <span className="font-bold text-white text-xs">Como Iniciar no Windows</span>
                  </div>
                  <div className="space-y-1.5 text-[11px] text-slate-300 leading-relaxed">
                    <p>
                      <strong>Opção A (Mais Fácil):</strong> Dê dois cliques no arquivo <code className="text-cyan-300 font-mono">.exe</code>. Uma janela preta (prompt) se abrirá e o servidor ficará pronto em <code className="text-emerald-300 font-mono">http://127.0.0.1:8080</code>.
                    </p>
                    <p>
                      <strong>Opção B (Com Placa de Vídeo / Terminal):</strong> Abra o Terminal na pasta e use o comando com aceleração GPU:
                    </p>
                    <div className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-xl p-2 font-mono text-[11px] text-emerald-300">
                      <span className="truncate pr-2">llamafile.exe --port 8080 --gpu auto</span>
                      <button
                        type="button"
                        onClick={() => handleCopyCommand('llamafile.exe --port 8080 --gpu auto')}
                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-sans font-bold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                      >
                        {copiedCommand ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedCommand ? 'Copiado!' : 'Copiar'}</span>
                      </button>
                    </div>
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-200/90 text-[10px] flex items-start gap-1.5">
                      <Info className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        <strong>Aviso do Windows SmartScreen:</strong> Se aparecer uma janela azul dizendo <em>"O Windows protegeu o seu computador"</em>, basta clicar em <u>Mais informações</u> e depois em <u>Executar assim mesmo</u>. O Llamafile é software aberto verificado da Fundação Mozilla.
                      </span>
                    </div>
                  </div>
                </div>

                {/* Passo 4 */}
                <div className="space-y-1.5 p-3 bg-emerald-950/30 rounded-xl border border-emerald-500/30">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold flex items-center justify-center">
                      4
                    </span>
                    <span className="font-bold text-white text-xs">Testar & Estudar</span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Clique no botão <strong>Testar Conexão</strong> acima para confirmar que a luz está verde. Agora, sempre que você selecionar <strong>🦙 Llamafile</strong> no Assistente de IA do SYNAPSE, as respostas virão direto do seu próprio computador!
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
