// Feedback de navegação (30/12/2026, pedido do Renan): ao tocar em algo
// que leva a outro lugar, a tela precisa mostrar que a ação aconteceu —
// a Questão do Dia sempre aparente escondia a troca de aba/página.
// Três sinais juntos, sem cobrir o conteúdo:
// 1) aviso transitório "Você está em: <destino>" (App escuta o evento);
// 2) rolagem suave até o destino quando ele fica fora da vista;
// 3) destaque visual (anel índigo-ciano) no destino por ~1,6s.
// Quem prefere movimento reduzido recebe rolagem instantânea e o anel
// parado, sem animação.

export const NAVIGATION_FEEDBACK_EVENT = 'synapse-navigation-feedback';

export interface NavigationFeedbackDetail {
  label: string;
  nonce: number;
}

export function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Avisa o App para mostrar o destino e a faixa de progresso da troca. */
export function announceNavigation(label: string): void {
  try {
    window.dispatchEvent(
      new CustomEvent<NavigationFeedbackDetail>(NAVIGATION_FEEDBACK_EVENT, {
        detail: { label, nonce: Date.now() },
      })
    );
  } catch {
    /* feedback visual é reforço; nunca quebra a navegação */
  }
}

const flashTimers = new WeakMap<HTMLElement, number>();

/** Destaca o elemento de destino com um anel temporário. */
export function flashDestination(el: HTMLElement | null | undefined): void {
  if (!el) return;
  el.classList.remove('syn-nav-flash');
  // Reinicia a animação mesmo em toques repetidos no mesmo destino.
  void el.offsetWidth;
  el.classList.add('syn-nav-flash');
  const previous = flashTimers.get(el);
  if (previous) window.clearTimeout(previous);
  flashTimers.set(
    el,
    window.setTimeout(() => el.classList.remove('syn-nav-flash'), 1700)
  );
}

/**
 * Rola até o destino (suave, ou instantâneo com movimento reduzido),
 * destaca o elemento e anuncia o nome do destino.
 * Espera dois frames para o destino já estar montado após a troca.
 */
export function goToDestination(
  targetId: string,
  label: string,
  options: { announce?: boolean } = {}
): void {
  if (options.announce !== false) announceNavigation(label);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const el = document.getElementById(targetId);
      if (!el) return;
      el.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'start',
      });
      flashDestination(el);
    });
  });
}
