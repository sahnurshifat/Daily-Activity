// ============================================================================
// checklist.js — Daily Checklist view
// ============================================================================

import * as db from '../database/db.js';
import { el, clear, showToast } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { openSheet, confirmDialog } from './sheet.js';

export function createChecklistView({ getCurrentDate }) {
  const root = el('section', { class: 'view', id: 'view-checklist', role: 'tabpanel', 'aria-labelledby': 'nav-checklist' });

  async function render() {
    clear(root);
    const date = getCurrentDate();
    const [items, statusMap] = await Promise.all([
      db.getChecklistItems(),
      db.getChecklistStatusForDate(date),
    ]);

    const doneCount = items.filter((i) => statusMap[i.id]).length;

    const heading = el('div', { class: 'view-heading' }, [
      el('h2', {}, 'Daily Checklist'),
      items.length
        ? el('span', { class: 'progress-chip' }, `${doneCount}/${items.length}`)
        : null,
    ]);
    root.appendChild(heading);

    if (items.length === 0) {
      root.appendChild(emptyState());
    } else {
      const list = el('div', { class: 'list' });
      items.forEach((item) => {
        list.appendChild(renderItem(item, !!statusMap[item.id], date));
      });
      root.appendChild(list);
    }

    const fab = el('button', {
      class: 'fab',
      'aria-label': 'Add checklist item',
      onClick: () => openItemForm(),
    });
    fab.innerHTML = icon('plus');
    root.appendChild(fab);
  }

  function emptyState() {
    const wrap = el('div', { class: 'empty-state' });
    wrap.innerHTML = icon('checklist');
    wrap.appendChild(el('div', { class: 'empty-state__title' }, 'No checklist items yet'));
    wrap.appendChild(el('div', { class: 'empty-state__sub' }, 'Add habits you want to repeat every day, like Exercise or Read.'));
    return wrap;
  }

  function renderItem(item, done, date) {
    const row = el('div', { class: `card check-item${done ? ' is-done' : ''}` });

    const box = el('button', {
      class: 'check-item__box',
      'aria-pressed': String(done),
      'aria-label': `Mark ${item.name} as ${done ? 'not done' : 'done'}`,
      onClick: async () => {
        const nowDone = !row.classList.contains('is-done');
        row.classList.toggle('is-done', nowDone);
        box.setAttribute('aria-pressed', String(nowDone));
        await db.setChecklistStatus(date, item.id, nowDone);
        render();
      },
    });
    box.innerHTML = icon('check');

    const name = el('div', { class: 'check-item__name' }, item.name);

    const actions = el('div', { class: 'check-item__actions' });
    const editBtn = el('button', { class: 'icon-btn', 'aria-label': `Edit ${item.name}`, onClick: () => openItemForm(item) });
    editBtn.innerHTML = icon('edit');
    const delBtn = el('button', { class: 'icon-btn', 'aria-label': `Delete ${item.name}`, onClick: () => handleDelete(item) });
    delBtn.innerHTML = icon('trash');
    actions.appendChild(editBtn);
    actions.appendChild(delBtn);

    row.appendChild(box);
    row.appendChild(name);
    row.appendChild(actions);
    return row;
  }

  async function handleDelete(item) {
    const ok = await confirmDialog({
      title: 'Delete this item?',
      message: `"${item.name}" will be removed from your checklist for every day.`,
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    await db.deleteChecklistItem(item.id);
    showToast('Checklist item deleted');
    render();
  }

  function openItemForm(existing = null) {
    openSheet((close) => {
      const wrap = el('div');
      wrap.appendChild(el('h3', { class: 'sheet__title' }, existing ? 'Edit item' : 'New checklist item'));

      const field = el('div', { class: 'field' });
      field.appendChild(el('label', { for: 'checklist-name-input' }, 'Task name'));
      const input = el('input', {
        type: 'text',
        id: 'checklist-name-input',
        placeholder: 'e.g. Exercise',
        maxlength: '80',
        value: existing ? existing.name : '',
      });
      field.appendChild(input);
      const error = el('div', { class: 'field__error' }, 'Please enter a task name.');
      field.appendChild(error);
      wrap.appendChild(field);

      const actions = el('div', { class: 'sheet__actions' });
      actions.appendChild(el('button', { class: 'btn btn-secondary btn-block', onClick: close }, 'Cancel'));
      const saveBtn = el('button', {
        class: 'btn btn-primary btn-block',
        onClick: async () => {
          const value = input.value.trim();
          if (!value) {
            field.classList.add('has-error');
            input.focus();
            return;
          }
          if (existing) {
            await db.updateChecklistItem(existing.id, value);
            showToast('Checklist item updated');
          } else {
            await db.addChecklistItem(value);
            showToast('Checklist item added');
          }
          close();
          render();
        },
      }, 'Save');
      actions.appendChild(saveBtn);
      wrap.appendChild(actions);

      input.addEventListener('input', () => field.classList.remove('has-error'));
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') saveBtn.click(); });

      return wrap;
    });
  }

  return { root, render };
}
