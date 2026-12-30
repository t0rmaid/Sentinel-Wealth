import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  'object',
  'embed',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const modalStack: symbol[] = [];
const scrollLocks = new Set<symbol>();
let previousBodyOverflow = '';

function isVisible(el: HTMLElement): boolean {
  if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') return false;
  if (el.closest('[hidden], [aria-hidden="true"]')) return false;
  return el.getClientRects().length > 0;
}

const EDITABLE_SELECTOR =
  'input:not([disabled]):not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"]), textarea:not([disabled]), select:not([disabled]), [contenteditable="true"]';

function isEditable(el: Element | null): el is HTMLElement {
  return Boolean(el && el.matches(EDITABLE_SELECTOR));
}

/**
 * ADR-051: quando la tastiera si apre o cambia altezza, il campo focalizzato dentro
 * una modale può restare tagliato sotto il bordo del contenitore scrollabile (es. Note
 * in QuickAdd). Riporta il campo completamente visibile nel suo scroll container più vicino,
 * senza muovere il resto della pagina.
 */
function revealFocusedField(root: HTMLElement): void {
  const active = document.activeElement;
  if (!isEditable(active) || !root.contains(active)) return;
  // ADR-089: in QuickAdd ogni campo vive in una riga etichettata (`data-field-row`):
  // si porta in vista l'intera riga, non solo l'input, così l'etichetta non resta tagliata.
  const target = active.closest<HTMLElement>('[data-field-row]') ?? active;
  const margin = 12;
  const vv = window.visualViewport;
  const viewTop = vv ? vv.offsetTop : 0;
  const viewBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
  let parent = target.parentElement;
  while (parent && parent !== document.body) {
    const style = window.getComputedStyle(parent);
    const scrollable =
      (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
      parent.scrollHeight > parent.clientHeight + 1;
    if (scrollable) {
      const pr = parent.getBoundingClientRect();
      const er = target.getBoundingClientRect();
      const visibleTop = Math.max(pr.top, viewTop) + margin;
      const visibleBottom = Math.min(pr.bottom, viewBottom) - margin;
      if (visibleBottom <= visibleTop) return;
      if (er.bottom > visibleBottom) {
        parent.scrollTop += er.bottom - visibleBottom;
      } else if (er.top < visibleTop) {
        parent.scrollTop -= visibleTop - er.top;
      }
      return;
    }
    if (parent === root) break;
    parent = parent.parentElement;
  }
}

function getFocusable(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isVisible);
}

interface ModalA11yOptions {
  /** Consente di disattivare Escape (es. while busy o con una conferma annidata). */
  closeOnEscape?: boolean;
}

/**
 * ADR-047: comportamento accessibile condiviso per modali e bottom sheet.
 * - stack LIFO: Escape chiude solo la modale in cima;
 * - focus trap su Tab/Shift+Tab;
 * - ripristino del focus all'elemento che ha aperto la modale;
 * - scroll lock del body mentre almeno una modale è aperta.
 *
 * Ritorna la ref da assegnare al contenitore `role="dialog"`/`role="alertdialog"`,
 * che deve avere `tabIndex={-1}`.
 */
export function useModalA11y<T extends HTMLElement>(
  open: boolean,
  onClose?: () => void,
  options?: ModalA11yOptions
): RefObject<T | null> {
  const containerRef = useRef<T | null>(null);
  const onCloseRef = useRef(onClose);
  const closeOnEscapeRef = useRef(options?.closeOnEscape ?? true);
  onCloseRef.current = onClose;
  closeOnEscapeRef.current = options?.closeOnEscape ?? true;

  useEffect(() => {
    if (!open) return;
    const token = Symbol('modal');
    modalStack.push(token);
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    if (scrollLocks.size === 0) {
      // Recupero difensivo: se un lock precedente è rimasto orfano non ereditiamo 'hidden'.
      previousBodyOverflow = document.body.style.overflow === 'hidden' ? '' : document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    scrollLocks.add(token);

    const focusInside = () => {
      const root = containerRef.current;
      if (!root) return;
      if (root.contains(document.activeElement)) return;
      const preferred =
        root.querySelector<HTMLElement>('[data-autofocus]') ?? getFocusable(root)[0] ?? root;
      preferred.focus({ preventScroll: true });
    };

    const rafId = window.requestAnimationFrame(focusInside);

    const onKeyDown = (e: KeyboardEvent) => {
      if (modalStack[modalStack.length - 1] !== token) return;
      if (e.key === 'Escape') {
        if (closeOnEscapeRef.current && onCloseRef.current) {
          e.preventDefault();
          e.stopPropagation();
          onCloseRef.current();
        }
        return;
      }
      if (e.key !== 'Tab') return;
      const root = containerRef.current;
      if (!root) return;
      const focusable = getFocusable(root);
      if (focusable.length === 0) {
        e.preventDefault();
        root.focus({ preventScroll: true });
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (e.shiftKey) {
        if (active === first || !root.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !root.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);

    // ADR-051: mantieni visibile il campo focalizzato quando compare la tastiera IME.
    let revealTimers: number[] = [];
    const runReveal = () => {
      if (modalStack[modalStack.length - 1] !== token) return;
      const root = containerRef.current;
      if (root) revealFocusedField(root);
    };
    const scheduleReveal = () => {
      revealTimers.forEach((t) => window.clearTimeout(t));
      // Primo passaggio rapido + secondo dopo l'animazione della tastiera.
      revealTimers = [window.setTimeout(runReveal, 100), window.setTimeout(runReveal, 340)];
    };
    const onFocusIn = (e: FocusEvent) => {
      if (modalStack[modalStack.length - 1] !== token) return;
      const root = containerRef.current;
      if (!root || !(e.target instanceof Element) || !root.contains(e.target) || !isEditable(e.target)) {
        return;
      }
      scheduleReveal();
    };
    const onViewportResize = () => {
      if (modalStack[modalStack.length - 1] !== token) return;
      if (isEditable(document.activeElement)) scheduleReveal();
    };
    document.addEventListener('focusin', onFocusIn);
    window.addEventListener('resize', onViewportResize);
    window.visualViewport?.addEventListener('resize', onViewportResize);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('resize', onViewportResize);
      window.visualViewport?.removeEventListener('resize', onViewportResize);
      revealTimers.forEach((t) => window.clearTimeout(t));
      revealTimers = [];
      const idx = modalStack.indexOf(token);
      if (idx >= 0) modalStack.splice(idx, 1);
      scrollLocks.delete(token);
      if (scrollLocks.size === 0) {
        document.body.style.overflow = previousBodyOverflow === 'hidden' ? '' : previousBodyOverflow;
        previousBodyOverflow = '';
      }
      if (previouslyFocused && previouslyFocused.isConnected) {
        // Evita di rubare il focus se nel frattempo si è aperta un'altra modale.
        // Con una modale genitore ancora aperta (es. ConfirmDialog annidato) ripristina solo se il focus e stato perso.
        const focusLost = !document.activeElement || document.activeElement === document.body;
        if (modalStack.length === 0 || focusLost) {
          previouslyFocused.focus({ preventScroll: true });
        }
      }
    };
  }, [open]);

  return containerRef;
}
