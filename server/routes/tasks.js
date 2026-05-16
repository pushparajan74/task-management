const express  = require('express');
const router   = express.Router();
const { v4: uuid } = require('uuid');
const { queries } = require('../db');
const { requireAuth } = require('../middleware');

// All routes require auth
router.use(requireAuth);

// Broadcast helper — injected from main server
let broadcast;
router.setBroadcast = fn => { broadcast = fn; };

// ─── GET all tasks ────────────────────────────────────────────────────────────
router.get('/', (req, res) => {
  const { status, priority, project_id, search, sort } = req.query;
  let tasks = queries.getTasks.all(req.user.id, req.user.id);

  // Enrich with labels
  tasks = tasks.map(t => ({
    ...t,
    labels: queries.getTaskLabels.all(t.id)
  }));

  // Filters
  if (status)     tasks = tasks.filter(t => t.status === status);
  if (priority)   tasks = tasks.filter(t => t.priority === priority);
  if (project_id) tasks = tasks.filter(t => t.project_id === project_id);
  if (search) {
    const q = search.toLowerCase();
    tasks = tasks.filter(t =>
      t.title.toLowerCase().includes(q) ||
      (t.description && t.description.toLowerCase().includes(q))
    );
  }

  // Sort
  if (sort === 'due_date') tasks.sort((a, b) => (a.due_date || '9999') > (b.due_date || '9999') ? 1 : -1);
  else if (sort === 'priority') {
    const order = { critical: 0, high: 1, medium: 2, low: 3 };
    tasks.sort((a, b) => order[a.priority] - order[b.priority]);
  }

  res.json({ tasks });
});

// ─── GET single task ──────────────────────────────────────────────────────────
router.get('/:id', (req, res) => {
  const task = queries.getTask.get(req.params.id);
  if (!task) return res.status(404).json({ error: 'Task not found' });

  const subtasks = queries.getSubtasks.all(task.id);
  const comments = queries.getComments.all(task.id);
  const labels   = queries.getTaskLabels.all(task.id);

  res.json({ task: { ...task, subtasks, comments, labels } });
});

// ─── CREATE task ──────────────────────────────────────────────────────────────
router.post('/', (req, res) => {
  const { title, description, status, priority, project_id, assignee_id, due_date, labels } = req.body;
  if (!title) return res.status(400).json({ error: 'title is required' });

  const id = uuid();
  queries.createTask.run(
    id, title, description || null,
    status || 'todo', priority || 'medium',
    project_id || null, req.user.id, assignee_id || null,
    due_date || null, 0
  );

  // Attach labels
  if (Array.isArray(labels)) {
    labels.forEach(lId => queries.addTaskLabel.run(id, lId));
  }

  // Log activity
  queries.logActivity.run(uuid(), req.user.id, 'created', 'task', id, JSON.stringify({ title }));

  const task = queries.getTask.get(id);
  const enriched = { ...task, labels: queries.getTaskLabels.all(id), subtasks: [], comments: [] };

  if (broadcast) broadcast({ type: 'task:created', task: enriched });
  res.status(201).json({ task: enriched });
});

// ─── UPDATE task ──────────────────────────────────────────────────────────────
router.put('/:id', (req, res) => {
  const existing = queries.getTask.get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Task not found' });

  const { title, description, status, priority, project_id, assignee_id, due_date, position, labels } = req.body;

  queries.updateTask.run(
    title        ?? existing.title,
    description  ?? existing.description,
    status       ?? existing.status,
    priority     ?? existing.priority,
    project_id   !== undefined ? project_id   : existing.project_id,
    assignee_id  !== undefined ? assignee_id  : existing.assignee_id,
    due_date     !== undefined ? due_date     : existing.due_date,
    position     ?? existing.position,
    req.params.id
  );

  // Update labels if provided
  if (Array.isArray(labels)) {
    queries.db && require('../db').db.prepare('DELETE FROM task_labels WHERE task_id=?').run(req.params.id);
    labels.forEach(lId => queries.addTaskLabel.run(req.params.id, lId));
  }

  queries.logActivity.run(uuid(), req.user.id, 'updated', 'task', req.params.id,
    JSON.stringify({ status: status || existing.status }));

  const task = queries.getTask.get(req.params.id);
  const enriched = { ...task, labels: queries.getTaskLabels.all(req.params.id) };

  if (broadcast) broadcast({ type: 'task:updated', task: enriched });
  res.json({ task: enriched });
});

