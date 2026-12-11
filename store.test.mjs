import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addTask,
  bulkAction,
  clearCompleted,
  computeStats,
  deleteTask,
  duplicateTask,
  filterAndSortTasks,
  getSampleTasks,
  parseImportedTasks,
  reorderTasks,
  serializeTasks,
  toggleSubtask,
  toggleTask,
  updateTask,
} from './store.js';

const TODAY = '2026-12-11';

test('addTask creates normalized task and rejects empty title', () => {
  assert.throws(() => addTask([], { title: '   ' }), /empty/);

  const tasks = addTask([], {
    title: '  Build dashboard  ',
    priority: 'high',
    category: 'Work',
    dueDate: TODAY,
    notes: 'Include charts',
    subtasks: [{ title: 'Setup layout', completed: false }],
  });

  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].title, 'Build dashboard');
  assert.equal(tasks[0].priority, 'high');
  assert.equal(tasks[0].completed, false);
  assert.equal(tasks[0].subtasks.length, 1);
});

test('toggleTask, updateTask, duplicateTask, and deleteTask work correctly', () => {
  let tasks = addTask([], { title: 'Task A', priority: 'low', subtasks: [{ title: 'Sub 1' }] });
  const id = tasks[0].id;

  tasks = toggleTask(tasks, id, '2026-12-11T10:00:00Z');
  assert.equal(tasks[0].completed, true);
  assert.equal(tasks[0].completedAt, '2026-12-11T10:00:00Z');

  tasks = updateTask(tasks, id, { title: 'Task A Updated', priority: 'high' });
  assert.equal(tasks[0].title, 'Task A Updated');
  assert.equal(tasks[0].priority, 'high');

  tasks = toggleSubtask(tasks, id, tasks[0].subtasks[0].id);
  assert.equal(tasks[0].subtasks[0].completed, true);

  tasks = duplicateTask(tasks, id);
  assert.equal(tasks.length, 2);
  assert.equal(tasks[1].title, 'Task A Updated (Copy)');
  assert.equal(tasks[1].completed, false);
  assert.equal(tasks[1].subtasks[0].completed, false);

  tasks = deleteTask(tasks, id);
  assert.equal(tasks.length, 1);
});

test('filterAndSortTasks filters by status, priority, category, search and sorts properly', () => {
  const sample = getSampleTasks(TODAY);

  const overdue = filterAndSortTasks(sample, { status: 'overdue' }, TODAY);
  assert.equal(overdue.length, 1);
  assert.equal(overdue[0].id, 'sample_2');

  const today = filterAndSortTasks(sample, { status: 'today' }, TODAY);
  assert.equal(today.length, 2);

  const searchWork = filterAndSortTasks(sample, { search: 'quorum' }, TODAY);
  assert.equal(searchWork.length, 1);
  assert.equal(searchWork[0].id, 'sample_4');

  const sortedByPriority = filterAndSortTasks(sample, { sortBy: 'priority' }, TODAY);
  assert.equal(sortedByPriority[0].priority, 'high');
  assert.equal(sortedByPriority[sortedByPriority.length - 1].priority, 'low');

  const sortedByDueDate = filterAndSortTasks(sample, { sortBy: 'dueDate' }, TODAY);
  assert.equal(sortedByDueDate[0].dueDate, '2026-12-10');
});

test('bulkAction, clearCompleted, and reorderTasks update state accurately', () => {
  let tasks = getSampleTasks(TODAY);
  const targetIds = ['sample_1', 'sample_2'];

  tasks = bulkAction(tasks, targetIds, 'complete');
  assert.equal(tasks.find((t) => t.id === 'sample_1').completed, true);
  assert.equal(tasks.find((t) => t.id === 'sample_2').completed, true);

  tasks = bulkAction(tasks, ['sample_4'], 'priority', 'high');
  assert.equal(tasks.find((t) => t.id === 'sample_4').priority, 'high');

  tasks = clearCompleted(tasks);
  assert.equal(tasks.some((t) => t.completed), false);

  const reordered = reorderTasks(tasks, 'sample_5', 'sample_4');
  assert.equal(reordered[0].id, 'sample_5');
});

test('computeStats and JSON export/import roundtrip', () => {
  const sample = getSampleTasks(TODAY);
  const stats = computeStats(sample, TODAY);
  assert.deepEqual(stats, {
    total: 5,
    active: 4,
    completed: 1,
    overdue: 1,
    today: 1,
    completionRate: 20,
  });

  const json = serializeTasks(sample);
  const imported = parseImportedTasks(json);
  assert.equal(imported.length, 5);
  assert.equal(imported[0].title, sample[0].title);
});
