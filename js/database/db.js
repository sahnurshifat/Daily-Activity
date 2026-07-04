// ============================================================================
// db.js — IndexedDB access layer
// Database: daily_activity_tracker
// Stores:
//   checklistItems   { id, name, createdAt }                (definitions, permanent)
//   checklistStatus   { id: `${date}_${itemId}`, date, itemId, done }
//   activities        { id, date, time, activity, remarks }
//   reminders         { id, date, time, title, notes, done }
// ============================================================================

const DB_NAME = 'daily_activity_tracker';
const DB_VERSION = 1;

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains('checklistItems')) {
        const store = db.createObjectStore('checklistItems', { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt');
      }

      if (!db.objectStoreNames.contains('checklistStatus')) {
        const store = db.createObjectStore('checklistStatus', { keyPath: 'id' });
        store.createIndex('date', 'date');
      }

      if (!db.objectStoreNames.contains('activities')) {
        const store = db.createObjectStore('activities', { keyPath: 'id' });
        store.createIndex('date', 'date');
      }

      if (!db.objectStoreNames.contains('reminders')) {
        const store = db.createObjectStore('reminders', { keyPath: 'id' });
        store.createIndex('date', 'date');
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx(storeName, mode = 'readonly') {
  return openDB().then((db) => db.transaction(storeName, mode).objectStore(storeName));
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function genId() {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

// ---------------------------------------------------------------------------
// Checklist item definitions (permanent, not per-date)
// ---------------------------------------------------------------------------

export async function getChecklistItems() {
  const store = await tx('checklistItems');
  const items = await reqToPromise(store.getAll());
  return items.sort((a, b) => a.createdAt - b.createdAt);
}

export async function addChecklistItem(name) {
  const store = await tx('checklistItems', 'readwrite');
  const item = { id: genId(), name, createdAt: Date.now() };
  await reqToPromise(store.add(item));
  return item;
}

export async function updateChecklistItem(id, name) {
  const store = await tx('checklistItems', 'readwrite');
  const item = await reqToPromise(store.get(id));
  if (!item) return null;
  item.name = name;
  await reqToPromise(store.put(item));
  return item;
}

export async function deleteChecklistItem(id) {
  const store = await tx('checklistItems', 'readwrite');
  await reqToPromise(store.delete(id));
  // also clean up any status rows referencing this item
  const statusStore = await tx('checklistStatus', 'readwrite');
  const all = await reqToPromise(statusStore.getAll());
  const toDelete = all.filter((s) => s.itemId === id);
  for (const row of toDelete) {
    await reqToPromise(statusStore.delete(row.id));
  }
}

// ---------------------------------------------------------------------------
// Checklist status (per date)
// ---------------------------------------------------------------------------

export async function getChecklistStatusForDate(date) {
  const store = await tx('checklistStatus');
  const index = store.index('date');
  const rows = await reqToPromise(index.getAll(IDBKeyRange.only(date)));
  const map = {};
  rows.forEach((r) => { map[r.itemId] = r.done; });
  return map;
}

export async function setChecklistStatus(date, itemId, done) {
  const store = await tx('checklistStatus', 'readwrite');
  const id = `${date}_${itemId}`;
  await reqToPromise(store.put({ id, date, itemId, done }));
}

// ---------------------------------------------------------------------------
// Activities
// ---------------------------------------------------------------------------

export async function getActivitiesForDate(date) {
  const store = await tx('activities');
  const index = store.index('date');
  const rows = await reqToPromise(index.getAll(IDBKeyRange.only(date)));
  return rows.sort((a, b) => a.time.localeCompare(b.time));
}

export async function addActivity(date, { time, activity, remarks }) {
  const store = await tx('activities', 'readwrite');
  const row = { id: genId(), date, time, activity, remarks: remarks || '' };
  await reqToPromise(store.add(row));
  return row;
}

export async function updateActivity(id, fields) {
  const store = await tx('activities', 'readwrite');
  const row = await reqToPromise(store.get(id));
  if (!row) return null;
  Object.assign(row, fields);
  await reqToPromise(store.put(row));
  return row;
}

export async function deleteActivity(id) {
  const store = await tx('activities', 'readwrite');
  await reqToPromise(store.delete(id));
}

// ---------------------------------------------------------------------------
// Reminders
// ---------------------------------------------------------------------------

export async function getRemindersForDate(date) {
  const store = await tx('reminders');
  const index = store.index('date');
  const rows = await reqToPromise(index.getAll(IDBKeyRange.only(date)));
  return rows.sort((a, b) => a.time.localeCompare(b.time));
}

export async function addReminder(date, { time, title, notes }) {
  const store = await tx('reminders', 'readwrite');
  const row = { id: genId(), date, time, title, notes: notes || '', done: false };
  await reqToPromise(store.add(row));
  return row;
}

export async function updateReminder(id, fields) {
  const store = await tx('reminders', 'readwrite');
  const row = await reqToPromise(store.get(id));
  if (!row) return null;
  Object.assign(row, fields);
  await reqToPromise(store.put(row));
  return row;
}

export async function deleteReminder(id) {
  const store = await tx('reminders', 'readwrite');
  await reqToPromise(store.delete(id));
}

// ---------------------------------------------------------------------------
// Backup / restore
// ---------------------------------------------------------------------------

export async function exportAllData() {
  const db = await openDB();
  const storeNames = ['checklistItems', 'checklistStatus', 'activities', 'reminders'];
  const data = { version: DB_VERSION, exportedAt: new Date().toISOString() };
  for (const name of storeNames) {
    const store = db.transaction(name).objectStore(name);
    data[name] = await reqToPromise(store.getAll());
  }
  return data;
}

export async function importAllData(data) {
  const db = await openDB();
  const storeNames = ['checklistItems', 'checklistStatus', 'activities', 'reminders'];
  for (const name of storeNames) {
    if (!Array.isArray(data[name])) continue;
    const store = db.transaction(name, 'readwrite').objectStore(name);
    await reqToPromise(store.clear());
    for (const row of data[name]) {
      store.put(row);
    }
  }
}

export async function clearAllData() {
  const db = await openDB();
  const storeNames = ['checklistItems', 'checklistStatus', 'activities', 'reminders'];
  for (const name of storeNames) {
    const store = db.transaction(name, 'readwrite').objectStore(name);
    await reqToPromise(store.clear());
  }
}
