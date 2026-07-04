// ============================================================================
// reminders.js — Reminders view
// ============================================================================

import * as db from '../database/db.js';
import { el, clear, showToast } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { openSheet, confirmDialog } from './sheet.js';
import { currentTimeHHMM, formatTime12h, todayKey } from '../utils/date.js';

const scheduledTimers = new Map();

export function createRemindersView({ getCurrentDate }) {
  const root = el('section', { class: 'view', id: 'view-reminders', role: 'tabpanel', 'aria-labelledby': 'nav-reminders' });

  async function render() {
    clear(root);
    const date = getCurrentDate();
    const reminders = await db.getRemindersForDate(date);

    root.appendChild(el('div', { class: 'view-heading' }, [
      el('h2', {}, 'Reminders'),
      reminders.length
        ? el('span', { class: 'view-heading__meta' }, `${reminders.filter(r => !r.done).length} pending`)
        : null,
    ]));

    if (reminders.length === 0) {
      root.appendChild(emptyState());
    } else {
      const list = el('div', { class: 'list' });
      reminders.forEach((r) => list.appendChild(renderItem(r)));
      root.appendChild(list);
    }

    const fab = el('button', { class: 'fab', 'aria-label': 'Add reminder', onClick: () => openItemForm() });
    fab.innerHTML = icon('plus');
    root.appendChild(fab);

    if (date === todayKey()) {
      scheduleNotifications(reminders);
    }
  }

  function emptyState() {
    const wrap = el('div', { class: 'empty-state' });
    wrap.innerHTML = icon('bell');
    wrap.appendChild(el('div', { class: 'empty-state__title' }, 'No reminders yet'));
    wrap.appendChild(el('div', { class: 'empty-state__sub' }, 'Add a reminder and get notified at the scheduled time.'));
    return wrap;
  }

  function renderItem(r) {
    const row = el('div', { class: `card reminder-item${r.done ? ' is-done' : ''}` });

    const check = el('button', {
      class: 'reminder-item__check',
      'aria-pressed': String(r.done),
      'aria-label': `Mark ${r.title} as ${r.done ? 'not completed' : 'completed'}`,
      onClick: async () => {
        const nowDone = !r.done;
        await db.updateReminder(r.id, { done: nowDone });
        render();
      },
    });
    check.innerHTML = icon('check');
    row.appendChild(check);

    const body = el('div', { class: 'reminder-item__body' });
    body.appendChild(el('div', { class: 'reminder-item__time' }, formatTime12h(r.time)));
    body.appendChild(el('div', { class: 'reminder-item__title' }, r.title));
    if (r.notes) body.appendChild(el('div', { class: 'reminder-item__notes' }, r.notes));
    row.appendChild(body);

    const actions = el('div', { class: 'check-item__actions' });
    const editBtn = el('button', { class: 'icon-btn', 'aria-label': `Edit ${r.title}`, onClick: () => openItemForm(r) });
    editBtn.innerHTML = icon('edit');
    const delBtn = el('button', { class: 'icon-btn', 'aria-label': `Delete ${r.title}`, onClick: () => handleDelete(r) });
    delBtn.innerHTML = icon('trash');
    actions.appendChild(editBtn);
    actions.appendChild(delBtn);
    row.appendChild(actions);

    return row;
  }

  async function handleDelete(r) {
    const ok = await confirmDialog({
      title: 'Delete this reminder?',
      message: `"${r.title}" at ${formatTime12h(r.time)} will be removed.`,
    });
    if (!ok) return;
    await db.deleteReminder(r.id);
    clearTimer(r.id);
    showToast('Reminder deleted');
    render();
  }

  function openItemForm(existing = null) {
    const date = getCurrentDate();
    openSheet((close) => {
      const wrap = el('div');
      wrap.appendChild(el('h3', { class: 'sheet__title' }, existing ? 'Edit reminder' : 'New reminder'));

      const timeField = el('div', { class: 'field' });
      timeField.appendChild(el('label', { for: 'reminder-time-input' }, 'Time'));
      const timeInput = el('input', {
        type: 'time',
        id: 'reminder-time-input',
        value: existing ? existing.time : currentTimeHHMM(),
      });
      timeField.appendChild(timeInput);
      wrap.appendChild(timeField);

      const titleField = el('div', { class: 'field' });
      titleField.appendChild(el('label', { for: 'reminder-title-input' }, 'Title'));
      const titleInput = el('input', {
        type: 'text',
        id: 'reminder-title-input',
        placeholder: 'e.g. Pay internet bill',
        maxlength: '120',
        value: existing ? existing.title : '',
      });
      titleField.appendChild(titleInput);
      const titleError = el('div', { class: 'field__error' }, 'Please enter a title.');
      titleField.appendChild(titleError);
      wrap.appendChild(titleField);

      const notesField = el('div', { class: 'field' });
      notesField.appendChild(el('label', { for: 'reminder-notes-input' }, 'Notes (optional)'));
      const notesInput = el('textarea', { id: 'reminder-notes-input', placeholder: 'Any notes…', maxlength: '300' });
      notesInput.value = existing ? (existing.notes || '') : '';
      notesField.appendChild(notesInput);
      wrap.appendChild(notesField);

      const actions = el('div', { class: 'sheet__actions' });
      actions.appendChild(el('button', { class: 'btn btn-secondary btn-block', onClick: close }, 'Cancel'));
      const saveBtn = el('button', {
        class: 'btn btn-primary btn-block',
        onClick: async () => {
          const title = titleInput.value.trim();
          if (!title) {
            titleField.classList.add('has-error');
            titleInput.focus();
            return;
          }
          const time = timeInput.value || currentTimeHHMM();
          const notes = notesInput.value.trim();
          if (existing) {
            await db.updateReminder(existing.id, { time, title, notes });
            showToast('Reminder updated');
          } else {
            await db.addReminder(date, { time, title, notes });
            showToast('Reminder added');
            maybeRequestNotificationPermission();
          }
          close();
          render();
        },
      }, 'Save');
      actions.appendChild(saveBtn);
      wrap.appendChild(actions);

      titleInput.addEventListener('input', () => titleField.classList.remove('has-error'));

      return wrap;
    });
  }

  return { root, render };
}

// ---------------------------------------------------------------------------
// Local notification scheduling (today only, best-effort while app is open)
// ---------------------------------------------------------------------------

function clearTimer(id) {
  if (scheduledTimers.has(id)) {
    clearTimeout(scheduledTimers.get(id));
    scheduledTimers.delete(id);
  }
}

function scheduleNotifications(reminders) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;

  const now = new Date();
  reminders.forEach((r) => {
    clearTimer(r.id);
    if (r.done) return;
    const [h, m] = r.time.split(':').map(Number);
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);
    const delay = target.getTime() - now.getTime();
    if (delay < 0 || delay > 24 * 60 * 60 * 1000) return;
    const timer = setTimeout(() => {
      try {
        new Notification(r.title, {
          body: r.notes || 'Reminder', 
          tag: r.id,
        });
      } catch (e) { /* notifications unsupported in this context */ }
    }, delay);
    scheduledTimers.set(r.id, timer);
  });
}

export function maybeRequestNotificationPermission() {
  if (typeof Notification === 'undefined') return;
  if (Notification.permission === 'default') {
    Notification.requestPermission();
  }
}
