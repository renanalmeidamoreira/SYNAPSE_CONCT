/**
 * Pix, suporte e biblioteca-base (19/12/2026) — estado honesto.
 *
 * Nenhuma chave Pix, QR ou recebedor vem no código: Renan ainda não
 * escolheu qual Pix usar, e chave é dado dele. O super admin configura
 * no aparelho (imagem do QR gerada no banco dele + copia-e-cola) e só
 * então a tela de pagamento mostra o código. Pagamento NUNCA libera
 * acesso sozinho: a intenção fica "aguardando confirmação" até Renan
 * conferir o comprovante e confirmar manualmente.
 *
 * Suporte/comentário: ainda não há coleção/regra publicada nem envio
 * automático de e-mail/WhatsApp (WhatsApp não está conectado). O
 * registro fica neste aparelho, com resumo copiável e, se o e-mail de
 * suporte estiver configurado, rascunho mailto — nada finge envio.
 *
 * Biblioteca-base: catálogo de METADADOS no SYNAPSE referenciando
 * arquivo externo (Drive do Renan). Arquivo não é movido nem copiado
 * para o Firestore; permissão de pasta não é alterada aqui.
 */
import { buildLibrarySeed } from './librarySeed';

export interface SynapsePlan {
  id: 'fundador' | 'ciclo-3' | 'ciclo-6' | 'ciclo-12';
  nome: string;
  valor: string;
  valorNumerico: number;
  detalhe: string;
  /** Para quem o plano faz sentido, em linguagem do aluno. */
  paraQuem: string;
  /** O que o período cobre, sem prometer período não definido. */
  cobre: string;
  /** Quando escolher este plano em vez dos outros. */
  quandoEscolher: string;
  /** Meses do ciclo; Fundador é ilimitado (decisão 20/12/2026), sem meses. */
  meses?: number;
  /** Link de cobrança Pix gerado no banco do Renan (valor fixo do plano). */
  /** Ausente enquanto Renan não gerar o link daquele valor no banco dele. */
  pixLink?: string;
}

/**
 * Venda FECHADA até o domínio próprio (decisão de Renan: comercializar só
 * depois do domínio). Os links Pix já estão configurados por plano para
 * teste do super admin, mas a tela do aluno mantém "pagamento ainda não
 * aberto" e nenhum pagamento é aceito enquanto isto for false.
 */
export const SYNAPSE_SALES_OPEN = false;

/** Preços ajustados por Renan em 20/12/2026: 3 meses R$ 29,90; 6 meses R$ 39,90; anual R$ 49,90. */
export const SYNAPSE_PLANS: SynapsePlan[] = [
  {
    id: 'fundador', nome: 'Fundador', valor: 'R$ 19,90', valorNumerico: 19.9,
    detalhe: 'Pagamento único, limite de 5 pessoas. Acesso ilimitado enquanto a plataforma existir.',
    paraQuem: 'Turma inicial limitada a 5 pessoas, que testa, estuda de verdade e ajuda a divulgar o SYNAPSE — divulgação como convite, não obrigação. Acesso pessoal e intransferível enquanto a plataforma existir.',
    cobre: 'Pagamento único de R$ 19,90 e acesso completo ilimitado enquanto a plataforma existir, sem renovação. Acesso pessoal e intransferível, nas regras do Fundador abaixo.',
    quandoEscolher: 'Escolha se quer ser um dos 5 fundadores, com o privilégio do acesso ilimitado, sabendo que a plataforma ainda ganha os próximos conteúdos.',
    pixLink: 'https://nubank.com.br/cobrar/cpy3d/6b270c1c-b292-4f52-8eba-f642ebb77e56',
  },
  {
    id: 'ciclo-3', nome: 'Ciclo 3 meses', valor: 'R$ 29,90', valorNumerico: 29.9, meses: 3,
    detalhe: 'Valor total de todo o ciclo, não é mensalidade.',
    paraQuem: 'Para quem está na reta final, com edital próximo ou prova no horizonte, ou quer testar com compromisso curto.',
    cobre: '3 meses de acesso completo para fechar o conteúdo da estação, fazer simulados e revisar os erros sem pressa de mensalidade.',
    quandoEscolher: 'Escolha se seu prazo de preparação é curto ou se quer conhecer o SYNAPSE antes de um ciclo maior.',
    pixLink: 'https://nubank.com.br/cobrar/cpy3d/6b27b3a9-d7f5-4d18-8241-8f942bb0eeeb',
  },
  {
    id: 'ciclo-6', nome: 'Ciclo 6 meses', valor: 'R$ 39,90', valorNumerico: 39.9, meses: 6,
    detalhe: 'Valor total de todo o ciclo, não é mensalidade.',
    paraQuem: 'Para quem quer um ciclo completo de preparação, com tempo de aprender, revisar e medir a evolução.',
    cobre: '6 meses de acesso completo: dá para percorrer as disciplinas, repetir simulados e usar a repetição espaçada dos flashcards até fixar.',
    quandoEscolher: 'Escolha se o concurso ainda não tem data fechada, mas você já quer estudar com constância por um semestre.',
    pixLink: 'https://nubank.com.br/cobrar/cpy3d/6b27b3fe-d5c1-4299-ae6f-f1a6574cd138',
  },
  {
    id: 'ciclo-12', nome: 'Ciclo anual', valor: 'R$ 49,90', valorNumerico: 49.9, meses: 12,
    detalhe: 'Valor total de todo o ciclo, não é mensalidade.',
    paraQuem: 'Para quem está construindo base para concurso sem data fechada e quer o menor custo por mês.',
    cobre: '12 meses de acesso completo para estudar no seu ritmo, atravessar mais de um ciclo de revisão e acompanhar editais que forem saindo.',
    quandoEscolher: 'Escolha se sua preparação é de longo prazo e você não quer se preocupar com renovação no meio do caminho.',
    pixLink: 'https://nubank.com.br/cobrar/cpy3d/6b270ccf-7891-4afb-9ad0-cd19124b514e',
  },
];

