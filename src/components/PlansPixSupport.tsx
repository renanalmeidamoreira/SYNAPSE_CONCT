import React, { useEffect, useState } from 'react';
import QRCode from 'react-qr-code';
import { addDoc, collection, doc, getDocs, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Copy, LifeBuoy, Library, QrCode, Trash2 } from 'lucide-react';
import {
  SYNAPSE_PLANS,
  SYNAPSE_SALES_OPEN,
  PLAN_INCLUDED,
  FOUNDER_RULES,
  planMonthlyEquivalent,
  loadPixConfig,
  savePixConfig,
  pixConfigured,
  buildPixPayload,
  pixPayloadMatchesPlan,
  savePaymentIntent,
  saveSupportRequest,
  loadLibraryCatalog,
  saveLibraryEntry,
  deleteLibraryEntry,
  PIX_RECEBEDOR,
  FOUNDER_QUOTA_LIMIT,
  founderQuotaState,
  checkReceipt,
  type PixConfig,
  type LibraryEntry,
  type ReceiptCheck,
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
export const PlansPixSupport: React.FC<{
  isSuperAdmin?: boolean;
  isGuest?: boolean;
  currentUserId?: string;
  currentUserEmail?: string;
  mode?: 'all' | 'plans' | 'support-library';
}> = ({ isSuperAdmin = false, isGuest = false, currentUserId, currentUserEmail, mode = 'all' }) => {
  const [cfg, setCfg] = useState<PixConfig>(() => loadPixConfig());
  const [planId, setPlanId] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [comprovante, setComprovante] = useState('');
  const [receiptPreview, setReceiptPreview] = useState('');
  const [receiptValor, setReceiptValor] = useState('');
  const [receiptDataHora, setReceiptDataHora] = useState('');
  const [receiptRecebedor, setReceiptRecebedor] = useState('');
  const [receiptCheck, setReceiptCheck] = useState<{ check: ReceiptCheck; detalhe: string } | null>(null);
  const [serverPayments, setServerPayments] = useState<Array<{ id: string; mensagem: string; status?: string }>>([]);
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

  const [serverFounderQuota, setServerFounderQuota] = useState<{ occupied: number; closed: boolean } | null>(null);
  useEffect(() => {
    fetch('/api/founder-quota').then((r) => r.ok ? r.json() : null).then((data) => {
      if (data) setServerFounderQuota({ occupied: Number(data.occupied) || 0, closed: Boolean(data.closed) });
    }).catch(() => undefined);
  }, []);
  const selectedPlan = SYNAPSE_PLANS.find((p) => p.id === planId && !(p.id === 'fundador' && (founderQuotaState(cfg).closed || serverFounderQuota?.closed || (serverFounderQuota?.occupied || 0) >= FOUNDER_QUOTA_LIMIT))) || null;
  const plan = selectedPlan || SYNAPSE_PLANS[0];
  const configured = pixConfigured(cfg);
  const localFounderQuota = founderQuotaState(cfg);
  const founderQuota = {
    occupied: Math.max(localFounderQuota.occupied, serverFounderQuota?.occupied || 0),
    remaining: FOUNDER_QUOTA_LIMIT - Math.max(localFounderQuota.occupied, serverFounderQuota?.occupied || 0),
    closed: localFounderQuota.closed || Boolean(serverFounderQuota?.closed),
  };
  const founderClosed = founderQuota.closed;
  // Copia e cola do plano selecionado, obtido no servidor a partir do
  // link de cobrança Nubank configurado e validado (CRC/valor/recebedor)
  // dos dois lados. Serve para pagar neste mesmo telefone, sem outro
  // aparelho para escanear o QR. Vale para todos os planos/valores.
  const [serverPix, setServerPix] = useState<{ planId: string; code: string } | null>(null);
  const [pixLoadingPlan, setPixLoadingPlan] = useState<string | null>(null);
  const [pixErrorPlan, setPixErrorPlan] = useState<string | null>(null);
  const selectedPlanId = selectedPlan?.id;
  useEffect(() => {
    if (!selectedPlanId) return;
    let cancelled = false;
    setPixLoadingPlan(selectedPlanId);
    setPixErrorPlan(null);
    fetch(`/api/pix-payload?plan=${encodeURIComponent(selectedPlanId)}`)
      .then(async (r) => {
        const data = await r.json().catch(() => null);
        if (!r.ok || !data?.copiaECola) throw new Error('pix indisponivel');
        return data.copiaECola as string;
      })
      .then((code) => {
        if (!cancelled) setServerPix({ planId: selectedPlanId, code });
      })
      .catch(() => {
        if (!cancelled) setPixErrorPlan(selectedPlanId);
      })
      .finally(() => {
        if (!cancelled) setPixLoadingPlan((current) => (current === selectedPlanId ? null : current));
      });
    return () => { cancelled = true; };
  }, [selectedPlanId]);
  const generatedPayload = buildPixPayload(cfg, plan);
  const serverCopiaECola =
    serverPix?.planId === plan.id && pixPayloadMatchesPlan(serverPix.code, plan) ? serverPix.code : undefined;
  const manualCopiaECola =
    cfg.copiaECola && pixPayloadMatchesPlan(cfg.copiaECola, plan) ? cfg.copiaECola : undefined;
  const copiaECola = serverCopiaECola || generatedPayload || manualCopiaECola || undefined;
  const pixLoading = pixLoadingPlan === plan.id && !copiaECola;
  const pixUnavailable = pixErrorPlan === plan.id && !copiaECola;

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

  const runCheck = (valorTxt: string, recebedor: string) => {
    const valor = valorTxt ? Number(valorTxt.replace(/[^0-9,.-]/g, '').replace('.', '').replace(',', '.')) : undefined;
    const result = checkReceipt(plan, { valor, recebedor });
    setReceiptCheck(result);
    return { valor, result };
  };

  // Comprovante: PDF é lido aqui no aparelho (pdf.js local, nada sai
  // para serviço externo); imagem ganha prévia e campos para conferir.
  // OCR de imagem seria pesado demais para a leveza do SYNAPSE.
  const onReceiptFile = async (file?: File) => {
    if (!file) return;
    setComprovante(file.name);
    setReceiptPreview(file.type.startsWith('image/') ? URL.createObjectURL(file) : '');
    if (file.type !== 'application/pdf') {
      setReceiptCheck({ check: 'nao-deu-para-ler', detalhe: 'Imagem do comprovante anexada para conferência visual; confira valor, data/hora e recebedor nos campos abaixo.' });
      return;
    }
    try {
      const pdfjs = await import('pdfjs-dist');
      const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
      let text = '';
      for (let i = 1; i <= Math.min(pdf.numPages, 3); i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        text += content.items.map((it: any) => it.str || '').join(' ') + ' ';
      }
      const amounts = [...text.matchAll(/R\$\s*([0-9]{1,3}(?:\.[0-9]{3})*,[0-9]{2})/g)].map((m) => m[1]);
      const chosen = amounts.find((a) => Math.abs(Number(a.replace('.', '').replace(',', '.')) - plan.valorNumerico) < 0.005) || amounts[0] || '';
      const recebedor = text.toLowerCase().includes('renan de almeida moreira') ? PIX_RECEBEDOR : '';
      const dataMatch = text.match(/(\d{2}\/\d{2}\/\d{4})[^0-9]*(\d{2}:\d{2})/);
      if (chosen) setReceiptValor(chosen);
      if (recebedor) setReceiptRecebedor(recebedor);
      if (dataMatch) setReceiptDataHora(`${dataMatch[1]} ${dataMatch[2]}`);
      runCheck(chosen, recebedor);
    } catch {
      setReceiptCheck({ check: 'nao-deu-para-ler', detalhe: 'Não consegui ler o PDF do comprovante neste aparelho; confira nos campos abaixo.' });
    }
  };

  useEffect(() => {
    if (!isSuperAdmin) return;
    getDocs(collection(db, 'supportRequests'))
      .then((snap) => setServerPayments(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })).filter((d: any) => d.categoria === 'pagamento')))
      .catch(() => setServerPayments([]));
  }, [isSuperAdmin]);

  return (
    <section className={`order-8 grid grid-cols-1 gap-3.5 ${mode === 'plans' ? 'max-w-3xl mx-auto w-full' : 'lg:grid-cols-3'}`}>
      {/* Planos + Pix: valores num lugar só, QR só ao clicar num plano */}
      {mode !== 'support-library' && (
      <div className={cardCls}>
        <h3 className="font-bold text-slate-800 dark:text-white flex items-center gap-2">
          <QrCode className="w-5 h-5 text-indigo-500" /> Planos e pagamento Pix
        </h3>
        <div className="grid grid-cols-2 gap-2">
          {SYNAPSE_PLANS.map((p) => (
            <button
              key={p.id}
              disabled={p.id === 'fundador' && founderClosed}
              aria-disabled={p.id === 'fundador' && founderClosed}
              onClick={() => { if (!(p.id === 'fundador' && founderClosed)) setPlanId(p.id); }}
              className={`min-w-0 rounded-2xl border p-3 text-left ${p.id === 'fundador' && founderClosed ? 'cursor-not-allowed opacity-60 border-slate-300 dark:border-slate-700' : p.id === planId ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40' : 'border-slate-300 dark:border-slate-700'}`}
            >
              <span className="block text-xs font-bold text-slate-700 dark:text-slate-200">{p.nome}</span>
              {p.id === 'fundador' && founderClosed && (
                <span className="mt-1 inline-block rounded-full border border-rose-400/50 bg-rose-400/10 px-2 py-0.5 text-[10px] font-black tracking-wide text-rose-500">
                  COTA DE FUNDADORES ENCERRADA
                </span>
              )}
              {p.id === 'fundador' && (
                <span className="mt-1 inline-block rounded-full border border-cyan-400/50 bg-cyan-400/10 px-2 py-0.5 text-[10px] font-black tracking-wide text-cyan-300">
                  LIMITE DE 5 PESSOAS
                </span>
              )}
              <span className="block text-lg font-black text-slate-900 dark:text-white">{p.valor}</span>
              <span className="block text-[11px] leading-snug text-slate-500 dark:text-slate-400">{p.detalhe}</span>
              {planMonthlyEquivalent(p) && (
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">{planMonthlyEquivalent(p)}</span>
              )}
            </button>
          ))}
        </div>
        {selectedPlan ? (
        <div className="min-w-0 space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          <p><strong className="text-slate-800 dark:text-slate-100">Para quem é:</strong> {plan.paraQuem}</p>
          <p><strong className="text-slate-800 dark:text-slate-100">O que cobre:</strong> {plan.cobre}</p>
          <p><strong className="text-slate-800 dark:text-slate-100">Quando escolher:</strong> {plan.quandoEscolher}</p>
          {plan.id === 'fundador' && (
            <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/30 p-3">
              <p className="font-bold text-slate-800 dark:text-slate-100">Regras do Fundador — leia antes de pagar</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {FOUNDER_RULES.map((rule) => <li key={rule}>{rule}</li>)}
              </ul>
            </div>
          )}
          <details className="min-w-0">
            <summary className="cursor-pointer font-bold text-indigo-600 dark:text-indigo-400">O que está incluído em todos os planos</summary>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {PLAN_INCLUDED.map((item) => <li key={item}>{item}</li>)}
            </ul>
            <p className="mt-1">O que muda entre os planos é o período e o preço, não o acesso. Nenhum plano promete aprovação: quem aprova é o seu estudo, a plataforma organiza o caminho.</p>
          </details>
        </div>
        ) : (
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">Toque num plano para ver o que ele cobre e o QR Pix. A liberação do acesso é só após a confirmação manual do Renan.</p>
        )}

        {selectedPlan && plan.pixLink ? (
          <div className="rounded-2xl border-2 border-indigo-500/60 syn-qr p-4 text-center space-y-2 min-w-0">
            <p className="text-xs font-black tracking-wide text-indigo-700">SYNAPSE · {plan.nome} · {plan.valor}</p>
            <div className="mx-auto w-[200px] max-w-full syn-qr p-2">
              <QRCode value={copiaECola || plan.pixLink} size={184} style={{ width: '100%', height: 'auto' }} />
            </div>
            <p className="text-xs text-slate-700">Recebedor: <strong>{PIX_RECEBEDOR}</strong> · {plan.valor}</p>
            {/* Copia e cola abaixo do QR: pagar neste mesmo telefone,
                sem precisar de outro aparelho para escanear. */}
            <div className="space-y-2 text-left">
              <p className="text-xs font-black tracking-wide text-indigo-700">
                PIX COPIA E COLA · PAGUE NESTE MESMO TELEFONE
              </p>
              {copiaECola ? (
                <>
                  <textarea
                    readOnly
                    rows={3}
                    value={copiaECola}
                    aria-label={`Código Pix copia e cola do plano ${plan.nome}, ${plan.valor}`}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full min-w-0 resize-none break-all rounded-xl border border-indigo-200 bg-white p-2 font-mono text-[11px] leading-relaxed text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button className={`${btnPrimary} w-full`} onClick={() => copy(copiaECola, setPayMsg)}>
                    <Copy className="w-4 h-4" /> Copiar código Pix
                  </button>
                  <p className="text-[11px] text-slate-500">
                    Cole no Pix copia e cola do seu banco e confira recebedor e valor antes de confirmar.
                  </p>
                </>
              ) : pixLoading ? (
                <p className="rounded-xl border border-indigo-200 bg-white p-3 text-xs text-slate-600">
                  Buscando o código Pix deste plano…
                </p>
              ) : pixUnavailable ? (
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  Não consegui obter o copia e cola deste plano agora. Use “Abrir pagamento” abaixo ou tente de novo em instantes.
                </p>
              ) : null}
            </div>
            <p className="text-[11px] text-slate-500 break-all">{plan.pixLink}</p>
            <div className="grid grid-cols-2 gap-2">
              <button className={btnSecondary} onClick={() => copy(plan.pixLink!, setPayMsg)}>
                <Copy className="w-4 h-4" /> Copiar link
              </button>
              <a className={`${btnSecondary} text-center`} href={plan.pixLink} target="_blank" rel="noreferrer">Abrir pagamento</a>
            </div>
            {!SYNAPSE_SALES_OPEN && (
              <p className="rounded-xl bg-amber-50 border border-amber-200 p-2 text-[11px] text-amber-800">
                Abertura oficial da venda é com o domínio próprio do SYNAPSE. Se pagar agora, guarde o
                comprovante: o acesso só é liberado após a confirmação manual do Renan.
              </p>
            )}
          </div>
        ) : selectedPlan ? (
          <p className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3 text-xs text-amber-800 dark:text-amber-200">
            Link Pix deste plano ainda não configurado.
          </p>
        ) : null}

        {selectedPlan && !isGuest && (
          <div className="space-y-2">
            <input className={inputCls} placeholder="Seu nome (quem pagou)" value={nome} onChange={(e) => setNome(e.target.value)} />
            <input className={inputCls} placeholder="Seu e-mail de cadastro" value={email} onChange={(e) => setEmail(e.target.value)} />
            <label className="block text-xs text-slate-600 dark:text-slate-400">
              Comprovante do Pix (imagem ou PDF)
              <input type="file" accept="image/*,application/pdf" className="mt-1 w-full text-xs" onChange={(e) => void onReceiptFile(e.target.files?.[0])} />
            </label>
            {receiptPreview && <img src={receiptPreview} alt="Prévia do comprovante enviado" className="w-full max-w-[260px] mx-auto rounded-xl border border-slate-200" />}
            {comprovante && <p className="text-[11px] text-slate-500 break-all">Arquivo: {comprovante}</p>}
            <div className="grid grid-cols-2 gap-2">
              <input className={inputCls} placeholder={`Valor no comprovante (ex.: ${plan.valor.replace('R$ ', '')})`} value={receiptValor} onChange={(e) => { setReceiptValor(e.target.value); runCheck(e.target.value, receiptRecebedor); }} />
              <input className={inputCls} placeholder="Data/hora do pagamento" value={receiptDataHora} onChange={(e) => setReceiptDataHora(e.target.value)} />
            </div>
            <input className={inputCls} placeholder="Recebedor no comprovante" value={receiptRecebedor} onChange={(e) => { setReceiptRecebedor(e.target.value); runCheck(receiptValor, e.target.value); }} />
            {receiptCheck && (
              <p className={`rounded-xl border p-2 text-[11px] ${receiptCheck.check === 'confere' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : receiptCheck.check === 'diverge' ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                Check do comprovante: <strong>{receiptCheck.check === 'confere' ? 'confere' : receiptCheck.check === 'diverge' ? 'diverge' : 'não deu para ler'}</strong> — {receiptCheck.detalhe} A liberação continua sendo confirmação manual do Renan.
              </p>
            )}
            <button
              className={`${btnPrimary} w-full`}
              disabled={!nome.trim() || !email.trim()}
              onClick={async () => {
                const { valor, result } = runCheck(receiptValor, receiptRecebedor);
                const intent = savePaymentIntent({
                  planId, pagadorNome: nome.trim(), pagadorEmail: email.trim(),
                  comprovanteNome: comprovante.trim() || undefined,
                  valorComprovante: valor, dataHoraComprovante: receiptDataHora.trim() || undefined,
                  recebedorComprovante: receiptRecebedor.trim() || undefined,
                  check: result.check, checkDetalhe: result.detalhe,
                });
                const resumo = `Pagamento Pix para conferência\nPlano: ${plan.nome} (${plan.valor})\nPagador: ${nome.trim()} <${email.trim()}>\nComprovante: ${comprovante || 'não anexado'} (arquivo fica com o aluno)\nValor informado: ${receiptValor || '-'} · Data/hora: ${receiptDataHora || '-'} · Recebedor: ${receiptRecebedor || '-'}\nCheck assistido: ${result.check} — ${result.detalhe}\nRegistro local: ${intent.id}`;
                if (currentUserId) {
                  try {
                    await addDoc(collection(db, 'supportRequests'), {
                      authorId: currentUserId, authorEmail: currentUserEmail || email.trim(),
                      categoria: 'pagamento', contexto: `Plano ${plan.nome}`, mensagem: resumo.slice(0, 3900),
                      status: 'aguardando-confirmacao', createdAt: Date.now(),
                    });
                    setPayMsg('Registrado e enviado para conferência do Renan. Acesso liberado só depois da confirmação manual dele.');
                    return;
                  } catch { /* cai para o registro local honesto abaixo */ }
                }
                void copy(resumo, () => undefined);
                setPayMsg('Registrado neste aparelho e resumo copiado para enviar ao suporte. Guarde o comprovante; liberação só após confirmação manual.');
              }}
            >
              Já paguei, enviar para conferência
            </button>
            <p className="text-[11px] text-slate-500">O arquivo do comprovante não é enviado para serviço externo; vão só os dados conferidos acima. Guarde o comprovante original.</p>
          </div>
        )}
        {payMsg && <p className="text-xs text-emerald-700 dark:text-emerald-300">{payMsg}</p>}
        <details className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
          <summary className="cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-200">Termos e reembolso</summary>
          <div className="mt-2 space-y-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
            <p>Planos: Fundador R$ 19,90 em pagamento único (limite de 5 pessoas, acesso ilimitado enquanto a plataforma existir, pessoal e intransferível) e ciclo de 3 meses R$ 29,90, 6 meses R$ 39,90 e anual R$ 49,90, sempre no total do ciclo. Pagamento somente via Pix, com conferência manual do comprovante antes da liberação do acesso.</p>
            <p>Regras do Fundador: proibido compartilhar conta/login e compartilhar ou revender material ou acesso; respeito nas interações. Quebra de regra gera aviso primeiro e desconexão se repetir ou for grave, como compartilhar login.</p>
            <p>Reembolso: até 7 dias da compra, conforme o Código de Defesa do Consumidor para compra online. Depois desse prazo, a regra proposta é análise caso a caso quando o serviço não tiver sido prestado — texto final aguardando aprovação.</p>
            <p>Privacidade: progresso de estudo é privado do aluno; dados de cadastro e pagamento são usados só para operar a conta e o suporte, conforme a LGPD.</p>
            <p>Suporte: resposta em até 1 dia útil, fora do horário de serviço. Este texto é rascunho e só vale depois de aprovado e publicado com a abertura da venda.</p>
          </div>
        </details>

        {isSuperAdmin && (
          <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Super admin: cota de fundadores</p>
            <p className="text-[11px] text-slate-500">
              Marque só fundadores confirmados manualmente por você. Ao chegar a {FOUNDER_QUOTA_LIMIT}, o card Fundador bloqueia e some o QR/Pix. Controle salvo neste aparelho até existir documento público de configuração no Firestore.
            </p>
            <div className="grid grid-cols-3 gap-2">
              <button className={btnSecondary} onClick={() => setCfg((c) => savePixConfig({ ...c, founderQuota: { ...c.founderQuota, occupied: Math.max(0, founderQuota.occupied - 1) } }))}>− vaga</button>
              <p className="self-center text-center text-sm font-black text-slate-800 dark:text-white">{founderQuota.occupied}/{FOUNDER_QUOTA_LIMIT}</p>
              <button className={btnSecondary} onClick={() => setCfg((c) => savePixConfig({ ...c, founderQuota: { ...c.founderQuota, occupied: Math.min(FOUNDER_QUOTA_LIMIT, founderQuota.occupied + 1) } }))}>+ vaga</button>
            </div>
            <button className={`${btnSecondary} w-full`} onClick={() => setCfg((c) => savePixConfig({ ...c, founderQuota: { ...c.founderQuota, closed: !founderQuota.closed || founderQuota.occupied >= FOUNDER_QUOTA_LIMIT ? !c.founderQuota?.closed : true } }))}>
              {cfg.founderQuota?.closed ? 'Reabrir cota de fundadores' : 'Encerrar cota de fundadores agora'}
            </button>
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
            {serverPayments.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Pagamentos aguardando sua conferência</p>
                {serverPayments.map((pay) => (
                  <div key={pay.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                    <pre className="whitespace-pre-wrap break-words text-[11px] text-slate-600 dark:text-slate-400">{pay.mensagem}</pre>
                    <p className="text-[11px] text-slate-500">Status: {pay.status || 'aguardando-confirmacao'}</p>
                    {pay.status !== 'confirmado-manual' && (
                      <button className={`${btnSecondary} w-full`} onClick={async () => {
                        await updateDoc(doc(db, 'supportRequests', pay.id), { status: 'confirmado-manual' });
                        setServerPayments((list) => list.map((x) => x.id === pay.id ? { ...x, status: 'confirmado-manual' } : x));
                        setPayMsg('Pagamento marcado como confirmado. Libere o acesso do aluno manualmente.');
                      }}>Confirmar conferência (um toque)</button>
                    )}
                  </div>
                ))}
              </div>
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

      )}

      {/* Suporte / comentário do aluno: só cadastrado envia */}
      {mode !== 'plans' && !isGuest && (
      <div className={`${cardCls} syn-support`}>
        <h3 className="font-bold text-slate-800 dark:text-white flex items-center gap-2">
          <LifeBuoy className="w-5 h-5 text-cyan-300" /> Suporte e comentários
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
      {mode !== 'plans' && !isGuest && (
      <div className={`${cardCls} syn-library`}>
        <h3 className="font-bold text-slate-800 dark:text-white flex items-center gap-2">
          <Library className="w-5 h-5 text-cyan-300" /> Biblioteca-base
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
          <ul className="syn-library-list space-y-2">
            {libFiltered.slice(0, 30).map((e) => (
              <li key={e.id} className="syn-library-item min-w-0 rounded-xl border border-slate-200 dark:border-slate-800 p-3">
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