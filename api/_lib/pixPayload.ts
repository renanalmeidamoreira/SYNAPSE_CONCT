/**
 * Pix copia e cola dos planos, extraído no servidor dos links de cobrança
 * Nubank já configurados pelo Renan.
 *
 * Por que no servidor: a página pública de cobrança exibe o QR e o botão
 * "Copiar código do QR Code", mas não o payload em texto. O navegador do
 * aluno não consegue ler essa página (CORS); o servidor lê somente os
 * quatro links da allowlist abaixo, valida o BR Code (CRC16, valor e
 * recebedor do plano) e devolve só o payload necessário para pagar no
 * mesmo telefone. Nenhuma chave Pix fica no código além do que já está
 * dentro do próprio payload de cobrança gerado pelo banco.
 * Pagamento continua sem liberar acesso: liberação é manual do Renan.
 */

export interface PixPlanCharge {
  id: 'fundador' | 'ciclo-3' | 'ciclo-6' | 'ciclo-12';
  valorNumerico: number;
  /** Link de cobrança gerado no banco do Renan (mesmo de commerceSupport). */
  pixLink: string;
}

export const PIX_PLAN_CHARGES: PixPlanCharge[] = [
  {
    id: 'fundador',
    valorNumerico: 19.9,
    pixLink: 'https://nubank.com.br/cobrar/cpy3d/6b270c1c-b292-4f52-8eba-f642ebb77e56',
  },
  {
    id: 'ciclo-3',
    valorNumerico: 29.9,
    pixLink: 'https://nubank.com.br/cobrar/cpy3d/6b27b3a9-d7f5-4d18-8241-8f942bb0eeeb',
  },
  {
    id: 'ciclo-6',
    valorNumerico: 39.9,
    pixLink: 'https://nubank.com.br/cobrar/cpy3d/6b27b3fe-d5c1-4299-ae6f-f1a6574cd138',
  },
  {
    id: 'ciclo-12',
    valorNumerico: 49.9,
    pixLink: 'https://nubank.com.br/cobrar/cpy3d/6b270ccf-7891-4afb-9ad0-cd19124b514e',
  },
];

export const PIX_RECEBEDOR_ESPERADO = 'RENAN DE ALMEIDA MOREIRA';

const norm = (v: string) =>
  v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

/** CRC16-CCITT (polinômio 0x1021, inicial 0xFFFF), padrão do BR Code/Pix. */
export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Lê campos TLV do EMV/BR Code; retorna null se a estrutura quebrar. */
export function parseEmv(payload: string): Map<string, string> | null {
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
 * Valida um payload Pix para o plano: estrutura EMV, GUI do Pix, moeda,
 * país, valor exato, recebedor esperado e CRC16 final.
 */
export function pixPayloadValido(payload: string, charge: PixPlanCharge): boolean {
  const code = payload.trim();
  if (!code.startsWith('000201') || code.length < 80 || code.length > 512) return false;
  const crcInformado = code.slice(-4).toUpperCase();
  if (!/^[0-9A-F]{4}$/.test(crcInformado)) return false;
  if (crc16Ccitt(code.slice(0, -4)) !== crcInformado) return false;
  const fields = parseEmv(code);
  if (!fields) return false;
  if (fields.get('00') !== '01' || fields.get('53') !== '986' || fields.get('58') !== 'BR') return false;
  const merchant = fields.get('26') ? parseEmv(fields.get('26')!) : null;
  if (!merchant || norm(merchant.get('00') || '') !== 'BR.GOV.BCB.PIX') return false;
  if (!merchant.get('01')) return false;
  const valor = Number(fields.get('54'));
  if (!Number.isFinite(valor) || Math.abs(valor - charge.valorNumerico) > 0.005) return false;
  const recebedor = norm(fields.get('59') || '');
  if (!recebedor || !PIX_RECEBEDOR_ESPERADO.startsWith(recebedor)) return false;
  return true;
}

/** Desfaz escapes comuns de HTML/JSON para achar o payload no fonte. */
function decodePageSource(html: string): string {
  return html
    .replace(/\\u0026/gi, '&')
    .replace(/\\u0040/gi, '@')
    .replace(/\\\//g, '/')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0*64;/g, '@');
}

/**
 * Extrai o primeiro payload Pix válido para o plano de um HTML/texto.
 * Aceita o código solto ou dentro de JSON escapado da página de cobrança.
 */
export function extractPixPayload(html: string, charge: PixPlanCharge): string | null {
  const source = decodePageSource(html);
  const candidates = source.match(/000201[0-9A-Za-z@.\-_+/=:* ]*?6304[0-9A-Fa-f]{4}/g) || [];
  for (const raw of candidates) {
    // Espaços fazem parte dos campos nome/cidade do BR Code: não remover.
    const candidate = raw.trim();
    if (pixPayloadValido(candidate, charge)) return candidate;
  }
  return null;
}

const cache = new Map<string, { payload: string; fetchedAt: number }>();
const CACHE_MS = 6 * 60 * 60 * 1000;

/**
 * Busca o copia e cola do plano no link Nubank configurado.
 * Allowlist fechada: só os quatro links acima, redirect só dentro do
 * nubank.com.br. Retorna null (sem inventar código) se a página mudar
 * ou o payload não validar para valor/recebedor do plano.
 */
export async function fetchPixPayload(charge: PixPlanCharge): Promise<string | null> {
  const cached = cache.get(charge.id);
  if (cached && Date.now() - cached.fetchedAt < CACHE_MS) return cached.payload;

  let current = charge.pixLink;
  for (let hop = 0; hop <= 3; hop++) {
    let response: Response;
    try {
      response = await fetch(current, {
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
        headers: {
          'User-Agent': 'SYNAPSE/1.0 (codigo Pix do plano solicitado pelo aluno)',
          Accept: 'text/html,application/xhtml+xml;q=0.9',
        },
      });
    } catch {
      return cached?.payload ?? null;
    }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      if (!location || hop === 3) return cached?.payload ?? null;
      const next = new URL(location, current);
      if (next.protocol !== 'https:' || next.hostname !== 'nubank.com.br') return cached?.payload ?? null;
      current = next.toString();
      continue;
    }
    if (!response.ok || !response.body) return cached?.payload ?? null;
    const chunks: Uint8Array[] = [];
    let received = 0;
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      received += value.byteLength;
      if (received > 2_000_000) {
        await reader.cancel().catch(() => undefined);
        break;
      }
      chunks.push(value);
    }
    const html = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
    const payload = extractPixPayload(html, charge);
    if (payload) {
      cache.set(charge.id, { payload, fetchedAt: Date.now() });
      return payload;
    }
    return cached?.payload ?? null;
  }
  return cached?.payload ?? null;
}
