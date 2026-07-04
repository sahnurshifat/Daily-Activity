// ============================================================================
// settings.js — Settings view
// ============================================================================

import * as db from '../database/db.js';
import { el, clear, showToast } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { confirmDialog } from './sheet.js';
import { generateDailyReportPdf } from '../utils/pdf.js';

const THEME_KEY = 'dat_theme_preference';

export function getStoredTheme() {
  try { return localStorage.getItem(THEME_KEY) || 'system'; } catch (e) { return 'system'; }
}

export function applyTheme(pref) {
  const root = document.documentElement;
  let effective = pref;
  if (pref === 'system') {
    effective = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  if (effective === 'dark') root.setAttribute('data-theme', 'dark');
  else root.removeAttribute('data-theme');
}

export function createSettingsView({ getCurrentDate, onDataCleared }) {
  const root = el('section', { class: 'view', id: 'view-settings', role: 'tabpanel', 'aria-labelledby': 'nav-settings' });

  function render() {
    clear(root);
    root.appendChild(el('div', { class: 'view-heading' }, [el('h2', {}, 'Settings')]));

    root.appendChild(reportsGroup());
    root.appendChild(backupGroup());
    root.appendChild(appearanceGroup());
    root.appendChild(dangerGroup());
    root.appendChild(aboutGroup());
  }

  function groupTitle(text) {
    return el('div', { class: 'settings-group__title' }, text);
  }

  function reportsGroup() {
    const group = el('div', { class: 'settings-group' });
    group.appendChild(groupTitle('Reports'));
    const card = el('div', { class: 'card' });

    const row = el('button', { class: 'settings-row is-link', onClick: handleExportPdf });
    const label = el('div', { class: 'settings-row__label' });
    label.innerHTML = icon('download');
    label.appendChild(el('div', {}, [
      el('div', {}, 'Download PDF'),
      el('div', { class: 'settings-row__sub' }, "Checklist, activities and reminders for the day you're viewing"),
    ]));
    row.appendChild(label);
    const chevron = document.createElement('span');
    chevron.innerHTML = icon('chevronRightSm');
    row.appendChild(chevron);
    card.appendChild(row);

    group.appendChild(card);
    return group;
  }

  function backupGroup() {
    const group = el('div', { class: 'settings-group' });
    group.appendChild(groupTitle('Backup'));
    const card = el('div', { class: 'card' });

    const exportRow = el('button', { class: 'settings-row is-link', onClick: handleExportJson });
    const exportLabel = el('div', { class: 'settings-row__label' });
    exportLabel.innerHTML = icon('file');
    exportLabel.appendChild(el('div', {}, [
      el('div', {}, 'Export JSON Backup'),
      el('div', { class: 'settings-row__sub' }, 'Save all your data to a file'),
    ]));
    exportRow.appendChild(exportLabel);
    const chev1 = document.createElement('span'); chev1.innerHTML = icon('chevronRightSm');
    exportRow.appendChild(chev1);
    card.appendChild(exportRow);

    const importRow = el('button', { class: 'settings-row is-link', onClick: () => fileInput.click() });
    const importLabel = el('div', { class: 'settings-row__label' });
    importLabel.innerHTML = icon('upload');
    importLabel.appendChild(el('div', {}, [
      el('div', {}, 'Import JSON Backup'),
      el('div', { class: 'settings-row__sub' }, 'Restore from a backup file'),
    ]));
    importRow.appendChild(importLabel);
    const chev2 = document.createElement('span'); chev2.innerHTML = icon('chevronRightSm');
    importRow.appendChild(chev2);
    card.appendChild(importRow);

    const fileInput = el('input', {
      type: 'file',
      accept: 'application/json',
      class: 'hidden-file-input',
      onChange: handleImportJson,
    });
    card.appendChild(fileInput);

    group.appendChild(card);
    return group;
  }

  function appearanceGroup() {
    const group = el('div', { class: 'settings-group' });
    group.appendChild(groupTitle('Appearance'));
    const card = el('div', { class: 'card' });

    const row = el('div', { class: 'settings-row' });
    const label = el('div', { class: 'settings-row__label' });
    label.innerHTML = icon('moon');
    label.appendChild(el('div', {}, 'Theme'));
    row.appendChild(label);

    const current = getStoredTheme();
    const toggle = el('div', { class: 'theme-toggle' });
    ['light', 'system', 'dark'].forEach((mode) => {
      const btn = el('button', {
        class: mode === current ? 'is-active' : '',
        onClick: () => {
          localStorage.setItem(THEME_KEY, mode);
          applyTheme(mode);
          render();
        },
      }, mode.charAt(0).toUpperCase() + mode.slice(1));
      toggle.appendChild(btn);
    });
    row.appendChild(toggle);
    card.appendChild(row);

    group.appendChild(card);
    return group;
  }

  function dangerGroup() {
    const group = el('div', { class: 'settings-group' });
    group.appendChild(groupTitle('Data'));
    const card = el('div', { class: 'card' });

    const row = el('button', { class: 'settings-row is-link is-danger', onClick: handleClearData });
    const label = el('div', { class: 'settings-row__label' });
    label.innerHTML = icon('trash');
    label.appendChild(el('div', {}, [
      el('div', {}, 'Clear All Data'),
      el('div', { class: 'settings-row__sub' }, 'Permanently erase everything on this device'),
    ]));
    row.appendChild(label);
    card.appendChild(row);

    group.appendChild(card);
    return group;
  }

  function aboutGroup() {
    const group = el('div', { class: 'settings-group' });
    group.appendChild(groupTitle('About'));
    const card = el('div', { class: 'card' });
    const row = el('div', { class: 'settings-row' });
    const label = el('div', { class: 'settings-row__label' });
    label.innerHTML = icon('info');
    label.appendChild(el('div', {}, 'Daily Activity Tracker'));
    row.appendChild(label);
    card.appendChild(row);
    card.appendChild(el('div', { class: 'about-text' },
      'Version 1.0 — All data stays on this device. No account, no internet connection, and no tracking of any kind.'));
    group.appendChild(card);
    return group;
  }

  async function handleExportPdf() {
    const date = getCurrentDate();
    const [checklist, statusMap, activities, reminders] = await Promise.all([
      db.getChecklistItems(),
      db.getChecklistStatusForDate(date),
      db.getActivitiesForDate(date),
      db.getRemindersForDate(date),
    ]);
    try {
      generateDailyReportPdf({ dateKey: date, checklist, statusMap, activities, reminders });
      showToast('PDF downloaded');
    } catch (e) {
      console.error(e);
      showToast('Could not generate PDF');
    }
  }

  async function handleExportJson() {
    const data = await db.exportAllData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '_');
    a.href = url;
    a.download = `DailyActivityTracker_Backup_${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Backup exported');
  }

  async function handleImportJson(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const ok = await confirmDialog({
        title: 'Import backup?',
        message: 'This will replace all current data on this device with the contents of the backup file.',
        confirmLabel: 'Import',
        danger: true,
      });
      if (!ok) { e.target.value = ''; return; }
      await db.importAllData(data);
      showToast('Backup imported');
      onDataCleared?.();
    } catch (err) {
      console.error(err);
      showToast('Invalid backup file');
    } finally {
      e.target.value = '';
    }
  }

  async function handleClearData() {
    const ok = await confirmDialog({
      title: 'Clear all data?',
      message: 'This permanently deletes every checklist, activity, and reminder on this device. This cannot be undone.',
      confirmLabel: 'Clear everything',
    });
    if (!ok) return;
    await db.clearAllData();
    showToast('All data cleared');
    onDataCleared?.();
  }

  return { root, render };
}
