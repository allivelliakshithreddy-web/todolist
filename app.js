import {
  DEFAULT_CATEGORIES,
  addTask,
  bulkAction,
  clearCompleted,
  computeStats,
  createId,
  deleteTask,
  duplicateTask,
  filterAndSortTasks,
  getSampleTasks,
  getTodayISO,
  isDueToday,
  isOverdue,
  parseImportedTasks,
  reorderTasks,
  serializeTasks,
  toggleSubtask,
  toggleTask,
  updateTask,
} from './store.js';

const STORAGE_KEY = 'taskflow.tasks.v1';
const THEME_KEY = 'taskflow.theme.v1';

const state = {
  tasks: loadTasks(),
  filters: {
    status: 'all',
    search: '',
    priority: 'all',
    category: 'all',
    sortBy: 'manual',
  },
  selectMode: false,
  selectedIds: new Set(),
  draftSubtasks: [],
  editSubtasks: [],
  draggedId: null,
  undoSnapshot: null,
  toastTimer: null,
};

const els = {
  themeBtn: document.getElementById('btn-theme'),
  exportBtn: document.getElementById('btn-export'),
  importBtn: document.getElementById('btn-import'),
  importInput: document.getElementById('file-import'),
  sampleBtn: document.getElementById('btn-sample'),

  statTotal: document.getElementById('stat-total'),
  statActive: document.getElementById('stat-active'),
  statToday: document.getElementById('stat-today'),
  statOverdue: document.getElementById('stat-overdue'),
  statCompleted: document.getElementById('stat-completed'),
  statRate: document.getElementById('stat-rate'),
  progressFill: document.getElementById('progress-fill'),
  progressWrap: document.getElementById('progress-bar-wrap'),

  taskForm: document.getElementById('task-form'),
  newTitle: document.getElementById('new-title'),
  newPriority: document.getElementById('new-priority'),
  newCategory: document.getElementById('new-category'),
  newDueDate: document.getElementById('new-due-date'),
  newNotes: document.getElementById('new-notes'),
  toggleDetailsBtn: document.getElementById('btn-toggle-details'),
  composerDetails: document.getElementById('composer-details'),
  newSubtaskInput: document.getElementById('new-subtask-input'),
  addDraftSubtaskBtn: document.getElementById('btn-add-draft-subtask'),
  draftSubtaskList: document.getElementById('draft-subtask-list'),

  categoryDatalist: document.getElementById('category-options'),
  statusTabs: document.querySelectorAll('.tab'),
  countAll: document.getElementById('count-all'),
  countActive: document.getElementById('count-active'),
  countToday: document.getElementById('count-today'),
  countOverdue: document.getElementById('count-overdue'),
  countCompleted: document.getElementById('count-completed'),

  searchInput: document.getElementById('search-input'),
  filterPriority: document.getElementById('filter-priority'),
  filterCategory: document.getElementById('filter-category'),
  sortBy: document.getElementById('sort-by'),
  selectModeBtn: document.getElementById('btn-select-mode'),
  clearCompletedBtn: document.getElementById('btn-clear-completed'),

  bulkBar: document.getElementById('bulk-bar'),
  bulkCount: document.getElementById('bulk-count'),
  selectAllBtn: document.getElementById('btn-select-all'),
  bulkCompleteBtn: document.getElementById('bulk-complete'),
  bulkUncompleteBtn: document.getElementById('bulk-uncomplete'),
  bulkPrioritySelect: document.getElementById('bulk-priority'),
  bulkDeleteBtn: document.getElementById('bulk-delete'),
  bulkCancelBtn: document.getElementById('bulk-cancel'),

  taskList: document.getElementById('task-list'),
  emptyState: document.getElementById('empty-state'),
  resetFiltersBtn: document.getElementById('btn-reset-filters'),

  editModal: document.getElementById('edit-modal'),
  editForm: document.getElementById('edit-form'),
  editId: document.getElementById('edit-id'),
  editTitle: document.getElementById('edit-title'),
  editPriority: document.getElementById('edit-priority'),
  editCategory: document.getElementById('edit-category'),
  editDueDate: document.getElementById('edit-due-date'),
  editNotes: document.getElementById('edit-notes'),
  editSubtaskInput: document.getElementById('edit-subtask-input'),
  addEditSubtaskBtn: document.getElementById('btn-add-edit-subtask'),
  editSubtaskList: document.getElementById('edit-subtask-list'),
  closeModalBtn: document.getElementById('btn-close-modal'),
  cancelEditBtn: document.getElementById('btn-cancel-edit'),

  toast: document.getElementById('toast'),
  toastMessage: document.getElementById('toast-message'),
  toastUndo: document.getElementById('toast-undo'),
};

