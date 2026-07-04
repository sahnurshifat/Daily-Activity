// ============================================================================
// sheet.js — reusable bottom-sheet form host + confirm dialog
// ============================================================================

import { el, trapFocus } from '../utils/dom.js';

let activeBackdrop = null;
let releaseFocusTrap = null;
let lastFocused = null;

function closeActive() {
  if (!activeBackdrop) return;
  activeBackdrop.classList.remove('is-open');
  if (releaseFocusTrap) releaseFocusTrap();
  setTimeout(() => {
    activeBackdrop?.remove();
    if (lastFocused) lastFocused.focus();
  }, 220);
  activeBackdrop = null;
}

/**
 * Open a bottom sheet containing arbitrary content built by `buildContent(closeFn)`.
 * buildContent should return a DOM node for the sheet's inner content (below the handle).
 */
export function openSheet(buildContent, { extraClass = '' } = {}) {
  closeActive();
  lastFocused = document.activeElement;

  const backdrop = el('div', { class: `sheet-backdrop ${extraClass}`.trim() });
  const sheet = el('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' });
  const handle = el('div', { class: 'sheet__handle' });

  sheet.appendChild(handle);
  const content = buildContent(closeActiveExported);
  sheet.appendChild(content);
  backdrop.appendChild(sheet);

  backdrop.addEventListener('mousedown', (e) => {
    if (e.target === backdrop) closeActiveExported();
  });

  document.body.appendChild(backdrop);
  activeBackdrop = backdrop;

  requestAnimationFrame(() => backdrop.classList.add('is-open'));
  releaseFocusTrap = trapFocus(sheet);

  function onKey(e) {
    if (e.key === 'Escape') closeActiveExported();
  }
  document.addEventListener('keydown', onKey, { once: true });

  const firstInput = sheet.querySelector('input, textarea, button');
  setTimeout(() => firstInput?.focus(), 250);

  return closeActiveExported;
}

function closeActiveExported() {
  closeActive();
}

/**
 * Simple confirm dialog. Returns a Promise<boolean>.
 */
export function confirmDialog({ title, message, confirmLabel = 'Delete', danger = true }) {
  return new Promise((resolve) => {
    let resolved = false;
    const close = openSheet((closeFn) => {
      const wrap = el('div');
      wrap.appendChild(el('h3', { class: 'sheet__title' }, title));
      wrap.appendChild(el('p', { class: 'confirm-dialog__text' }, message));
      const actions = el('div', { class: 'sheet__actions' });
      const cancelBtn = el('button', {
        class: 'btn btn-secondary btn-block',
        onClick: () => { resolved = true; resolve(false); closeFn(); },
      }, 'Cancel');
      const confirmBtn = el('button', {
        class: `btn btn-block ${danger ? 'btn-danger' : 'btn-primary'}`,
        onClick: () => { resolved = true; resolve(true); closeFn(); },
      }, confirmLabel);
      actions.appendChild(cancelBtn);
      actions.appendChild(confirmBtn);
      wrap.appendChild(actions);
      return wrap;
    }, { extraClass: 'confirm-dialog' });

    // if user dismisses via backdrop/escape without choosing, treat as cancel
    const observer = new MutationObserver(() => {
      if (!document.body.contains(document.querySelector('.confirm-dialog')) && !resolved) {
        resolved = true;
        resolve(false);
        observer.disconnect();
      }
    });
    observer.observe(document.body, { childList: true });
  });
}
