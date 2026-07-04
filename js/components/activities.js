// ============================================================================
// activities.js — Activity Log view (the "day-thread" timeline)
// ============================================================================

import * as db from '../database/db.js';
import { el, clear, escapeHtml, showToast } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { openSheet, confirmDialog } from './sheet.js';
import { currentTimeHHMM, formatTime12h } from '../utils/date.js';

export function createActivitiesView({ getCurrentDate }) {
  const root = el('section', { class: 'view', id: 'view-activities', role: 'tabpanel', 'aria-labelledby': 'nav-activities' });
  let searchQuery = '';

  async function render() {
    clear(root);
    const date = getCurrentDate();
    const all = await db.getActivitiesForDate(date);
    const filtered = searchQuery
      ? all.filter((a) =>
          a.activity.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (a.remarks || '').toLowerCase().includes(searchQuery.toLowerCase()))
      : all;

    root.appendChild(el('div', { class: 'view-heading' }, [
      el('h2', {}, 'Activity Log'),
      all.length ? el('span', { class: 'view-heading__meta' }, `${all.length} ${all.length === 1 ? 'entry' : 'entries'}`) : null,
    ]));

    root.appendChild(renderSearchBar());

    if (all.length === 0) {
      root.appendChild(emptyState('No activities logged', 'Tap the + button to record what you did today.'));
    } else if (filtered.length === 0) {
      root.appendChild(emptyState('No matches', `Nothing found for "${searchQuery}".`));
    } else {
      root.appendChild(renderTimeline(filtered, date));
    }

    const fab = el('button', { class: 'fab', 'aria-label': 'Add activity', onClick: () => openItemForm() });
    fab.innerHTML = icon('plus');
    root.appendChild(fab);
  }

  function renderSearchBar() {
    const bar = el('div', { class: `search-bar${searchQuery ? ' has-query' : ''}` });
    bar.innerHTML = icon('search');
    const input = el('input', {
      type: 'text',
      placeholder: 'Search activity or remarks…',
      value: searchQuery,
      'aria-label': 'Search activities',
      onInput: (e) => {
        searchQuery = e.target.value;
        render();
        setTimeout(() => {
          const el2 = root.querySelector('.search-bar input');
          if (el2) { el2.focus(); el2.setSelectionRange(el2.value.length, el2.value.length); }
        }, 0);
      },
    });
    bar.appendChild(input);
    const clearBtn = el('button', {
      class: 'search-bar__clear',
      'aria-label': 'Clear search',
      onClick: () => { searchQuery = ''; render(); },
    });
    clearBtn.innerHTML = icon('close');
    bar.appendChild(clearBtn);
    return bar;
  }

  function emptyState(title, sub) {
    const wrap = el('div', { class: 'empty-state' });
    wrap.innerHTML = icon('activity');
    wrap.appendChild(el('div', { class: 'empty-state__title' }, title));
    wrap.appendChild(el('div', { class: 'empty-state__sub' }, sub));
    return wrap;
  }

  function renderTimeline(entries, date) {
    const timeline = el('div', { class: 'timeline' });
    timeline.appendChild(el('div', { class: 'timeline__rail' }));
    entries.forEach((entry) => {
      timeline.appendChild(renderEntry(entry, date));
    });
    return timeline;
  }

  function renderEntry(entry, date) {
    const item = el('div', { class: 'timeline-item' });
    const timeCol = el('div', { class: 'timeline-item__time-col' });
    timeCol.appendChild(el('div', { class: 'timeline-item__dot' }));
    timeCol.appendChild(el('div', { class: 'timeline-item__time' }, formatTime12h(entry.time)));
    item.appendChild(timeCol);

    const card = el('div', { class: 'timeline-item__card' });
    const row = el('div', { class: 'timeline-item__row' });
    const textCol = el('div', {});
    textCol.appendChild(el('div', { class: 'timeline-item__title' }, entry.activity));
    if (entry.remarks) {
      textCol.appendChild(el('div', { class: 'timeline-item__remarks' }, entry.remarks));
    }
    row.appendChild(textCol);

    const actions = el('div', { class: 'check-item__actions' });
    const editBtn = el('button', { class: 'icon-btn', 'aria-label': 'Edit activity', onClick: () => openItemForm(entry) });
    editBtn.innerHTML = icon('edit');
    const delBtn = el('button', { class: 'icon-btn', 'aria-label': 'Delete activity', onClick: () => handleDelete(entry) });
    delBtn.innerHTML = icon('trash');
    actions.appendChild(editBtn);
    actions.appendChild(delBtn);
    row.appendChild(actions);

    card.appendChild(row);
    item.appendChild(card);
    return item;
  }

  async function handleDelete(entry) {
    const ok = await confirmDialog({
      title: 'Delete this activity?',
      message: `"${entry.activity}" at ${formatTime12h(entry.time)} will be removed.`,
    });
    if (!ok) return;
    await db.deleteActivity(entry.id);
    showToast('Activity deleted');
    render();
  }

  function openItemForm(existing = null) {
    const date = getCurrentDate();
    openSheet((close) => {
      const wrap = el('div');
      wrap.appendChild(el('h3', { class: 'sheet__title' }, existing ? 'Edit activity' : 'New activity'));

      const timeField = el('div', { class: 'field' });
      timeField.appendChild(el('label', { for: 'activity-time-input' }, 'Time'));
      const timeInput = el('input', {
        type: 'time',
        id: 'activity-time-input',
        value: existing ? existing.time : currentTimeHHMM(),
      });
      timeField.appendChild(timeInput);
      wrap.appendChild(timeField);

      const nameField = el('div', { class: 'field' });
      nameField.appendChild(el('label', { for: 'activity-name-input' }, 'Activity'));
      const nameInput = el('input', {
        type: 'text',
        id: 'activity-name-input',
        placeholder: 'e.g. Coding',
        maxlength: '120',
        value: existing ? existing.activity : '',
      });
      nameField.appendChild(nameInput);
      const nameError = el('div', { class: 'field__error' }, 'Please enter an activity.');
      nameField.appendChild(nameError);
      wrap.appendChild(nameField);

      const remarksField = el('div', { class: 'field' });
      remarksField.appendChild(el('label', { for: 'activity-remarks-input' }, 'Remarks (optional)'));
      const remarksInput = el('textarea', {
        id: 'activity-remarks-input',
        placeholder: 'Any notes…',
        maxlength: '300',
      });
      remarksInput.value = existing ? (existing.remarks || '') : '';
      remarksField.appendChild(remarksInput);
      wrap.appendChild(remarksField);

      const actions = el('div', { class: 'sheet__actions' });
      actions.appendChild(el('button', { class: 'btn btn-secondary btn-block', onClick: close }, 'Cancel'));
      const saveBtn = el('button', {
        class: 'btn btn-primary btn-block',
        onClick: async () => {
          const activity = nameInput.value.trim();
          if (!activity) {
            nameField.classList.add('has-error');
            nameInput.focus();
            return;
          }
          const time = timeInput.value || currentTimeHHMM();
          const remarks = remarksInput.value.trim();
          if (existing) {
            await db.updateActivity(existing.id, { time, activity, remarks });
            showToast('Activity updated');
          } else {
            await db.addActivity(date, { time, activity, remarks });
            showToast('Activity added');
          }
          close();
          render();
        },
      }, 'Save');
      actions.appendChild(saveBtn);
      wrap.appendChild(actions);

      nameInput.addEventListener('input', () => nameField.classList.remove('has-error'));

      return wrap;
    });
  }

  return { root, render };
}
