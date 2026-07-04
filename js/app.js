// ============================================================================
// app.js — application bootstrap
// ============================================================================

import { el, showToast } from './utils/dom.js';
import { icon } from './utils/icons.js';
import {
  todayKey, addDays, formatLongDate, relativeLabel, isFuture, formatClock,
} from './utils/date.js';
import { createChecklistView } from './components/checklist.js';
import { createActivitiesView } from './components/activities.js';
import { createRemindersView } from './components/reminders.js';
import { createSettingsView, getStoredTheme, applyTheme } from './components/settings.js';
import { createBottomNav } from './components/navigation.js';

applyTheme(getStoredTheme());
if (window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (getStoredTheme() === 'system') applyTheme('system');
  });
}

let currentDate = todayKey();
let currentTab = 'checklist';

const app = document.getElementById('app');

// ---------------------------------------------------------------------------
// Header
// ---------------------------------------------------------------------------

const header = el('header', { class: 'app-header', id: 'app-header' });
const headerTop = el('div', { class: 'app-header__top' });
const brand = el('h1', { class: 'app-header__brand' });
const brandMark = document.createElement('span');
brandMark.className = 'app-header__brand-mark';
brandMark.innerHTML = icon('brandMark');
brand.appendChild(brandMark);
brand.appendChild(document.createTextNode('Daily Tracker'));
headerTop.appendChild(brand);

const clock = el('div', { class: 'app-header__clock' });
const settingsBtn = el('button', {
  class: 'app-header__settings-btn',
  'aria-label': 'Open settings',
  onClick: () => selectTab('settings'),
});
settingsBtn.innerHTML = icon('settings');

const headerRight = el('div', { style: 'display:flex;align-items:center;gap:8px;' });
headerRight.appendChild(clock);
headerRight.appendChild(settingsBtn);
headerTop.appendChild(headerRight);
header.appendChild(headerTop);

const dateSwitch = el('div', { class: 'date-switch' });
const prevBtn = el('button', { class: 'date-switch__btn', 'aria-label': 'Previous day', onClick: () => changeDate(addDays(currentDate, -1)) });
prevBtn.innerHTML = icon('chevronLeft');
const nextBtn = el('button', { class: 'date-switch__btn', 'aria-label': 'Next day', onClick: () => changeDate(addDays(currentDate, 1)) });
nextBtn.innerHTML = icon('chevronRight');
const dateLabel = el('button', { class: 'date-switch__label', 'aria-label': 'Jump to today', onClick: () => changeDate(todayKey()) });
const dateRel = el('div', { class: 'date-switch__rel' });
const dateDay = el('div', { class: 'date-switch__day' });
dateLabel.appendChild(dateRel);
dateLabel.appendChild(dateDay);

dateSwitch.appendChild(prevBtn);
dateSwitch.appendChild(dateLabel);
dateSwitch.appendChild(nextBtn);
header.appendChild(dateSwitch);

app.appendChild(header);

function updateHeader() {
  const rel = relativeLabel(currentDate);
  dateRel.textContent = rel || (isFuture(currentDate) ? 'Upcoming' : 'Past day');
  dateDay.textContent = formatLongDate(currentDate);
  nextBtn.disabled = false;
}

function tickClock() {
  clock.textContent = formatClock(new Date());
}
tickClock();
setInterval(tickClock, 15000);

// ---------------------------------------------------------------------------
// Main content + views
// ---------------------------------------------------------------------------

const main = el('main');
app.appendChild(main);

const checklistView = createChecklistView({ getCurrentDate: () => currentDate });
const activitiesView = createActivitiesView({ getCurrentDate: () => currentDate });
const remindersView = createRemindersView({ getCurrentDate: () => currentDate });
const settingsView = createSettingsView({
  getCurrentDate: () => currentDate,
  onDataCleared: refreshAll,
});

main.appendChild(checklistView.root);
main.appendChild(activitiesView.root);
main.appendChild(remindersView.root);
main.appendChild(settingsView.root);

const views = {
  checklist: checklistView,
  activities: activitiesView,
  reminders: remindersView,
  settings: settingsView,
};

// ---------------------------------------------------------------------------
// Bottom nav
// ---------------------------------------------------------------------------

const nav = createBottomNav({ onSelect: selectTab });
app.appendChild(nav.root);

function selectTab(tabId) {
  currentTab = tabId;
  Object.entries(views).forEach(([id, view]) => {
    view.root.classList.toggle('is-active', id === tabId);
  });
  const isMainTab = tabId === 'checklist' || tabId === 'activities' || tabId === 'reminders';
  dateSwitch.style.display = isMainTab ? '' : 'none';
  nav.setActive(isMainTab ? tabId : '');
  views[tabId].render();
  main.scrollTo({ top: 0 });
}

function changeDate(newDate) {
  currentDate = newDate;
  updateHeader();
  if (currentTab !== 'settings') views[currentTab].render();
}

function refreshAll() {
  updateHeader();
  views[currentTab].render();
}

// ---------------------------------------------------------------------------
// Scroll shadow on header
// ---------------------------------------------------------------------------

main.addEventListener('scroll', () => {
  header.classList.toggle('is-scrolled', main.scrollTop > 4);
});

// ---------------------------------------------------------------------------
// Install prompt banner
// ---------------------------------------------------------------------------

let deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  showInstallBanner();
});

function showInstallBanner() {
  if (document.getElementById('install-banner')) return;
  const banner = el('div', { class: 'install-banner is-visible', id: 'install-banner' });
  banner.appendChild(el('div', { class: 'install-banner__text' }, 'Install Daily Tracker for quick offline access.'));
  const installBtn = el('button', {
    class: 'btn btn-primary btn-sm',
    onClick: async () => {
      banner.remove();
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
    },
  }, 'Install');
  const closeBtn = el('button', { class: 'install-banner__close', 'aria-label': 'Dismiss', onClick: () => banner.remove() });
  closeBtn.innerHTML = icon('close');
  banner.appendChild(installBtn);
  banner.appendChild(closeBtn);
  main.insertBefore(banner, main.firstChild);
}

window.addEventListener('appinstalled', () => {
  document.getElementById('install-banner')?.remove();
  showToast('App installed');
});

// ---------------------------------------------------------------------------
// Service worker registration + update handling
// ---------------------------------------------------------------------------

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js').then((registration) => {
      registration.addEventListener('updatefound', () => {
        const newWorker = registration.installing;
        newWorker?.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            showUpdateBanner(registration);
          }
        });
      });
    }).catch((err) => console.warn('Service worker registration failed:', err));
  });

  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });
}

function showUpdateBanner(registration) {
  if (document.getElementById('update-banner')) return;
  const banner = el('div', { class: 'update-banner', id: 'update-banner' });
  banner.appendChild(el('span', {}, 'A new version is ready.'));
  banner.appendChild(el('button', {
    onClick: () => {
      registration.waiting?.postMessage({ type: 'SKIP_WAITING' });
      banner.remove();
    },
  }, 'Refresh'));
  document.body.appendChild(banner);
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

updateHeader();
selectTab('checklist');