/** Regras do Fundador (decisão de Renan em 20/12/2026), lidas antes de pagar. */
export const FOUNDER_RULES = [
  'Acesso pessoal e intransferível, só para a conta do fundador.',
  'Proibido compartilhar conta/login e compartilhar ou revender material ou acesso.',
  'Respeito nas interações com outros alunos e com o suporte.',
  'Quebra de regra gera aviso primeiro; se repetir ou for grave (ex.: compartilhar login), o acesso pode ser desconectado.',
];

/** O que NÃO muda entre os planos — só o que já existe de verdade hoje. */
export const PLAN_INCLUDED = [
  'Acesso às estações de estudo do seu plano',
  'Simulado com resultado comentado depois do envio',
  'Flashcards com repetição espaçada',
  'Plano de estudos pela sua rotina',
  'Mapa Mental da estação',
  'Suporte com resposta em até 1 dia útil',
];

/** Custo por mês equivalente, calculado do valor real do ciclo. */
export function planMonthlyEquivalent(plan: SynapsePlan): string | null {
  if (!plan.meses) return null;
  return `equivale a R$ ${(plan.valorNumerico / plan.meses).toFixed(2).replace('.', ',')} por mês`;
}

export const FOUNDER_QUOTA_LIMIT = 5;

export interface FounderQuotaConfig {
  /** Vagas fundadoras confirmadas manualmente por Renan (0 a 5). */
  occupied?: number;
  /** Encerramento manual da cota, mesmo antes de marcar todas as vagas. */
  closed?: boolean;
}

export interface PixConfig {
  /** Chave Pix de recebimento, configurada pelo super admin (nunca no código). */
  chavePix?: string;
  /** Cidade do recebedor como consta no banco (campo obrigatório do BR Code). */
  cidadeRecebedor?: string;
  /** Imagem do QR gerada no banco do Renan (data URL, só neste aparelho). */
  qrImageDataUrl?: string;
  /** Código Pix copia-e-cola gerado no banco do Renan. */
  copiaECola?: string;
  /** Nome do recebedor como aparece no banco, para o aluno conferir. */
  recebedor?: string;
  /** E-mail de suporte configurado pelo super admin. */
  supportEmail?: string;
  founderQuota?: FounderQuotaConfig;
}

export const PIX_RECEBEDOR = 'Renan de Almeida Moreira';

export type ReceiptCheck = 'confere' | 'diverge' | 'nao-deu-para-ler';

export interface PaymentIntent {
  id: string;
  planId: SynapsePlan['id'];
  pagadorNome: string;
  pagadorEmail: string;
  comprovanteNome?: string;
  /** Dados lidos/informados do comprovante, para conferência assistida. */
  valorComprovante?: number;
  dataHoraComprovante?: string;
  recebedorComprovante?: string;
  check?: ReceiptCheck;
  checkDetalhe?: string;
  observacao?: string;
  status: 'aguardando-confirmacao';
  createdAt: number;
}

const norm = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Conferência ASSISTIDA do comprovante: compara valor e recebedor
 * informados/lidos com o plano. Nunca libera acesso sozinha —
 * comprovante pode ser editado; a liberação é confirmação do Renan.
 */