function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const sample = getSampleTasks();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sample));
      return sample;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : getSampleTasks();
  } catch {
    return getSampleTasks();
  }
}

function saveTasks(nextTasks) {
  state.tasks = nextTasks;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextTasks));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY) || 'light';
  applyTheme(saved);
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  els.themeBtn.textContent = theme === 'dark' ? '☀️' : '🌙';
  localStorage.setItem(THEME_KEY, theme);
}

function showToast(message, undoTasks = null) {
  clearTimeout(state.toastTimer);
  state.undoSnapshot = undoTasks;
  els.toastMessage.textContent = message;
  els.toastUndo.hidden = !undoTasks;
  els.toast.hidden = false;
  state.toastTimer = setTimeout(() => {
    els.toast.hidden = true;
    state.undoSnapshot = null;
  }, 5000);
}

function getAllCategories() {
  const set = new Set(DEFAULT_CATEGORIES);
  for (const task of state.tasks) {
    if (task.category) set.add(task.category);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

function renderCategoryOptions() {
  const categories = getAllCategories();
  els.categoryDatalist.innerHTML = categories
    .map((cat) => `<option value="${escapeHtml(cat)}"></option>`)
    .join('');

  const currentVal = els.filterCategory.value;
  els.filterCategory.innerHTML =
    '<option value="all">All Categories</option>' +
    categories
      .map((cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`)
      .join('');
  if (categories.includes(currentVal) || currentVal === 'all') {
    els.filterCategory.value = currentVal;
  } else {
    els.filterCategory.value = 'all';
    state.filters.category = 'all';
  }
}

function renderStatsAndCounts() {
  const todayISO = getTodayISO();
  const stats = computeStats(state.tasks, todayISO);

  els.statTotal.textContent = String(stats.total);
  els.statActive.textContent = String(stats.active);
  els.statToday.textContent = String(stats.today);
  els.statOverdue.textContent = String(stats.overdue);
  els.statCompleted.textContent = String(stats.completed);
  els.statRate.textContent = `${stats.completionRate}%`;
  els.progressFill.style.width = `${stats.completionRate}%`;
  els.progressWrap.setAttribute('aria-valuenow', String(stats.completionRate));

  const dueTodayTotal = state.tasks.filter((t) => isDueToday(t, todayISO)).length;
  els.countAll.textContent = String(stats.total);
  els.countActive.textContent = String(stats.active);
  els.countToday.textContent = String(dueTodayTotal);
  els.countOverdue.textContent = String(stats.overdue);
  els.countCompleted.textContent = String(stats.completed);
}

function renderDraftSubtasks() {
  els.draftSubtaskList.innerHTML = state.draftSubtasks
    .map(
      (st) => `
      <li class="draft-subtask-item">
        <span>${escapeHtml(st.title)}</span>
        <button type="button" class="icon-action delete" data-remove-draft="${st.id}">Remove</button>
      </li>
    `
    )
    .join('');
}

function renderEditSubtasks() {
  els.editSubtaskList.innerHTML = state.editSubtasks
    .map(
      (st) => `
      <li class="draft-subtask-item">
        <label>
          <input type="checkbox" data-toggle-edit-sub="${st.id}" ${st.completed ? 'checked' : ''} />
          <span>${escapeHtml(st.title)}</span>
        </label>
        <button type="button" class="icon-action delete" data-remove-edit-sub="${st.id}">Remove</button>
      </li>
    `
    )
    .join('');
}

function renderBulkBar() {
  els.bulkBar.hidden = !state.selectMode;
  els.selectModeBtn.textContent = state.selectMode ? 'Cancel Select' : 'Select';
  els.bulkCount.textContent = `${state.selectedIds.size} selected`;
}

function formatDueDateBadge(task, todayISO) {
  if (!task.dueDate) return '';
  if (isOverdue(task, todayISO)) {
    return `<span class="pill pill-overdue">Overdue · ${task.dueDate}</span>`;
  }
  if (isDueToday(task, todayISO)) {
    return `<span class="pill pill-today">Due Today</span>`;
  }
  return `<span class="pill">Due ${task.dueDate}</span>`;
}

function renderTasks() {
  const todayISO = getTodayISO();
  const visibleTasks = filterAndSortTasks(state.tasks, state.filters, todayISO);
  const canDrag = state.filters.sortBy === 'manual';

  renderStatsAndCounts();
  renderCategoryOptions();
  renderBulkBar();

  if (visibleTasks.length === 0) {
    els.taskList.innerHTML = '';
    els.emptyState.hidden = false;
    return;
  }

  els.emptyState.hidden = true;
  els.taskList.innerHTML = visibleTasks
    .map((task) => {
      const doneSubCount = task.subtasks.filter((s) => s.completed).length;
      const priorityLabel = task.priority.charAt(0).toUpperCase() + task.priority.slice(1);
      const isSelected = state.selectedIds.has(task.id);

      const subtasksMarkup =
        task.subtasks.length > 0
          ? `
        <div class="subtasks-box">
          <div class="subtasks-summary">
            <span>Subtasks</span>
            <span>${doneSubCount}/${task.subtasks.length} done</span>
          </div>
          <ul class="subtasks-list">
            ${task.subtasks
              .map(
                (st) => `
              <li>
                <label class="subtask-row ${st.completed ? 'done' : ''}">
                  <input type="checkbox" data-subtask-toggle="${st.id}" data-task-id="${task.id}" ${
                  st.completed ? 'checked' : ''
                } />
                  <span>${escapeHtml(st.title)}</span>
                </label>
              </li>
            `
              )
              .join('')}
          </ul>
        </div>
      `
          : '';

      return `
      <li
        class="task-card priority-${task.priority} ${task.completed ? 'completed' : ''}"
        data-task-id="${task.id}"
        draggable="${canDrag}"
      >
        <div class="task-left-controls">
          <span class="drag-handle" title="Drag to reorder" ${canDrag ? '' : 'hidden'}>⋮⋮</span>
          ${
            state.selectMode
              ? `<input type="checkbox" class="bulk-checkbox" data-bulk-id="${task.id}" ${
                  isSelected ? 'checked' : ''
                } aria-label="Select task" />`
              : ''
          }
          <input
            type="checkbox"
            class="task-checkbox"
            data-toggle-id="${task.id}"
            ${task.completed ? 'checked' : ''}
            aria-label="Mark task complete"
          />
        </div>

        <div class="task-body">
          <div class="task-top">
            <h3 class="task-title">${escapeHtml(task.title)}</h3>
            <div class="task-actions">
              <button type="button" class="icon-action" data-edit-id="${task.id}">Edit</button>
              <button type="button" class="icon-action" data-dup-id="${task.id}">Duplicate</button>
              <button type="button" class="icon-action delete" data-del-id="${task.id}">Delete</button>
            </div>
          </div>

          ${task.notes ? `<p class="task-notes">${escapeHtml(task.notes)}</p>` : ''}

          <div class="task-meta">
            <span class="pill pill-${task.priority}">${priorityLabel} Priority</span>
            <span class="pill">${escapeHtml(task.category)}</span>
            ${formatDueDateBadge(task, todayISO)}
          </div>

          ${subtasksMarkup}
        </div>
      </li>
    `;
    })
    .join('');
}

function openEditModal(taskId) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return;
  els.editId.value = task.id;
  els.editTitle.value = task.title;
  els.editPriority.value = task.priority;
  els.editCategory.value = task.category;
  els.editDueDate.value = task.dueDate || '';
  els.editNotes.value = task.notes || '';
  state.editSubtasks = task.subtasks.map((s) => ({ ...s }));
  renderEditSubtasks();
  els.editModal.hidden = false;
  els.editTitle.focus();
}

function closeEditModal() {
  els.editModal.hidden = true;
  state.editSubtasks = [];
  els.editSubtaskInput.value = '';
}

function addDraftSubtask() {
  const title = els.newSubtaskInput.value.trim();
  if (!title) return;
  state.draftSubtasks.push({ id: createId('sub'), title, completed: false });
  els.newSubtaskInput.value = '';
  renderDraftSubtasks();
  els.newSubtaskInput.focus();
}

function addEditSubtask() {
  const title = els.editSubtaskInput.value.trim();
  if (!title) return;
  state.editSubtasks.push({ id: createId('sub'), title, completed: false });
  els.editSubtaskInput.value = '';
  renderEditSubtasks();
  els.editSubtaskInput.focus();
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* Event Bindings */
els.themeBtn.addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark');
});

els.toggleDetailsBtn.addEventListener('click', () => {
  const isHidden = els.composerDetails.hidden;
  els.composerDetails.hidden = !isHidden;
  els.toggleDetailsBtn.setAttribute('aria-expanded', String(isHidden));
  els.toggleDetailsBtn.textContent = isHidden ? '− Details' : '+ Details';
});

els.addDraftSubtaskBtn.addEventListener('click', addDraftSubtask);
els.newSubtaskInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    addDraftSubtask();
  }
});

els.draftSubtaskList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-remove-draft]');
  if (!btn) return;
  const id = btn.dataset.removeDraft;
  state.draftSubtasks = state.draftSubtasks.filter((s) => s.id !== id);
  renderDraftSubtasks();
});

els.taskForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const title = els.newTitle.value.trim();
  if (!title) return;

  const next = addTask(state.tasks, {
    title,
    priority: els.newPriority.value,
    category: els.newCategory.value,
    dueDate: els.newDueDate.value,
    notes: els.newNotes.value,
    subtasks: state.draftSubtasks,
  });

  saveTasks(next);
  els.newTitle.value = '';
  els.newNotes.value = '';
  els.newDueDate.value = '';
  state.draftSubtasks = [];
  renderDraftSubtasks();
  renderTasks();
  showToast('Task added.');
});

els.statusTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    state.filters.status = tab.dataset.status;
    els.statusTabs.forEach((t) => {
      const active = t === tab;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    renderTasks();
  });
});

els.searchInput.addEventListener('input', (e) => {
  state.filters.search = e.target.value;
  renderTasks();
});

els.filterPriority.addEventListener('change', (e) => {
  state.filters.priority = e.target.value;
  renderTasks();
});

els.filterCategory.addEventListener('change', (e) => {
  state.filters.category = e.target.value;
  renderTasks();
});

els.sortBy.addEventListener('change', (e) => {
  state.filters.sortBy = e.target.value;
  renderTasks();
});

els.resetFiltersBtn.addEventListener('click', () => {
  state.filters = { status: 'all', search: '', priority: 'all', category: 'all', sortBy: 'manual' };
  els.searchInput.value = '';
  els.filterPriority.value = 'all';
  els.filterCategory.value = 'all';
  els.sortBy.value = 'manual';
  els.statusTabs.forEach((t) => {
    const active = t.dataset.status === 'all';
    t.classList.toggle('active', active);
    t.setAttribute('aria-selected', String(active));
  });
  renderTasks();
});

els.clearCompletedBtn.addEventListener('click', () => {
  const completedCount = state.tasks.filter((t) => t.completed).length;
  if (completedCount === 0) {
    showToast('No completed tasks to clear.');
    return;
  }
  const previous = state.tasks;
  saveTasks(clearCompleted(state.tasks));
  state.selectedIds.clear();
  renderTasks();
  showToast(`Cleared ${completedCount} completed task(s).`, previous);
});

els.selectModeBtn.addEventListener('click', () => {
  state.selectMode = !state.selectMode;
  if (!state.selectMode) state.selectedIds.clear();
  renderTasks();
});

els.bulkCancelBtn.addEventListener('click', () => {
  state.selectMode = false;
  state.selectedIds.clear();
  renderTasks();
});

els.selectAllBtn.addEventListener('click', () => {
  const visible = filterAndSortTasks(state.tasks, state.filters);
  const allSelected = visible.every((t) => state.selectedIds.has(t.id));
  if (allSelected) {
    visible.forEach((t) => state.selectedIds.delete(t.id));
  } else {
    visible.forEach((t) => state.selectedIds.add(t.id));
  }
  renderTasks();
});

els.bulkCompleteBtn.addEventListener('click', () => {
  saveTasks(bulkAction(state.tasks, state.selectedIds, 'complete'));
  renderTasks();
});

els.bulkUncompleteBtn.addEventListener('click', () => {
  saveTasks(bulkAction(state.tasks, state.selectedIds, 'uncomplete'));
  renderTasks();
});

els.bulkPrioritySelect.addEventListener('change', (e) => {
  const val = e.target.value;
  if (!val) return;
  saveTasks(bulkAction(state.tasks, state.selectedIds, 'priority', val));
  e.target.value = '';
  renderTasks();
});

els.bulkDeleteBtn.addEventListener('click', () => {
  if (state.selectedIds.size === 0) return;
  const previous = state.tasks;
  const count = state.selectedIds.size;
  saveTasks(bulkAction(state.tasks, state.selectedIds, 'delete'));
  state.selectedIds.clear();
  state.selectMode = false;
  renderTasks();
  showToast(`Deleted ${count} task(s).`, previous);
});

/* Task List Delegation */
els.taskList.addEventListener('change', (e) => {
  const toggleEl = e.target.closest('[data-toggle-id]');
  if (toggleEl) {
    saveTasks(toggleTask(state.tasks, toggleEl.dataset.toggleId));
    renderTasks();
    return;
  }

  const bulkEl = e.target.closest('[data-bulk-id]');
  if (bulkEl) {
    const id = bulkEl.dataset.bulkId;
    if (bulkEl.checked) state.selectedIds.add(id);
    else state.selectedIds.delete(id);
    renderBulkBar();
    return;
  }

  const subEl = e.target.closest('[data-subtask-toggle]');
  if (subEl) {
    saveTasks(toggleSubtask(state.tasks, subEl.dataset.taskId, subEl.dataset.subtaskToggle));
    renderTasks();
  }
});

els.taskList.addEventListener('click', (e) => {
  const editBtn = e.target.closest('[data-edit-id]');
  if (editBtn) {
    openEditModal(editBtn.dataset.editId);
    return;
  }

  const dupBtn = e.target.closest('[data-dup-id]');
  if (dupBtn) {
    saveTasks(duplicateTask(state.tasks, dupBtn.dataset.dupId));
    renderTasks();
    showToast('Task duplicated.');
    return;
  }

  const delBtn = e.target.closest('[data-del-id]');
  if (delBtn) {
    const previous = state.tasks;
    saveTasks(deleteTask(state.tasks, delBtn.dataset.delId));
    state.selectedIds.delete(delBtn.dataset.delId);
    renderTasks();
    showToast('Task deleted.', previous);
  }
});

/* Drag & Drop Reordering */
els.taskList.addEventListener('dragstart', (e) => {
  if (state.filters.sortBy !== 'manual') return;
  const card = e.target.closest('.task-card');
  if (!card) return;
  state.draggedId = card.dataset.taskId;
  card.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
});

els.taskList.addEventListener('dragover', (e) => {
  if (state.filters.sortBy !== 'manual' || !state.draggedId) return;
  e.preventDefault();
  const target = e.target.closest('.task-card');
  els.taskList.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over'));
  if (target && target.dataset.taskId !== state.draggedId) {
    target.classList.add('drag-over');
  }
});

els.taskList.addEventListener('drop', (e) => {
  if (state.filters.sortBy !== 'manual' || !state.draggedId) return;
  e.preventDefault();
  const target = e.target.closest('.task-card');
  if (target && target.dataset.taskId !== state.draggedId) {
    saveTasks(reorderTasks(state.tasks, state.draggedId, target.dataset.taskId));
    renderTasks();
  }
});

els.taskList.addEventListener('dragend', () => {
  state.draggedId = null;
  els.taskList.querySelectorAll('.dragging, .drag-over').forEach((el) => {
    el.classList.remove('dragging', 'drag-over');
  });
});

/* Edit Modal Events */
els.addEditSubtaskBtn.addEventListener('click', addEditSubtask);
els.editSubtaskInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    addEditSubtask();
  }
});

els.editSubtaskList.addEventListener('click', (e) => {
  const removeBtn = e.target.closest('[data-remove-edit-sub]');
  if (removeBtn) {
    const id = removeBtn.dataset.removeEditSub;
    state.editSubtasks = state.editSubtasks.filter((s) => s.id !== id);
    renderEditSubtasks();
  }
});

els.editSubtaskList.addEventListener('change', (e) => {
  const chk = e.target.closest('[data-toggle-edit-sub]');
  if (!chk) return;
  const id = chk.dataset.toggleEditSub;
  state.editSubtasks = state.editSubtasks.map((s) =>
    s.id === id ? { ...s, completed: chk.checked } : s
  );
});

els.editForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const id = els.editId.value;
  saveTasks(
    updateTask(state.tasks, id, {
      title: els.editTitle.value,
      priority: els.editPriority.value,
      category: els.editCategory.value,
      dueDate: els.editDueDate.value,
      notes: els.editNotes.value,
      subtasks: state.editSubtasks,
    })
  );
  closeEditModal();
  renderTasks();
  showToast('Task updated.');
});

els.closeModalBtn.addEventListener('click', closeEditModal);
els.cancelEditBtn.addEventListener('click', closeEditModal);
els.editModal.addEventListener('click', (e) => {
  if (e.target === els.editModal) closeEditModal();
});

/* Export / Import / Sample / Undo */
els.exportBtn.addEventListener('click', () => {
  const blob = new Blob([serializeTasks(state.tasks)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `taskflow-backup-${getTodayISO()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Exported tasks to JSON.');
});

els.importBtn.addEventListener('click', () => els.importInput.click());
els.importInput.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const imported = parseImportedTasks(text);
    const previous = state.tasks;
    saveTasks(imported);
    renderTasks();
    showToast(`Imported ${imported.length} task(s).`, previous);
  } catch (err) {
    showToast(err.message || 'Failed to import JSON.');
  } finally {
    e.target.value = '';
  }
});

els.sampleBtn.addEventListener('click', () => {
  const previous = state.tasks;
  saveTasks(getSampleTasks());
  state.selectedIds.clear();
  renderTasks();
  showToast('Loaded sample tasks.', previous);
});

els.toastUndo.addEventListener('click', () => {
  if (!state.undoSnapshot) return;
  saveTasks(state.undoSnapshot);
  state.undoSnapshot = null;
  els.toast.hidden = true;
  renderTasks();
});

/* Keyboard Shortcuts */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !els.editModal.hidden) {
    closeEditModal();
    return;
  }

  const tag = document.activeElement?.tagName;
  const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  if (isTyping) return;

  if (e.key === '/') {
    e.preventDefault();
    els.searchInput.focus();
  } else if (e.key.toLowerCase() === 'n') {
    e.preventDefault();
    els.newTitle.focus();
  }
});

initTheme();
renderTasks();
