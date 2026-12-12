/**
 * Mídia do SYNAPSE — Fase 0.
 * Regra: o SYNAPSE organiza e abre; quem autentica/entrega é o provedor.
 * - Iframe só de provedor permitido (YouTube embed, Drive preview, Vimeo,
 *   Kaltura/Focus autorizado por Entry ID validado).
 * - Qualquer outra URL abre por link direto em janela acoplada (window.open),
 *   nunca embutida por intermediário na origem do SYNAPSE.
 */

export function isHttpUrl(rawUrl: string | undefined | null): boolean {
  if (!rawUrl) return false;
  try {
    const u = new URL(rawUrl.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Entry ID Kaltura/Focus válido: ex. "1_abc12345". */
export function isValidFocusEntryId(entryId: string | undefined | null): boolean {
  return !!entryId && /^[0-9]+_[A-Za-z0-9]+$/.test(entryId.trim());
}

export function isValidPartnerId(partnerId: string | undefined | null): boolean {
  return !!partnerId && /^[0-9]+$/.test(partnerId.trim());
}

/**
 * Extrai o Entry ID de: ID puro, URL com entry_id=..., ou caminho /entry/...
 * Retorna null se não houver Entry ID válido (não inventa).
 */
export function extractFocusEntryId(input: string | undefined | null): string | null {
  if (!input) return null;
  const u = input.trim();
  if (isValidFocusEntryId(u)) return u;
  const match =
    u.match(/entry_id[=/]([0-9]+_[A-Za-z0-9]+)/i) || u.match(/\/entry\/([0-9]+_[A-Za-z0-9]+)/i);
  return match && isValidFocusEntryId(match[1]) ? match[1] : null;
}

export function buildKalturaEmbedUrl(
  entryId: string | undefined | null,
  partnerId: string | undefined | null = '2608811'
): string | null {
  if (!isValidFocusEntryId(entryId) || !isValidPartnerId(partnerId)) return null;
  return (
    `https://cdnapisec.kaltura.com/index.php/extwidget/preview/partner_id/${partnerId!.trim()}` +
    `/entry_id/${entryId!.trim()}/embed/dynamic`
  );
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{6,20}$/;
const DRIVE_ID = /^[A-Za-z0-9_-]{10,}$/;

/**
 * Converte URL conhecida em embed oficial do provedor.
 * Retorna null para qualquer outra coisa (abrir em janela acoplada).
 */
export function extractEmbedUrl(
  rawUrl: string | undefined | null,
  defaultPartnerId = '2608811'
): string | null {
  if (!rawUrl) return null;
  const u = rawUrl.trim();
  if (!u) return null;

  // Entry ID puro do Focus/Kaltura
  const bareEntry = extractFocusEntryId(u);
  if (bareEntry && !isHttpUrl(u)) {
    return buildKalturaEmbedUrl(bareEntry, defaultPartnerId);
  }
  if (!isHttpUrl(u)) return null;

  let parsed: URL;
  try {
    parsed = new URL(u);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

  // YouTube (watch, shorts, youtu.be, embed)
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    let id: string | null = null;
    if (parsed.pathname === '/watch') id = parsed.searchParams.get('v');
    else if (parsed.pathname.startsWith('/shorts/')) id = parsed.pathname.split('/')[2] || null;
    else if (parsed.pathname.startsWith('/embed/')) id = parsed.pathname.split('/')[2] || null;
    if (id && YOUTUBE_ID.test(id)) return `https://www.youtube-nocookie.com/embed/${id}?rel=0`;
    return null;
  }
  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/')[1] || null;
    if (id && YOUTUBE_ID.test(id)) return `https://www.youtube-nocookie.com/embed/${id}?rel=0`;
    return null;
  }

  // Google Drive: só preview oficial de arquivo
  if (host === 'drive.google.com') {
    const fileMatch = parsed.pathname.match(/\/file\/d\/([A-Za-z0-9_-]+)/);
    if (fileMatch && DRIVE_ID.test(fileMatch[1])) {
      return `https://drive.google.com/file/d/${fileMatch[1]}/preview`;
    }
    const openId = parsed.searchParams.get('id');
    if (parsed.pathname === '/open' && openId && DRIVE_ID.test(openId)) {
      return `https://drive.google.com/file/d/${openId}/preview`;
    }
    return null;
  }

  // Google Docs/Sheets/Slides: só preview oficial
  if (host === 'docs.google.com') {
    const docMatch = parsed.pathname.match(/\/(document|spreadsheets|presentation)\/d\/([A-Za-z0-9_-]+)/);
    if (docMatch && DRIVE_ID.test(docMatch[2])) {
      return `https://docs.google.com/${docMatch[1]}/d/${docMatch[2]}/preview`;
    }
    return null;
  }

  // Vimeo player oficial
  if (host === 'vimeo.com') {
    const vm = parsed.pathname.match(/^\/(\d+)/);
    if (vm) return `https://player.vimeo.com/video/${vm[1]}`;
    return null;
  }
  if (host === 'player.vimeo.com' && /^\/video\/\d+/.test(parsed.pathname)) {
    return `https://player.vimeo.com${parsed.pathname}`;
  }

  // Kaltura/Focus: entry_id na URL vira embed oficial validado
  const entryId = extractFocusEntryId(u);
  if (entryId) {
    const partnerFromUrl = u.match(/partner_id[=/]([0-9]+)/i)?.[1];
    return buildKalturaEmbedUrl(entryId, partnerFromUrl || defaultPartnerId);
  }

  return null;
}

/** Provedor do embed (para sandbox mínimo no iframe), ou null se não permitido. */
export function embedProvider(embedUrl: string | null | undefined): 'youtube' | 'drive' | 'vimeo' | 'kaltura' | null {
  if (!embedUrl || !isHttpUrl(embedUrl)) return null;
  const host = new URL(embedUrl).hostname.toLowerCase();
  if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) return 'youtube';
  if (host === 'drive.google.com' || host === 'docs.google.com') return 'drive';
  if (host === 'player.vimeo.com') return 'vimeo';
  if (host === 'cdnapisec.kaltura.com') return 'kaltura';
  return null;
}

/** Sandbox mínimo por provedor, sem quebrar o embed oficial. */
export function embedSandbox(embedUrl: string | null | undefined): string {
  switch (embedProvider(embedUrl)) {
    case 'youtube':
      return 'allow-scripts allow-same-origin allow-presentation allow-popups';
    case 'drive':
      return 'allow-scripts allow-same-origin allow-popups allow-forms';
    case 'vimeo':
    case 'kaltura':
      return 'allow-scripts allow-same-origin allow-presentation allow-popups';
    default:
      return 'allow-scripts';
  }
}

export function isKnownFrameBlockedUrl(rawUrl: string | undefined | null): boolean {
  if (!rawUrl) return false;
  // Sem embed oficial conhecido = não embutir; abrir em janela acoplada.
  return extractEmbedUrl(rawUrl) === null;
}

export function formatEmbeddableUrl(rawUrl: string): {
  formattedUrl: string;
  isDirectlyEmbeddable: boolean;
  domainName: string;
  isGoogleDriveFullApp?: boolean;
} {
  let urlStr = (rawUrl || '').trim();
  if (urlStr && !urlStr.startsWith('http://') && !urlStr.startsWith('https://')) {
    urlStr = `https://${urlStr}`;
  }

  let domainName = '';
  try {
    domainName = new URL(urlStr).hostname.toLowerCase().replace('www.', '');
  } catch {
    return { formattedUrl: urlStr, isDirectlyEmbeddable: false, domainName: urlStr };
  }

  const embed = extractEmbedUrl(urlStr);
  if (embed) {
    return { formattedUrl: embed, isDirectlyEmbeddable: true, domainName };
  }

  const isDriveFullApp =
    domainName === 'drive.google.com' && !urlStr.includes('/preview');
  return {
    formattedUrl: urlStr,
    isDirectlyEmbeddable: false,
    domainName: isDriveFullApp ? 'Google Drive' : domainName,
    isGoogleDriveFullApp: isDriveFullApp || undefined,
  };
}

let coupledWindowRef: Window | null = null;

export function supportsDocumentPiP(): boolean {
  return typeof window !== 'undefined' && 'documentPictureInPicture' in window;
}

export function calculateDockingPosition() {
  const availW = typeof window !== 'undefined' && window.screen ? window.screen.availWidth : 1920;
  const availH = typeof window !== 'undefined' && window.screen ? window.screen.availHeight : 1080;

  const winX = typeof window !== 'undefined' && window.screenX !== undefined ? window.screenX : 0;
  const winY = typeof window !== 'undefined' && window.screenY !== undefined ? window.screenY : 0;
  const winW = typeof window !== 'undefined' ? (window.outerWidth || window.innerWidth || 1024) : 1024;
  const winH = typeof window !== 'undefined' ? (window.outerHeight || window.innerHeight || 768) : 768;

  if (winW >= availW * 0.75) {
    const targetW = Math.max(500, Math.floor(availW * 0.5));
    const targetLeft = Math.max(0, availW - targetW);
    return {
      left: Math.round(targetLeft),
      top: 0,
      width: Math.round(targetW),
      height: Math.round(availH),
    };
  }

  const targetW = Math.max(520, Math.min(850, Math.floor(availW * 0.48)));
  const targetH = Math.max(550, winH);
  const targetTop = Math.max(0, winY);
  let targetLeft = winX + winW;
  if (targetLeft + targetW > availW) {
    targetLeft = winX - targetW;
  }
  if (targetLeft < 0) {
    targetLeft = Math.max(0, availW - targetW);
  }

  return {
    left: Math.round(targetLeft),
    top: Math.round(targetTop),
    width: Math.round(targetW),
    height: Math.round(targetH),
  };
}

export async function openFloatingNotebookWindow(options?: {
  title?: string;
  width?: number;
  height?: number;
}): Promise<{ win: Window; isPiP: boolean } | null> {
  if (typeof window === 'undefined') return null;

  const w = options?.width || 440;
  const h = options?.height || 620;
  const title = options?.title || 'Caderno de Anotações';

  if (supportsDocumentPiP()) {
    try {
      const pipWindow = await (window as any).documentPictureInPicture.requestWindow({
        width: w,
        height: h,
      });

      if (pipWindow) {
        document.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
          pipWindow.document.head.appendChild(node.cloneNode(true));
        });

        pipWindow.document.title = `📌 ${title} - SYNAPSE`;
        pipWindow.document.body.className = 'bg-slate-950 text-slate-100 antialiased h-screen overflow-hidden';
        pipWindow.document.body.style.margin = '0';
        pipWindow.document.body.style.padding = '0';
        pipWindow.document.body.style.backgroundColor = '#020617';

        return { win: pipWindow, isPiP: true };
      }
    } catch (err) {
      console.warn('[FloatingNotebook] Document PiP failed or declined, falling back to popup:', err);
    }
  }

  try {
    const availW = window.screen ? window.screen.availWidth : 1920;
    const availH = window.screen ? window.screen.availHeight : 1080;
    const left = Math.max(10, availW - w - 20);
    const top = Math.max(10, Math.floor((availH - h) / 2));
    const features = `popup=yes,width=${w},height=${h},left=${left},top=${top}`;

    const popWin = window.open('', 'synapse_floating_notebook', features);
    if (popWin) {
      document.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
        popWin.document.head.appendChild(node.cloneNode(true));
      });
      popWin.document.title = `📝 ${title} - SYNAPSE`;
      popWin.document.body.className = 'bg-slate-950 text-slate-100 antialiased h-screen overflow-hidden';
      popWin.document.body.style.margin = '0';
      popWin.document.body.style.padding = '0';
      popWin.document.body.style.backgroundColor = '#020617';
      popWin.focus();
      return { win: popWin, isPiP: false };
    }
  } catch (err) {
    console.error('[FloatingNotebook] Failed to open popup fallback:', err);
  }

  return null;
}