export function checkReceipt(
  plan: SynapsePlan,
  input: { valor?: number; recebedor?: string }
): { check: ReceiptCheck; detalhe: string } {
  const motivos: string[] = [];
  let lido = false;
  if (typeof input.valor === 'number' && Number.isFinite(input.valor)) {
    lido = true;
    if (Math.abs(input.valor - plan.valorNumerico) > 0.005)
      motivos.push(`valor R$ ${input.valor.toFixed(2).replace('.', ',')} difere do plano ${plan.valor}`);
  }
  if (input.recebedor?.trim()) {
    lido = true;
    if (!norm(input.recebedor).includes(norm(PIX_RECEBEDOR)))
      motivos.push(`recebedor "${input.recebedor.trim()}" difere de ${PIX_RECEBEDOR}`);
  }
  if (!lido) return { check: 'nao-deu-para-ler', detalhe: 'Não deu para ler valor/recebedor do comprovante; conferir na imagem.' };
  if (motivos.length) return { check: 'diverge', detalhe: motivos.join('; ') };
  return { check: 'confere', detalhe: `Valor e recebedor conferem com ${plan.nome} (${plan.valor}).` };
}

export interface SupportRequest {
  id: string;
  categoria: 'duvida' | 'erro-material' | 'erro-questao' | 'pagamento' | 'outro';
  contexto?: string;
  mensagem: string;
  status: 'preparada';
  createdAt: number;
}

export interface LibraryEntry {
  id: string;
  titulo: string;
  disciplina: string;
  nivel?: string;
  /** Link externo do arquivo (Drive do Renan ou fonte oficial). */
  urlExterna: string;
  origemLicenca: string;
  /** Procedência do registro no catálogo (semeado x catalogado à mão). */
  fonte?: 'drive' | 'youtube' | 'original' | 'manual';
  /** Estação/material de onde o registro foi derivado, quando houver. */
  stationId?: string;
  materialId?: string;
  createdAt: number;
}

const PIX_KEY = 'synapse_pix_config';
const PAY_KEY = 'synapse_payment_intents';
const SUP_KEY = 'synapse_support_requests';
const LIB_KEY = 'synapse_library_catalog';
const LIB_HIDDEN_KEY = 'synapse_library_hidden_seed_ids';

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const loadPixConfig = (): PixConfig => load<PixConfig>(PIX_KEY, {});
export function savePixConfig(cfg: PixConfig): PixConfig {
  localStorage.setItem(PIX_KEY, JSON.stringify(cfg));
  return cfg;
}
export function founderQuotaState(cfg: PixConfig) {
  const occupied = Math.min(FOUNDER_QUOTA_LIMIT, Math.max(0, Math.floor(cfg.founderQuota?.occupied || 0)));
  const closed = Boolean(cfg.founderQuota?.closed) || occupied >= FOUNDER_QUOTA_LIMIT;
  return { occupied, remaining: FOUNDER_QUOTA_LIMIT - occupied, closed };
}

export const pixConfigured = (cfg: PixConfig) =>
  Boolean(cfg.qrImageDataUrl || cfg.copiaECola || (cfg.chavePix && cfg.recebedor && cfg.cidadeRecebedor));

/** Remove acentos e limita ao tamanho do campo EMV/BR Code. */
function emvText(value: string, max: number): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim().slice(0, max);
}
function emv(id: string, value: string): string {
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
}
/** CRC16-CCITT (polinômio 0x1021, inicial 0xFFFF), padrão do BR Code/Pix. */
export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
/**
 * Gera o Pix copia-e-cola estático (BR Code) de um plano, com valor fixo.
 * Só gera com chave + nome + cidade confirmados pelo super admin;
 * nome/cidade nunca são inventados aqui.
 */
export function buildPixPayload(cfg: PixConfig, plan: SynapsePlan): string | null {
  if (!cfg.chavePix?.trim() || !cfg.recebedor?.trim() || !cfg.cidadeRecebedor?.trim()) return null;
  const merchantAccount = emv('00', 'br.gov.bcb.pix') + emv('01', cfg.chavePix.trim());
  const txid = `SYNAPSE${plan.id.replace(/-/g, '').toUpperCase()}`.slice(0, 25);
  const body =
    emv('00', '01') +
    emv('26', merchantAccount) +
    emv('52', '0000') +
    emv('53', '986') +
    emv('54', plan.valorNumerico.toFixed(2)) +
    emv('58', 'BR') +
    emv('59', emvText(cfg.recebedor, 25)) +
    emv('60', emvText(cfg.cidadeRecebedor, 15)) +
    emv('62', emv('05', txid)) +
    '6304';
  return body + crc16Ccitt(body);
}

