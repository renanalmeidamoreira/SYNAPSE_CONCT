import React, { useState } from 'react';
import { Copy, LifeBuoy, Library, QrCode, Trash2 } from 'lucide-react';
import {
  SYNAPSE_PLANS,
  SYNAPSE_SALES_OPEN,
  loadPixConfig,
  savePixConfig,
  pixConfigured,
  buildPixPayload,
  savePaymentIntent,
  saveSupportRequest,
  loadLibraryCatalog,
  saveLibraryEntry,
  deleteLibraryEntry,
  type PixConfig,
  type LibraryEntry,
} from '../utils/commerceSupport';
import { btnPrimary, btnSecondary } from './ui';

const inputCls =
  'w-full min-w-0 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-800 dark:text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500';
const cardCls =
  'rounded-3xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/60 p-4 md:p-5 space-y-3 min-w-0';

/**
 * Planos/Pix, suporte e biblioteca-base.
 * Sem chave no código: QR/copia-e-cola só aparecem depois que o super
 * admin configura o Pix dele. Pagamento não libera acesso sozinho.
 */
export const PlansPixSupport: React.FC<{ isSuperAdmin?: boolean; isGuest?: boolean }> = ({
  isSuperAdmin = false,
  isGuest = false,
}) => {
  const [cfg, setCfg] = useState<PixConfig>(() => loadPixConfig());
  const [planId, setPlanId] = useState(SYNAPSE_PLANS[0].id);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [comprovante, setComprovante] = useState('');
  const [payMsg, setPayMsg] = useState('');
  const [categoria, setCategoria] = useState<'duvida' | 'erro-material' | 'erro-questao' | 'pagamento' | 'outro'>('duvida');
  const [contexto, setContexto] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [supMsg, setSupMsg] = useState('');
  const [library, setLibrary] = useState<LibraryEntry[]>(() => loadLibraryCatalog());
  const [libSearch, setLibSearch] = useState('');
  const [libDiscipline, setLibDiscipline] = useState('Todas');
  const libDisciplines = ['Todas', ...Array.from(new Set(library.map((e) => e.disciplina))).sort()];
  const libFiltered = library.filter(
    (e) =>
      (libDiscipline === 'Todas' || e.disciplina === libDiscipline) &&
      (e.titulo + ' ' + e.disciplina).toLowerCase().includes(libSearch.trim().toLowerCase())
  );
  const [lib, setLib] = useState({ titulo: '', disciplina: '', nivel: '', urlExterna: '', origemLicenca: '' });

  const plan = SYNAPSE_PLANS.find((p) => p.id === planId) || SYNAPSE_PLANS[0];
  const configured = pixConfigured(cfg);
  const generatedPayload = buildPixPayload(cfg, plan);
  const copiaECola = cfg.copiaECola || generatedPayload || undefined;

  const copy = async (text: string, done: (m: string) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      done('Copiado.');
    } catch {
      done('Não consegui copiar automaticamente; selecione o texto e copie.');
    }
  };

  const onQrFile = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCfg((c) => savePixConfig({ ...c, qrImageDataUrl: String(reader.result) }));
    reader.readAsDataURL(file);
  };

  return (
    <section className="order-8 grid grid-cols-1 lg:grid-cols-3 gap-3.5">
      {/* Planos + Pix */}
      <div className={cardCls}>
        <h3 className="font-bold text-slate-800 dark:text-white flex items-center gap-2">
          <QrCode className="w-5 h-5 text-indigo-500" /> Planos e pagamento Pix
        </h3>
        <div className="grid grid-cols-2 gap-2">
          {SYNAPSE_PLANS.map((p) => (
            <button
              key={p.id}
              onClick={() => setPlanId(p.id)}
              className={`min-w-0 rounded-2xl border p-3 text-left ${p.id === planId ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40' : 'border-slate-300 dark:border-slate-700'}`}
            >
              <span className="block text-xs font-bold text-slate-700 dark:text-slate-200">{p.nome}</span>
              <span className="block text-lg font-black text-slate-900 dark:text-white">{p.valor}</span>
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400">{plan.detalhe}</p>

        {configured && SYNAPSE_SALES_OPEN ? (
          <div className="rounded-2xl border-2 border-indigo-500/60 bg-white p-4 text-center space-y-2">
            <p className="text-xs font-black tracking-wide text-indigo-700">SYNAPSE · {plan.nome} · {plan.valor}</p>
            {cfg.qrImageDataUrl && (
              <img src={cfg.qrImageDataUrl} alt="QR code Pix configurado pelo administrador" className="mx-auto max-w-[220px] w-full" />
            )}
            {cfg.recebedor && <p className="text-xs text-slate-700">Confira o recebedor no banco: <strong>{cfg.recebedor}</strong></p>}
            {copiaECola && (
              <button className={`${btnSecondary} w-full`} onClick={() => copy(copiaECola, setPayMsg)}>
                <Copy className="w-4 h-4" /> Copiar código Pix
              </button>
            )}
          </div>
        ) : (
          <p className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3 text-xs text-amber-800 dark:text-amber-200">
            Pagamento ainda não aberto: a venda abre só com o domínio próprio do SYNAPSE. Nenhum valor é cobrado nesta tela por enquanto.
          </p>
        )}

        {!isGuest && (
          <div className="space-y-2">
            <input className={inputCls} placeholder="Seu nome (quem pagou)" value={nome} onChange={(e) => setNome(e.target.value)} />
            <input className={inputCls} placeholder="Seu e-mail de cadastro" value={email} onChange={(e) => setEmail(e.target.value)} />
            <input className={inputCls} placeholder="Nome do arquivo do comprovante (opcional)" value={comprovante} onChange={(e) => setComprovante(e.target.value)} />
            <button
              className={`${btnPrimary} w-full`}
              disabled={!SYNAPSE_SALES_OPEN || !configured || !nome.trim() || !email.trim()}
              onClick={() => {
                const intent = savePaymentIntent({ planId, pagadorNome: nome.trim(), pagadorEmail: email.trim(), comprovanteNome: comprovante.trim() || undefined });
                setPayMsg(`Registrado (${intent.id}). Acesso liberado só depois da conferência manual do comprovante.`);
              }}
            >
              Já paguei, registrar para conferência
            </button>
            <p className="text-[11px] text-slate-500">O registro fica neste aparelho até a fila no servidor abrir; guarde o comprovante.</p>
          </div>
        )}
        {payMsg && <p className="text-xs text-emerald-700 dark:text-emerald-300">{payMsg}</p>}
        <details className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
          <summary className="cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-200">Termos e reembolso</summary>
          <div className="mt-2 space-y-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
            <p>Planos: Fundador R$ 19,90 (limite de 5 pessoas, preço travado na renovação contínua) e ciclo de 3 meses R$ 29,90, 6 meses R$ 39,90 e anual R$ 49,90, sempre no total do ciclo. Pagamento somente via Pix, com conferência manual do comprovante antes da liberação do acesso.</p>
            <p>Reembolso: até 7 dias da compra, conforme o Código de Defesa do Consumidor para compra online. Depois desse prazo, a regra proposta é análise caso a caso quando o serviço não tiver sido prestado — texto final aguardando aprovação.</p>
            <p>Privacidade: progresso de estudo é privado do aluno; dados de cadastro e pagamento são usados só para operar a conta e o suporte, conforme a LGPD.</p>
            <p>Suporte: resposta em até 1 dia útil, fora do horário de serviço. Este texto é rascunho e só vale depois de aprovado e publicado com a abertura da venda.</p>
          </div>
        </details>

        {isSuperAdmin && (
          <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Super admin: configurar Pix (só neste aparelho)</p>
            {plan.pixLink ? (
              <p className="text-[11px] text-slate-500">
                Link Pix do plano {plan.nome} já configurado ({plan.valor}), venda fechada até o domínio próprio:{' '}
                <a className="font-bold text-indigo-600 dark:text-indigo-400 break-all" href={plan.pixLink} target="_blank" rel="noreferrer">{plan.pixLink}</a>
              </p>
            ) : (
              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                Link Pix do plano {plan.nome} ({plan.valor}) ainda não gerado no banco. Gere no Nubank do mesmo jeito dos outros e configure aqui; até lá, este plano fica sem link Pix.
              </p>
            )}
            <label className="block text-xs text-slate-600 dark:text-slate-400">
              Imagem do QR gerada no seu banco
              <input type="file" accept="image/*" className="mt-1 w-full text-xs" onChange={(e) => onQrFile(e.target.files?.[0])} />
            </label>
            <input className={inputCls} placeholder="Chave Pix de recebimento" value={cfg.chavePix || ''} onChange={(e) => setCfg((c) => ({ ...c, chavePix: e.target.value }))} />
            <input className={inputCls} placeholder="Cidade do recebedor como consta no banco" value={cfg.cidadeRecebedor || ''} onChange={(e) => setCfg((c) => ({ ...c, cidadeRecebedor: e.target.value }))} />
            <p className="text-[11px] text-slate-500">Com chave, nome e cidade confirmados, o copia-e-cola de cada plano é gerado com valor fixo. A imagem do QR continua sendo a gerada no seu banco.</p>
            <textarea className={inputCls} rows={3} placeholder="Código Pix copia-e-cola do seu banco (opcional, substitui o gerado)" value={cfg.copiaECola || ''} onChange={(e) => setCfg((c) => ({ ...c, copiaECola: e.target.value }))} />
            <input className={inputCls} placeholder="Nome do recebedor como aparece no banco" value={cfg.recebedor || ''} onChange={(e) => setCfg((c) => ({ ...c, recebedor: e.target.value }))} />
            <input className={inputCls} placeholder="E-mail de suporte" value={cfg.supportEmail || ''} onChange={(e) => setCfg((c) => ({ ...c, supportEmail: e.target.value }))} />
            <button className={`${btnSecondary} w-full`} onClick={() => { setCfg(savePixConfig(cfg)); setPayMsg('Configuração salva neste aparelho.'); }}>
              Salvar configuração
            </button>
          </div>
        )}
      </div>

      {/* Suporte / comentário do aluno: só cadastrado envia */}
      {!isGuest && (
      <div className={cardCls}>
        <h3 className="font-bold text-slate-800 dark:text-white flex items-center gap-2">
          <LifeBuoy className="w-5 h-5 text-indigo-500" /> Suporte e comentários
        </h3>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Dúvida, erro em material ou questão: conte aqui. Atendimento em dias úteis fora do horário de
          serviço; resposta em até 1 dia útil. Não é suporte imediato 24h.
        </p>
        <select className={inputCls} value={categoria} onChange={(e) => setCategoria(e.target.value as typeof categoria)}>
          <option value="duvida">Dúvida</option>
          <option value="erro-material">Erro em material</option>
          <option value="erro-questao">Erro em questão comentada</option>
          <option value="pagamento">Pagamento</option>
          <option value="outro">Outro</option>
        </select>
        <input className={inputCls} placeholder="Onde foi? Ex.: PC MG, Q7, Direito Penal" value={contexto} onChange={(e) => setContexto(e.target.value)} />
        <textarea className={inputCls} rows={4} placeholder="Sua mensagem" value={mensagem} onChange={(e) => setMensagem(e.target.value)} />
        <button
          className={`${btnPrimary} w-full`}
          disabled={!mensagem.trim()}
          onClick={() => {
            const req = saveSupportRequest({ categoria, contexto: contexto.trim() || undefined, mensagem: mensagem.trim() });
            const summary = `SYNAPSE suporte (${req.id})\nCategoria: ${categoria}\nContexto: ${contexto || '-'}\n${mensagem.trim()}`;
            if (cfg.supportEmail) {
              void copy(summary, () => undefined);
              window.location.href = `mailto:${cfg.supportEmail}?subject=${encodeURIComponent('SYNAPSE — suporte')}&body=${encodeURIComponent(summary)}`;
              setSupMsg('Mensagem registrada, copiada e rascunho de e-mail aberto para você enviar. Resposta em até 1 dia útil.');
            } else {
              void copy(summary, setSupMsg);
              setSupMsg('Mensagem registrada neste aparelho e copiada para você enviar ao suporte. Envio automático ainda não está ligado.');
            }
          }}
        >
          Enviar para o suporte
        </button>
        {supMsg && <p className="text-xs text-emerald-700 dark:text-emerald-300">{supMsg}</p>}
      </div>
      )}

      {/* Biblioteca-base: catálogo só para cadastrado; edição só super admin */}
      {!isGuest && (
      <div className={cardCls}>
        <h3 className="font-bold text-slate-800 dark:text-white flex items-center gap-2">
          <Library className="w-5 h-5 text-indigo-500" /> Biblioteca-base
        </h3>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Catálogo de materiais reaproveitáveis por disciplina, semeado dos materiais reais
          já cadastrados na prévia PC MG. O arquivo fica no armazenamento externo; aqui fica
          o registro com origem e licença. {library.length} registros catalogados.
        </p>
        <input className={inputCls} placeholder="Buscar na biblioteca" value={libSearch} onChange={(e) => setLibSearch(e.target.value)} />
        <select className={inputCls} value={libDiscipline} onChange={(e) => setLibDiscipline(e.target.value)}>
          {libDisciplines.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
        {libFiltered.length === 0 ? (
          <p className="text-xs text-slate-500">Nenhum material encontrado com esse filtro.</p>
        ) : (
          <ul className="space-y-2">
            {libFiltered.slice(0, 30).map((e) => (
              <li key={e.id} className="min-w-0 rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-sm font-bold text-slate-800 dark:text-white break-words">{e.titulo}</p>
                <p className="text-[11px] text-slate-500">{e.disciplina}{e.nivel ? ` · ${e.nivel}` : ''} · {e.origemLicenca}</p>
                <div className="mt-1 flex gap-2">
                  <a className="text-xs font-bold text-indigo-600 dark:text-indigo-400" href={e.urlExterna} target="_blank" rel="noreferrer">Abrir arquivo</a>
                  {isSuperAdmin && (
                    <button className="text-xs text-rose-600" onClick={() => setLibrary(deleteLibraryEntry(e.id))}>
                      <Trash2 className="inline w-3.5 h-3.5" /> Remover registro
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {libFiltered.length > 30 && (
          <p className="text-[11px] text-slate-500">Mostrando 30 de {libFiltered.length}. Refine a busca ou a disciplina.</p>
        )}
        {isSuperAdmin && (
          <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
            <input className={inputCls} placeholder="Título do material" value={lib.titulo} onChange={(e) => setLib({ ...lib, titulo: e.target.value })} />
            <input className={inputCls} placeholder="Disciplina" value={lib.disciplina} onChange={(e) => setLib({ ...lib, disciplina: e.target.value })} />
            <input className={inputCls} placeholder="Nível (noções/completo)" value={lib.nivel} onChange={(e) => setLib({ ...lib, nivel: e.target.value })} />
            <input className={inputCls} placeholder="Link externo do arquivo (Drive/fonte oficial)" value={lib.urlExterna} onChange={(e) => setLib({ ...lib, urlExterna: e.target.value })} />
            <input className={inputCls} placeholder="Origem e licença" value={lib.origemLicenca} onChange={(e) => setLib({ ...lib, origemLicenca: e.target.value })} />
            <button
              className={`${btnSecondary} w-full`}
              disabled={!lib.titulo.trim() || !lib.disciplina.trim() || !lib.urlExterna.trim() || !lib.origemLicenca.trim()}
              onClick={() => { setLibrary(saveLibraryEntry({ titulo: lib.titulo.trim(), disciplina: lib.disciplina.trim(), nivel: lib.nivel.trim() || undefined, urlExterna: lib.urlExterna.trim(), origemLicenca: lib.origemLicenca.trim() })); setLib({ titulo: '', disciplina: '', nivel: '', urlExterna: '', origemLicenca: '' }); }}
            >
              Catalogar material
            </button>
          </div>
        )}
      </div>
      )}
    </section>
  );
};