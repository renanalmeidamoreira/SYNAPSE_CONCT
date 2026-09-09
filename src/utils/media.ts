/**
 * Media embedding and coupled window utilities for SYNAPSE
 */

export function extractEmbedUrl(rawUrl: string | undefined | null, defaultPartnerId = '2608811'): string | null {
  if (!rawUrl) return null;
  const u = rawUrl.trim();
  if (!u) return null;

  // YouTube Shorts
  if (u.includes('youtube.com/shorts/')) {
    const parts = u.split('youtube.com/shorts/')[1];
    const id = parts ? parts.split(/[?&]/)[0] : null;
    if (id) return `https://www.youtube.com/embed/${id}?rel=0`;
  }

  // YouTube standard watch
  if (u.includes('youtube.com/watch?v=')) {
    const id = u.split('watch?v=')[1]?.split('&')[0];
    if (id) return `https://www.youtube.com/embed/${id}?rel=0`;
  }

  // YouTube short link
  if (u.includes('youtu.be/')) {
    const id = u.split('youtu.be/')[1]?.split(/[?&]/)[0];
    if (id) return `https://www.youtube.com/embed/${id}?rel=0`;
  }

  // Google Drive preview (/file/d/ID or /open?id=ID)
  if (u.includes('drive.google.com/file/d/')) {
    const match = u.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (match && match[1]) {
      return `https://drive.google.com/file/d/${match[1]}/preview`;
    }
  }
  if (u.includes('drive.google.com/open?id=')) {
    const id = u.split('open?id=')[1]?.split('&')[0];
    if (id) return `https://drive.google.com/file/d/${id}/preview`;
  }

  // Vimeo
  const vm = u.match(/vimeo\.com\/(\d+)/);
  if (vm && vm[1]) {
    return `https://player.vimeo.com/video/${vm[1]}`;
  }

  // Kaltura / Focus (entry_id in query or path)
  const ke = u.match(/entry_id[=/]([0-9_][a-zA-Z0-9_]+)/i) || u.match(/\/entry\/([0-9_][a-zA-Z0-9_]+)/i);
  if (ke && ke[1]) {
    return `https://cdnapisec.kaltura.com/index.php/extwidget/preview/partner_id/${defaultPartnerId}/entry_id/${ke[1]}/embed/dynamic`;
  }

  // Direct Kaltura URL
  if (u.includes('cdnapisec.kaltura.com') && u.includes('entry_id')) {
    return u;
  }

  return null; // External site blocks iframe embedding or is unknown
}

export function isKnownFrameBlockedUrl(rawUrl: string | undefined | null): boolean {
  if (!rawUrl) return false;
  const u = rawUrl.toLowerCase().trim();
  
  // Google domains that always send X-Frame-Options: SAMEORIGIN
  if (u.includes('google.com') || u.includes('google.com.br')) {
    // Exceptions: explicit drive preview or embed
    if (u.includes('/preview') || u.includes('/embed')) {
      return false;
    }
    return true;
  }

  if (u.includes('github.com') || u.includes('twitter.com') || u.includes('x.com')) {
    return true;
  }

  if (u.includes('facebook.com') || u.includes('instagram.com') || u.includes('linkedin.com')) {
    return true;
  }

  return false;
}