// ─── PATCH status only ────────────────────────────────────────────────────────
router.patch('/:id/status', (req, res) => {
  const { status } = req.body;
  const validStatuses = ['todo', 'in_progress', 'review', 'done'];
  if (!validStatuses.includes(status)) return res.status(400).json({ error: 'Invalid status' });

  const existing = queries.getTask.get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Task not found' });

  queries.updateTaskStatus.run(status, req.params.id);
  queries.logActivity.run(uuid(), req.user.id, 'status_changed', 'task', req.params.id,
    JSON.stringify({ from: existing.status, to: status }));

  const task = queries.getTask.get(req.params.id);
  if (broadcast) broadcast({ type: 'task:updated', task });
  res.json({ task });
});

// ─── DELETE task ──────────────────────────────────────────────────────────────
router.delete('/:id', (req, res) => {
  const existing = queries.getTask.get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Task not found' });

  queries.deleteTask.run(req.params.id);
  queries.logActivity.run(uuid(), req.user.id, 'deleted', 'task', req.params.id,
    JSON.stringify({ title: existing.title }));

  if (broadcast) broadcast({ type: 'task:deleted', taskId: req.params.id });
  res.json({ message: 'Task deleted' });
});

// ─── Subtasks ─────────────────────────────────────────────────────────────────
router.get('/:id/subtasks', (req, res) => {
  res.json({ subtasks: queries.getSubtasks.all(req.params.id) });
});

router.post('/:id/subtasks', (req, res) => {
  const { title } = req.body;
  if (!title) return res.status(400).json({ error: 'title required' });
  const id = uuid();
  queries.createSubtask.run(id, req.params.id, title, 0);
  res.status(201).json({ subtask: queries.getSubtasks.all(req.params.id).find(s => s.id === id) });
});

router.patch('/:taskId/subtasks/:id', (req, res) => {
  const { title, completed } = req.body;
  const subs = queries.getSubtasks.all(req.params.taskId);
  const sub  = subs.find(s => s.id === req.params.id);
  if (!sub) return res.status(404).json({ error: 'Subtask not found' });
  queries.updateSubtask.run(title ?? sub.title, completed !== undefined ? (completed ? 1 : 0) : sub.completed, req.params.id);
  res.json({ subtask: { ...sub, title: title ?? sub.title, completed: completed !== undefined ? completed : sub.completed } });
});

router.delete('/:taskId/subtasks/:id', (req, res) => {
  queries.deleteSubtask.run(req.params.id);
  res.json({ message: 'Subtask deleted' });
});

// ─── Comments ─────────────────────────────────────────────────────────────────
router.get('/:id/comments', (req, res) => {
  res.json({ comments: queries.getComments.all(req.params.id) });
});

router.post('/:id/comments', (req, res) => {
  const { body } = req.body;
  if (!body) return res.status(400).json({ error: 'body required' });
  const id = uuid();
  queries.createComment.run(id, req.params.id, req.user.id, body);
  const comments = queries.getComments.all(req.params.id);
  const comment  = comments.find(c => c.id === id);
  if (broadcast) broadcast({ type: 'comment:created', taskId: req.params.id, comment });
  res.status(201).json({ comment });
});

router.delete('/:taskId/comments/:id', (req, res) => {
  queries.deleteComment.run(req.params.id, req.user.id);
  res.json({ message: 'Comment deleted' });
});

// ─── Labels ───────────────────────────────────────────────────────────────────
router.get('/labels/all', (req, res) => {
  res.json({ labels: queries.getLabels.all(req.user.id) });
});

router.post('/labels/create', (req, res) => {
  const { name, color } = req.body;
  if (!name) return res.status(400).json({ error: 'name required' });
  const id = uuid();
  queries.createLabel.run(id, name, color || '#6366f1', req.user.id);
  res.status(201).json({ label: { id, name, color: color || '#6366f1' } });
});

module.exports = router;
