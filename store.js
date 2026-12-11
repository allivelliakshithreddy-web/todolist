export const PRIORITIES = ['high', 'medium', 'low'];

export const DEFAULT_CATEGORIES = ['Work', 'Personal', 'Study', 'Health', 'Errands'];

export const PRIORITY_WEIGHT = {
  high: 3,
  medium: 2,
  low: 1,
};

export function createId(prefix = 'task') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getTodayISO(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isOverdue(task, todayISO = getTodayISO()) {
  return Boolean(task.dueDate && !task.completed && task.dueDate < todayISO);
}

export function isDueToday(task, todayISO = getTodayISO()) {
  return Boolean(task.dueDate && task.dueDate === todayISO);
}

export function normalizeTaskInput(input = {}) {
  const title = String(input.title ?? '').trim();
  if (!title) {
    throw new Error('Task title cannot be empty.');
  }

  const priority = PRIORITIES.includes(input.priority) ? input.priority : 'medium';
  const category = String(input.category ?? 'Personal').trim() || 'Personal';
  const dueDate = input.dueDate ? String(input.dueDate).slice(0, 10) : '';
  const notes = String(input.notes ?? '').trim();

  const subtasks = Array.isArray(input.subtasks)
    ? input.subtasks
        .map((st) => ({
          id: st.id || createId('sub'),
          title: String(st.title ?? '').trim(),
          completed: Boolean(st.completed),
        }))
        .filter((st) => st.title.length > 0)
    : [];

  return { title, priority, category, dueDate, notes, subtasks };
}

export function createTask(input, nowISO = new Date().toISOString()) {
  const normalized = normalizeTaskInput(input);
  return {
    id: input.id || createId('task'),
    title: normalized.title,
    notes: normalized.notes,
    priority: normalized.priority,
    category: normalized.category,
    dueDate: normalized.dueDate,
    subtasks: normalized.subtasks,
    completed: Boolean(input.completed),
    completedAt: input.completed ? input.completedAt || nowISO : null,
    createdAt: input.createdAt || nowISO,
    updatedAt: nowISO,
    order: typeof input.order === 'number' ? input.order : 0,
  };
}

export function addTask(tasks, input, nowISO = new Date().toISOString()) {
  const minOrder = tasks.reduce((min, t) => Math.min(min, t.order ?? 0), 0);
  const newTask = createTask({ ...input, order: minOrder - 1 }, nowISO);
  return [newTask, ...tasks];
}

export function updateTask(tasks, taskId, patch, nowISO = new Date().toISOString()) {
  return tasks.map((task) => {
    if (task.id !== taskId) return task;

    const merged = {
      ...task,
      ...patch,
    };

    const normalized = normalizeTaskInput(merged);
    const completed = patch.completed !== undefined ? Boolean(patch.completed) : task.completed;
    const completedAt = completed ? task.completedAt || nowISO : null;

    return {
      ...task,
      ...normalized,
      completed,
      completedAt,
      updatedAt: nowISO,
    };
  });
}

export function toggleTask(tasks, taskId, nowISO = new Date().toISOString()) {
  return tasks.map((task) => {
    if (task.id !== taskId) return task;
    const completed = !task.completed;
    return {
      ...task,
      completed,
      completedAt: completed ? nowISO : null,
      updatedAt: nowISO,
    };
  });
}

export function toggleSubtask(tasks, taskId, subtaskId, nowISO = new Date().toISOString()) {
  return tasks.map((task) => {
    if (task.id !== taskId) return task;
    const subtasks = task.subtasks.map((st) =>
      st.id === subtaskId ? { ...st, completed: !st.completed } : st
    );
    return { ...task, subtasks, updatedAt: nowISO };
  });
}

export function deleteTask(tasks, taskId) {
  return tasks.filter((task) => task.id !== taskId);
}

export function clearCompleted(tasks) {
  return tasks.filter((task) => !task.completed);
}

export function duplicateTask(tasks, taskId, nowISO = new Date().toISOString()) {
  const idx = tasks.findIndex((t) => t.id === taskId);
  if (idx === -1) return tasks;
  const source = tasks[idx];
  const copy = createTask(
    {
      ...source,
      id: createId('task'),
      title: `${source.title} (Copy)`,
      completed: false,
      completedAt: null,
      subtasks: source.subtasks.map((s) => ({ ...s, id: createId('sub'), completed: false })),
      order: source.order + 0.5,
    },
    nowISO
  );
  const next = [...tasks];
  next.splice(idx + 1, 0, copy);
  return normalizeOrder(next);
}

export function bulkAction(tasks, selectedIds, action, value, nowISO = new Date().toISOString()) {
  const idSet = new Set(selectedIds);
  if (idSet.size === 0) return tasks;

  if (action === 'delete') {
    return tasks.filter((t) => !idSet.has(t.id));
  }

  return tasks.map((t) => {
    if (!idSet.has(t.id)) return t;
    if (action === 'complete') {
      return { ...t, completed: true, completedAt: t.completedAt || nowISO, updatedAt: nowISO };
    }
    if (action === 'uncomplete') {
      return { ...t, completed: false, completedAt: null, updatedAt: nowISO };
    }
    if (action === 'priority' && PRIORITIES.includes(value)) {
      return { ...t, priority: value, updatedAt: nowISO };
    }
    if (action === 'category' && String(value || '').trim()) {
      return { ...t, category: String(value).trim(), updatedAt: nowISO };
    }
    return t;
  });
}

export function normalizeOrder(tasks) {
  return tasks.map((task, idx) => ({ ...task, order: idx }));
}

export function reorderTasks(tasks, draggedId, targetId) {
  if (draggedId === targetId) return tasks;
  const ordered = [...tasks].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const fromIndex = ordered.findIndex((t) => t.id === draggedId);
  const toIndex = ordered.findIndex((t) => t.id === targetId);
  if (fromIndex === -1 || toIndex === -1) return tasks;

  const [moved] = ordered.splice(fromIndex, 1);
  ordered.splice(toIndex, 0, moved);
  return normalizeOrder(ordered);
}

export function filterAndSortTasks(tasks, criteria = {}, todayISO = getTodayISO()) {
  const {
    search = '',
    status = 'all',
    priority = 'all',
    category = 'all',
    sortBy = 'manual',
  } = criteria;

  const query = search.trim().toLowerCase();

  const filtered = tasks.filter((task) => {
    if (status === 'active' && task.completed) return false;
    if (status === 'completed' && !task.completed) return false;
    if (status === 'today' && !isDueToday(task, todayISO)) return false;
    if (status === 'overdue' && !isOverdue(task, todayISO)) return false;

    if (priority !== 'all' && task.priority !== priority) return false;
    if (category !== 'all' && task.category.toLowerCase() !== category.toLowerCase()) return false;

    if (query) {
      const haystacks = [
        task.title,
        task.notes,
        task.category,
        ...task.subtasks.map((s) => s.title),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystacks.includes(query)) return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === 'priority') {
      const diff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (diff !== 0) return diff;
    } else if (sortBy === 'dueDate') {
      if (a.dueDate && b.dueDate) {
        const cmp = a.dueDate.localeCompare(b.dueDate);
        if (cmp !== 0) return cmp;
      } else if (a.dueDate) {
        return -1;
      } else if (b.dueDate) {
        return 1;
      }
    } else if (sortBy === 'title') {
      const cmp = a.title.localeCompare(b.title);
      if (cmp !== 0) return cmp;
    } else if (sortBy === 'created') {
      const cmp = b.createdAt.localeCompare(a.createdAt);
      if (cmp !== 0) return cmp;
    }

    return (a.order ?? 0) - (b.order ?? 0);
  });
}

export function computeStats(tasks, todayISO = getTodayISO()) {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.completed).length;
  const active = total - completed;
  const overdue = tasks.filter((t) => isOverdue(t, todayISO)).length;
  const today = tasks.filter((t) => isDueToday(t, todayISO) && !t.completed).length;
  const completionRate = total === 0 ? 0 : Math.round((completed / total) * 100);

  return { total, active, completed, overdue, today, completionRate };
}