/**
 * Abre a fonte (Drive/Focus/site) por link direto em janela acoplada.
 * Só http/https. Retorna false se a URL é inválida ou o navegador bloqueou.
 */
export function openCoupledWindow(url: string): boolean {
  if (!isHttpUrl(url)) return false;

  const pos = calculateDockingPosition();
  const features = `popup=yes,width=${pos.width},height=${pos.height},left=${pos.left},top=${pos.top}`;

  if (coupledWindowRef && !coupledWindowRef.closed) {
    try {
      coupledWindowRef.location.href = url;
      coupledWindowRef.moveTo(pos.left, pos.top);
      coupledWindowRef.resizeTo(pos.width, pos.height);
      coupledWindowRef.focus();
      return true;
    } catch (e) {
      console.warn('[CoupledWindow] Re-opening window:', e);
    }
  }

  try {
    coupledWindowRef = window.open(url, 'synapse_media_window', features);
    if (coupledWindowRef) {
      coupledWindowRef.focus();
      return true;
    }
  } catch (err) {
    console.error('[CoupledWindow] Failed to open:', err);
  }

  return false;
}

export function isCoupledWindowOpen(): boolean {
  return !!(coupledWindowRef && !coupledWindowRef.closed);
}

export function toggleCoupledWindowFocus(): boolean {
  if (coupledWindowRef && !coupledWindowRef.closed) {
    try {
      if (document.hasFocus()) {
        coupledWindowRef.focus();
      } else {
        window.focus();
      }
      return true;
    } catch (e) {
      console.warn('[CoupledWindow] Toggle focus error:', e);
    }
  }
  return false;
}

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      toggleCoupledWindowFocus();
    }
  });

  (window as any).extractEmbedUrl = extractEmbedUrl;
  (window as any).openCoupledWindow = (url: string) => {
    const opened = openCoupledWindow(url);
    if (!opened && (window as any).showToast) {
      (window as any).showToast(
        'Não foi possível abrir: link inválido ou pop-ups bloqueados. Permita pop-ups para a janela acoplada.',
        'warning'
      );
    }
    return opened;
  };
  (window as any).isCoupledWindowOpen = isCoupledWindowOpen;
}
