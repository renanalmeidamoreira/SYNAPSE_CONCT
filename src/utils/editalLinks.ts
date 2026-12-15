/**
 * Links de edital do Radar — sem proxy e sem inventar fonte oficial.
 *
 * "Baixar edital" só aparece quando há URL direta de PDF em domínio
 * oficial reconhecível (órgão público ou banca organizadora conhecida).
 * Agregador (Concursos no Brasil, PCI, Qconcursos etc.) serve para
 * descobrir o concurso, nunca é apresentado como edital oficial.
 */

const AGGREGATOR_HOSTS = [
  'concursosnobrasil.com',
  'pciconcursos.com.br',
  'qconcursos.com',
  'grancursosonline.com.br',
  'estrategiaconcursos.com.br',
  'direcaoconcursos.com.br',
  'folha.qconcursos.com',
  'tecconcursos.com.br',
  'aprovaconcursos.com.br',
  'acheconcursos.com.br',
  'concursos.com.br',
  'editalconcursosbrasil.com.br',
];

/** Bancas organizadoras com domínio próprio conhecido. */
const BANCA_HOSTS = [
  'fgv.br',
  'cebraspe.org.br',
  'cesgranrio.org.br',
  'vunesp.com.br',
  'fcc.org.br',
  'ibgpconcursos.com.br',
  'msconcursos.com.br',
  'idecan.org.br',
  'fundepconcursos.com.br',
  'consulplan.net',
  'aocp.com.br',
  'institutoaocp.org.br',
  'quadrix.org.br',
  'iades.com.br',
];

const OFFICIAL_SUFFIXES = [
  '.gov.br',
  '.leg.br',
  '.jus.br',
  '.mp.br',
  '.def.br',
  '.edu.br',
  '.mil.br',
];

function hostOf(rawUrl: string | undefined | null): string | null {
  if (!rawUrl) return null;
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

export function isAggregatorUrl(rawUrl: string | undefined | null): boolean {
  const host = hostOf(rawUrl);
  if (!host) return false;
  return AGGREGATOR_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

/**
 * Domínio oficial reconhecível: órgão público brasileiro ou banca
 * conhecida. Conservador de propósito — domínio desconhecido não vira
 * "oficial" só porque a coleta disse que é.
 */
export function isLikelyOfficialUrl(rawUrl: string | undefined | null): boolean {
  const host = hostOf(rawUrl);
  if (!host || isAggregatorUrl(rawUrl)) return false;
  if (OFFICIAL_SUFFIXES.some((s) => host === s.slice(1) || host.endsWith(s))) return true;
  return BANCA_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

export function isPdfUrl(rawUrl: string | undefined | null): boolean {
  if (!rawUrl) return false;
  try {
    const u = new URL(rawUrl.trim());
    return /\.pdf$/i.test(u.pathname);
  } catch {
    return false;
  }
}

export interface EditalLinkFields {
  linkOficial?: string;
  linkEditalPdf?: string | null;
}

/**
 * URL de download direto do edital, ou null.
 * Só PDF direto em domínio oficial reconhecível; sem proxy do SYNAPSE:
 * o navegador baixa direto da fonte oficial.
 */
export function getEditalDownloadUrl(item: EditalLinkFields): string | null {
  const candidates = [item.linkEditalPdf, item.linkOficial];
  for (const candidate of candidates) {
    if (candidate && isPdfUrl(candidate) && isLikelyOfficialUrl(candidate)) {
      return candidate.trim();
    }
  }
  return null;
}
