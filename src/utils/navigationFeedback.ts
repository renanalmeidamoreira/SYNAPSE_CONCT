// Feedback de navegação leve (correção 30/12/2026, pedido do Renan):
// a versão anterior rolava suave até o destino e destacava o elemento,
// competindo com a volta ao topo ao trocar de página — a tela ia e
// voltava. Agora só identifica a transição: aviso transitório
// "Você está em: <destino>" + faixa curta no topo (App escuta o evento).
// Sem rolagem, sem destaque, sem deslocamento de conteúdo.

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

/** Avisa o App para mostrar o destino e a faixa curta da troca. */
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

/**
 * Mantido para os chamadores existentes (aba da estação, ferramentas,
 * Questão do Dia): apenas anuncia o destino. Não rola a página nem
 * destaca elemento — quem troca de página já abre no topo pelo App, e
 * dentro da estação a troca de aba acontece no lugar.
 */
export function goToDestination(
  _targetId: string,
  label: string,
  options: { announce?: boolean } = {}
): void {
  if (options.announce !== false) announceNavigation(label);
}