export function serializeTasks(tasks) {
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), tasks }, null, 2);
}

export function parseImportedTasks(jsonString) {
  const parsed = JSON.parse(jsonString);
  const rawList = Array.isArray(parsed) ? parsed : parsed?.tasks;
  if (!Array.isArray(rawList)) {
    throw new Error('Invalid JSON format: expected an array of tasks.');
  }
  return normalizeOrder(rawList.map((item) => createTask(item)));
}

export function getSampleTasks(todayISO = getTodayISO()) {
  const tomorrow = shiftDateISO(todayISO, 1);
  const yesterday = shiftDateISO(todayISO, -1);
  const nextWeek = shiftDateISO(todayISO, 5);

  return normalizeOrder([
    createTask({
      id: 'sample_1',
      title: 'Finalize Q4 product roadmap',
      notes: 'Review engineering estimates and confirm milestone dates with design.',
      priority: 'high',
      category: 'Work',
      dueDate: todayISO,
      subtasks: [
        { id: 's1', title: 'Audit open feature requests', completed: true },
        { id: 's2', title: 'Draft timeline slide deck', completed: false },
        { id: 's3', title: 'Send calendar invite to leads', completed: false },
      ],
    }),
    createTask({
      id: 'sample_2',
      title: 'Pay electricity & internet bills',
      notes: 'Check autopay confirmation receipt after payment.',
      priority: 'high',
      category: 'Errands',
      dueDate: yesterday,
      subtasks: [],
    }),
    createTask({
      id: 'sample_3',
      title: '30-minute strength & mobility workout',
      notes: 'Warmup + kettlebell circuit + stretching.',
      priority: 'medium',
      category: 'Health',
      dueDate: todayISO,
      completed: true,
      subtasks: [],
    }),
    createTask({
      id: 'sample_4',
      title: 'Read chapters 4–5 of Designing Data-Intensive Applications',
      notes: 'Take notes on replication lag and quorum consistency.',
      priority: 'low',
      category: 'Study',
      dueDate: nextWeek,
      subtasks: [
        { id: 's4', title: 'Chapter 4: Encoding & Evolution', completed: true },
        { id: 's5', title: 'Chapter 5: Replication', completed: false },
      ],
    }),
    createTask({
      id: 'sample_5',
      title: 'Weekly grocery run',
      notes: 'Oats, avocados, coffee beans, sparkling water, spinach.',
      priority: 'medium',
      category: 'Personal',
      dueDate: tomorrow,
      subtasks: [],
    }),
  ]);
}

function shiftDateISO(isoDate, deltaDays) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return getTodayISO(dt);
}
