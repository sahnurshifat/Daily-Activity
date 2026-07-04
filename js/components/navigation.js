// ============================================================================
// navigation.js — bottom navigation bar
// ============================================================================

import { el } from '../utils/dom.js';
import { icon } from '../utils/icons.js';

const TABS = [
  { id: 'checklist', label: 'Checklist', iconName: 'checklist' },
  { id: 'activities', label: 'Activities', iconName: 'activity' },
  { id: 'reminders', label: 'Reminders', iconName: 'bell' },
];

export function createBottomNav({ onSelect }) {
  const nav = el('nav', { class: 'bottom-nav', role: 'tablist', 'aria-label': 'Main sections' });
  const inner = el('div', { class: 'bottom-nav__inner' });
  const buttons = {};

  TABS.forEach((tab) => {
    const btn = el('button', {
      class: 'nav-btn',
      id: `nav-${tab.id}`,
      role: 'tab',
      'aria-controls': `view-${tab.id}`,
      onClick: () => onSelect(tab.id),
    });
    const iconWrap = document.createElement('span');
    iconWrap.innerHTML = icon(tab.iconName);
    btn.appendChild(iconWrap);
    btn.appendChild(el('span', {}, tab.label));
    buttons[tab.id] = btn;
    inner.appendChild(btn);
  });

  nav.appendChild(inner);

  function setActive(tabId) {
    TABS.forEach((tab) => {
      const isActive = tab.id === tabId;
      buttons[tab.id].classList.toggle('is-active', isActive);
      buttons[tab.id].setAttribute('aria-selected', String(isActive));
    });
  }

  return { root: nav, setActive };
}
