const express = require('express');
const router  = express.Router();
const { v4: uuid } = require('uuid');
const { queries } = require('../db');
const { requireAuth } = require('../middleware');

router.use(requireAuth);

// GET all projects
router.get('/', (req, res) => {
  const projects = queries.getProjects.all(req.user.id, req.user.id);
  res.json({ projects });
});

// GET single project
router.get('/:id', (req, res) => {
  const project = queries.getProject.get(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  res.json({ project });
});

// CREATE project
router.post('/', (req, res) => {
  const { name, description, color } = req.body;
  if (!name) return res.status(400).json({ error: 'name is required' });

  const id = uuid();
  queries.createProject.run(id, name, description || null, color || '#6366f1', req.user.id);
  queries.logActivity.run(uuid(), req.user.id, 'created', 'project', id, JSON.stringify({ name }));

  const project = queries.getProject.get(id);
  res.status(201).json({ project });
});

// UPDATE project
router.put('/:id', (req, res) => {
  const existing = queries.getProject.get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Project not found' });
  if (existing.owner_id !== req.user.id) return res.status(403).json({ error: 'Not authorized' });

  const { name, description, color } = req.body;
  queries.updateProject.run(
    name        ?? existing.name,
    description ?? existing.description,
    color       ?? existing.color,
    req.params.id
  );
  res.json({ project: queries.getProject.get(req.params.id) });
});

// DELETE project
router.delete('/:id', (req, res) => {
  const existing = queries.getProject.get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Project not found' });
  if (existing.owner_id !== req.user.id) return res.status(403).json({ error: 'Not authorized' });

  queries.deleteProject.run(req.params.id);
  res.json({ message: 'Project deleted' });
});

module.exports = router;