/** Lê campos TLV do EMV/BR Code; null se a estrutura quebrar. */
function parseEmv(payload: string): Map<string, string> | null {
  const fields = new Map<string, string>();
  let i = 0;
  while (i < payload.length) {
    if (i + 4 > payload.length) return null;
    const id = payload.slice(i, i + 2);
    const len = Number(payload.slice(i + 2, i + 4));
    if (!/^\d{2}$/.test(id) || !Number.isInteger(len) || len < 0) return null;
    const value = payload.slice(i + 4, i + 4 + len);
    if (value.length !== len) return null;
    fields.set(id, value);
    i += 4 + len;
  }
  return i === payload.length ? fields : null;
}

/**
 * Confere se um copia e cola pertence mesmo a este plano: CRC16, valor
 * exato e recebedor esperado. Evita mostrar código de outro valor quando
 * o aluno troca de plano. Não libera acesso; liberação é manual.
 */
export function pixPayloadMatchesPlan(payload: string, plan: SynapsePlan): boolean {
  const code = payload.trim();
  if (!code.startsWith('000201') || code.length < 80 || code.length > 512) return false;
  const crc = code.slice(-4).toUpperCase();
  if (!/^[0-9A-F]{4}$/.test(crc) || crc16Ccitt(code.slice(0, -4)) !== crc) return false;
  const fields = parseEmv(code);
  if (!fields || fields.get('00') !== '01' || fields.get('53') !== '986' || fields.get('58') !== 'BR') return false;
  const merchant = fields.get('26') ? parseEmv(fields.get('26')!) : null;
  if (!merchant || norm(merchant.get('00') || '') !== 'br.gov.bcb.pix' || !merchant.get('01')) return false;
  const valor = Number(fields.get('54'));
  if (!Number.isFinite(valor) || Math.abs(valor - plan.valorNumerico) > 0.005) return false;
  const recebedor = norm(fields.get('59') || '');
  return Boolean(recebedor) && norm(PIX_RECEBEDOR).startsWith(recebedor);
}

export const loadPaymentIntents = (): PaymentIntent[] => load<PaymentIntent[]>(PAY_KEY, []);
export function savePaymentIntent(
  input: Omit<PaymentIntent, 'id' | 'status' | 'createdAt'>
): PaymentIntent {
  const intent: PaymentIntent = {
    ...input,
    id: `pagamento-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    status: 'aguardando-confirmacao',
    createdAt: Date.now(),
  };
  localStorage.setItem(PAY_KEY, JSON.stringify([intent, ...loadPaymentIntents()]));
  return intent;
}

export const loadSupportRequests = (): SupportRequest[] => load<SupportRequest[]>(SUP_KEY, []);
export function saveSupportRequest(
  input: Omit<SupportRequest, 'id' | 'status' | 'createdAt'>
): SupportRequest {
  const req: SupportRequest = {
    ...input,
    id: `suporte-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    status: 'preparada',
    createdAt: Date.now(),
  };
  localStorage.setItem(SUP_KEY, JSON.stringify([req, ...loadSupportRequests()]));
  return req;
}

/**
 * Catálogo exibido = biblioteca-base semeada dos materiais reais já
 * cadastrados (librarySeed.ts) + registros catalogados à mão pelo
 * super admin neste aparelho, menos os semeados que ele ocultou.
 * Limite: ainda não é coleção no servidor — `library/{id}` + regra
 * aguardam aprovação de Renan para publicar.
 */
export function loadLibraryCatalog(): LibraryEntry[] {
  const hidden = new Set(load<string[]>(LIB_HIDDEN_KEY, []));
  const manual = load<LibraryEntry[]>(LIB_KEY, []);
  const seed = buildLibrarySeed().filter((e) => !hidden.has(e.id));
  const manualIds = new Set(manual.map((e) => e.id));
  return [...manual, ...seed.filter((e) => !manualIds.has(e.id))];
}
export function saveLibraryEntry(
  input: Omit<LibraryEntry, 'id' | 'createdAt'>
): LibraryEntry[] {
  const entry: LibraryEntry = {
    ...input,
    fonte: input.fonte || 'manual',
    id: `biblioteca-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
  };
  const manual = [entry, ...load<LibraryEntry[]>(LIB_KEY, [])];
  localStorage.setItem(LIB_KEY, JSON.stringify(manual));
  return loadLibraryCatalog();
}
export function deleteLibraryEntry(id: string): LibraryEntry[] {
  if (id.startsWith('biblioteca-seed-')) {
    const hidden = load<string[]>(LIB_HIDDEN_KEY, []);
    localStorage.setItem(LIB_HIDDEN_KEY, JSON.stringify([...new Set([...hidden, id])]));
  } else {
    const manual = load<LibraryEntry[]>(LIB_KEY, []).filter((e) => e.id !== id);
    localStorage.setItem(LIB_KEY, JSON.stringify(manual));
  }
  return loadLibraryCatalog();
}