export function formatEmbeddableUrl(rawUrl: string): {
  formattedUrl: string;
  isDirectlyEmbeddable: boolean;
  domainName: string;
  isGoogleDriveFullApp?: boolean;
} {
  let urlStr = (rawUrl || '').trim();
  if (!urlStr.startsWith('http://') && !urlStr.startsWith('https://')) {
    urlStr = `https://${urlStr}`;
  }

  let domainName = '';
  try {
    domainName = new URL(urlStr).hostname.toLowerCase().replace('www.', '');
  } catch {
    domainName = urlStr;
  }

  // 1. Google Drive PDF / Document -> Convert to /preview
  if (urlStr.includes('drive.google.com/file/d/')) {
    const match = urlStr.match(/drive\.google\.com\/file\/d\/([^\/]+)/);
    if (match && match[1]) {
      return {
        formattedUrl: `https://drive.google.com/file/d/${match[1]}/preview`,
        isDirectlyEmbeddable: true,
        domainName,
      };
    }
  }
  if (urlStr.includes('drive.google.com/open?id=')) {
    const match = urlStr.match(/id=([^&]+)/);
    if (match && match[1]) {
      return {
        formattedUrl: `https://drive.google.com/file/d/${match[1]}/preview`,
        isDirectlyEmbeddable: true,
        domainName,
      };
    }
  }

  // 1.1 Google Drive App completo (/drive/my-drive, /drive/folders, etc.)
  if (
    urlStr.includes('drive.google.com/drive') ||
    (urlStr.includes('drive.google.com') && !urlStr.includes('/preview'))
  ) {
    return {
      formattedUrl: urlStr,
      isDirectlyEmbeddable: false,
      domainName: 'Google Drive',
      isGoogleDriveFullApp: true,
    };
  }

  // 2. YouTube Video -> Convert to /embed
  if (urlStr.includes('youtube.com/watch') || urlStr.includes('youtu.be/')) {
    let videoId = '';
    if (urlStr.includes('youtu.be/')) {
      videoId = urlStr.split('youtu.be/')[1]?.split('?')[0] || '';
    } else {
      const match = urlStr.match(/v=([^&]+)/);
      if (match) videoId = match[1];
    }
    if (videoId) {
      return {
        formattedUrl: `https://www.youtube.com/embed/${videoId}?autoplay=1`,
        isDirectlyEmbeddable: true,
        domainName,
      };
    }
  }

  // 3. Known blocked domains (Google search, etc.)
  if (isKnownFrameBlockedUrl(urlStr)) {
    return {
      formattedUrl: urlStr,
      isDirectlyEmbeddable: false,
      domainName,
    };
  }

  // 4. Fallback: try direct embedding
  return {
    formattedUrl: urlStr,
    isDirectlyEmbeddable: true,
    domainName,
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

  // If SYNAPSE is maximized or occupying most of the screen width (>= 75%)
  if (winW >= availW * 0.75) {
    // Dock to the right 50% split of the screen so user can snap SYNAPSE to left with Win + Left
    const targetW = Math.max(500, Math.floor(availW * 0.5));
    const targetLeft = Math.max(0, availW - targetW);
    return {
      left: Math.round(targetLeft),
      top: 0,
      width: Math.round(targetW),
      height: Math.round(availH),
    };
  }

  // Target width: 45-50% of available width, between 520px and 850px
  const targetW = Math.max(520, Math.min(850, Math.floor(availW * 0.48)));
  const targetH = Math.max(550, winH);
  const targetTop = Math.max(0, winY);

  // 1. Default: Dock right of SYNAPSE window
  let targetLeft = winX + winW;

  // 2. Clamping: If overflows right edge of available screen
  if (targetLeft + targetW > availW) {
    // Try docking left of SYNAPSE window
    targetLeft = winX - targetW;
  }

  // 3. Clamping: If overflows left edge as well (screen too small)
  if (targetLeft < 0) {
    // Place on the right edge of screen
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

  // 1. Prioritize Document Picture-in-Picture (Always on Top in Chrome/Edge)
  if (supportsDocumentPiP()) {
    try {
      const pipWindow = await (window as any).documentPictureInPicture.requestWindow({
        width: w,
        height: h,
      });

      if (pipWindow) {
        // Copy all active stylesheets & inline styles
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

  // 2. Fallback: Standalone popup companion window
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

export function openCoupledWindow(url: string): boolean {
  if (!url) return false;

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

// Global hotkey listener: Ctrl+Shift+F or Cmd+Shift+F to toggle focus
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
      (window as any).showToast('Permita pop-ups para abrir em janela acoplada.', 'warning');
    }
    return opened;
  };
  (window as any).isCoupledWindowOpen = isCoupledWindowOpen;
}
