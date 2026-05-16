const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

let db;

// Shim for better-sqlite3 API
const betterDb = {
  pragma: (sql) => {
    try { db.run(`PRAGMA ${sql}`); } catch(e) {}
  },
  exec: (sql) => {
    db.run(sql);
  },
  prepare: (sql) => {
    // Basic translation of ? to numbered params if needed, but sql.js supports ?
    return {
      run: (...params) => {
        // Flatten params if passed as single array
        const p = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
        db.run(sql, p);
        return { changes: db.getRowsModified() };
      },
      get: (...params) => {
        const p = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
        const stmt = db.prepare(sql);
        const result = stmt.step() ? stmt.getAsObject(p) : undefined;
        stmt.free();
        // better-sqlite3 returns undefined if no row, but getAsObject might return empty object? 
        // No, stmt.step() handles it.
        return result;
      },
      all: (...params) => {
        const p = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
        const stmt = db.prepare(sql);
        const results = [];
        stmt.bind(p);
        while (stmt.step()) {
          results.push(stmt.getAsObject());
        }
        stmt.free();
        return results;
      }
    };
  }
};

const queries = {};

async function initDB() {
  const SQL = await initSqlJs();
  db = new SQL.Database();

// ─── Schema (Copied from original db.js) ──────────────────────────────────────
betterDb.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id          TEXT PRIMARY KEY,
    email       TEXT UNIQUE NOT NULL,
    username    TEXT NOT NULL,
    password    TEXT NOT NULL,
    avatar      TEXT DEFAULT NULL,
    role        TEXT NOT NULL DEFAULT 'member',
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS refresh_tokens (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token       TEXT NOT NULL,
    expires_at  TEXT NOT NULL,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS projects (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    description TEXT,
    color       TEXT NOT NULL DEFAULT '#6366f1',
    owner_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS project_members (
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role        TEXT NOT NULL DEFAULT 'member',
    joined_at   TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (project_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id           TEXT PRIMARY KEY,
    title        TEXT NOT NULL,
    description  TEXT,
    status       TEXT NOT NULL DEFAULT 'todo',
    priority     TEXT NOT NULL DEFAULT 'medium',
    project_id   TEXT REFERENCES projects(id) ON DELETE SET NULL,
    creator_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    assignee_id  TEXT REFERENCES users(id) ON DELETE SET NULL,
    due_date     TEXT,
    position     INTEGER NOT NULL DEFAULT 0,
    created_at   TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS labels (
    id    TEXT PRIMARY KEY,
    name  TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#6366f1',
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS task_labels (
    task_id   TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    label_id  TEXT NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
    PRIMARY KEY (task_id, label_id)
  );

  CREATE TABLE IF NOT EXISTS subtasks (
    id         TEXT PRIMARY KEY,
    task_id    TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    completed  INTEGER NOT NULL DEFAULT 0,
    position   INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS comments (
    id         TEXT PRIMARY KEY,
    task_id    TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body       TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS activity_log (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action     TEXT NOT NULL,
    entity     TEXT NOT NULL,
    entity_id  TEXT NOT NULL,
    meta       TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// ─── Helpers ──────────────────────────────────────────────────────────────────

Object.assign(queries, {
  // Users
  createUser:   betterDb.prepare(`INSERT INTO users (id, email, username, password) VALUES (?, ?, ?, ?)`),
  findUserByEmail: betterDb.prepare(`SELECT * FROM users WHERE email = ?`),
  findUserById: betterDb.prepare(`SELECT id, email, username, avatar, role, created_at FROM users WHERE id = ?`),
  updateUser:   betterDb.prepare(`UPDATE users SET username=?, avatar=?, updated_at=datetime('now') WHERE id=?`),

  // Refresh tokens
  createToken:  betterDb.prepare(`INSERT INTO refresh_tokens (id, user_id, token, expires_at) VALUES (?, ?, ?, ?)`),
  findToken:    betterDb.prepare(`SELECT * FROM refresh_tokens WHERE token = ?`),
  deleteToken:  betterDb.prepare(`DELETE FROM refresh_tokens WHERE token = ?`),
  deleteUserTokens: betterDb.prepare(`DELETE FROM refresh_tokens WHERE user_id = ?`),

  // Projects
  createProject: betterDb.prepare(`INSERT INTO projects (id, name, description, color, owner_id) VALUES (?, ?, ?, ?, ?)`),
  getProjects:   betterDb.prepare(`
    SELECT p.*, u.username as owner_name,
           (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) as task_count,
           (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.status = 'done') as done_count
    FROM projects p
    JOIN users u ON p.owner_id = u.id
    WHERE p.owner_id = ? OR p.id IN (SELECT project_id FROM project_members WHERE user_id = ?)
    ORDER BY p.created_at DESC
  `),
  getProject:    betterDb.prepare(`SELECT * FROM projects WHERE id = ?`),
  updateProject: betterDb.prepare(`UPDATE projects SET name=?, description=?, color=?, updated_at=datetime('now') WHERE id=?`),
  deleteProject: betterDb.prepare(`DELETE FROM projects WHERE id = ?`),

  // Tasks
  createTask:   betterDb.prepare(`
    INSERT INTO tasks (id, title, description, status, priority, project_id, creator_id, assignee_id, due_date, position)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `),
  getTasks:     betterDb.prepare(`
    SELECT t.*,
           u.username as creator_name,
           a.username as assignee_name,
           p.name as project_name, p.color as project_color,
           (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id) as subtask_count,
           (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id AND s.completed = 1) as subtask_done,
           (SELECT COUNT(*) FROM comments c WHERE c.task_id = t.id) as comment_count
    FROM tasks t
    JOIN users u ON t.creator_id = u.id
    LEFT JOIN users a ON t.assignee_id = a.id
    LEFT JOIN projects p ON t.project_id = p.id
    WHERE t.creator_id = ? OR t.assignee_id = ?
    ORDER BY t.position ASC, t.created_at DESC
  `),
  getTask:      betterDb.prepare(`
    SELECT t.*,
           u.username as creator_name,
           a.username as assignee_name,
           p.name as project_name, p.color as project_color
    FROM tasks t
    JOIN users u ON t.creator_id = u.id
    LEFT JOIN users a ON t.assignee_id = a.id
    LEFT JOIN projects p ON t.project_id = p.id
    WHERE t.id = ?
  `),
  updateTask:   betterDb.prepare(`
    UPDATE tasks SET title=?, description=?, status=?, priority=?, project_id=?,
                    assignee_id=?, due_date=?, position=?, updated_at=datetime('now')
    WHERE id=?
  `),
  updateTaskStatus: betterDb.prepare(`UPDATE tasks SET status=?, updated_at=datetime('now') WHERE id=?`),
  deleteTask:   betterDb.prepare(`DELETE FROM tasks WHERE id = ?`),

  // Subtasks
  createSubtask: betterDb.prepare(`INSERT INTO subtasks (id, task_id, title, position) VALUES (?, ?, ?, ?)`),
  getSubtasks:   betterDb.prepare(`SELECT * FROM subtasks WHERE task_id = ? ORDER BY position ASC`),
  updateSubtask: betterDb.prepare(`UPDATE subtasks SET title=?, completed=? WHERE id=?`),
  deleteSubtask: betterDb.prepare(`DELETE FROM subtasks WHERE id=?`),

  // Comments
  createComment: betterDb.prepare(`INSERT INTO comments (id, task_id, user_id, body) VALUES (?, ?, ?, ?)`),
  getComments:   betterDb.prepare(`
    SELECT c.*, u.username, u.avatar FROM comments c
    JOIN users u ON c.user_id = u.id
    WHERE c.task_id = ? ORDER BY c.created_at ASC
  `),
  deleteComment: betterDb.prepare(`DELETE FROM comments WHERE id=? AND user_id=?`),

  // Labels
  createLabel:  betterDb.prepare(`INSERT INTO labels (id, name, color, user_id) VALUES (?, ?, ?, ?)`),
  getLabels:    betterDb.prepare(`SELECT * FROM labels WHERE user_id = ?`),
  deleteLabel:  betterDb.prepare(`DELETE FROM labels WHERE id=? AND user_id=?`),
  addTaskLabel: betterDb.prepare(`INSERT OR IGNORE INTO task_labels (task_id, label_id) VALUES (?, ?)`),
  removeTaskLabel: betterDb.prepare(`DELETE FROM task_labels WHERE task_id=? AND label_id=?`),
  getTaskLabels: betterDb.prepare(`
    SELECT l.* FROM labels l
    JOIN task_labels tl ON l.id = tl.label_id
    WHERE tl.task_id = ?
  `),

  // Activity
  logActivity: betterDb.prepare(`INSERT INTO activity_log (id, user_id, action, entity, entity_id, meta) VALUES (?, ?, ?, ?, ?, ?)`),
  getActivity:  betterDb.prepare(`
    SELECT a.*, u.username, u.avatar FROM activity_log a
    JOIN users u ON a.user_id = u.id
    ORDER BY a.created_at DESC LIMIT 50
  `),
  getMyActivity: betterDb.prepare(`
    SELECT a.*, u.username FROM activity_log a
    JOIN users u ON a.user_id = u.id
    WHERE a.user_id = ? ORDER BY a.created_at DESC LIMIT 30
  `),

  // Analytics
  analytics: betterDb.prepare(`
    SELECT
      (SELECT COUNT(*) FROM tasks WHERE creator_id = ? OR assignee_id = ?) as total,
      (SELECT COUNT(*) FROM tasks WHERE (creator_id = ? OR assignee_id = ?) AND status='done') as done,
      (SELECT COUNT(*) FROM tasks WHERE (creator_id = ? OR assignee_id = ?) AND status='in_progress') as in_progress,
      (SELECT COUNT(*) FROM tasks WHERE (creator_id = ? OR assignee_id = ?) AND status='todo') as todo,
      (SELECT COUNT(*) FROM tasks WHERE (creator_id = ? OR assignee_id = ?) AND status='review') as review,
      (SELECT COUNT(*) FROM tasks WHERE (creator_id = ? OR assignee_id = ?) AND due_date < datetime('now') AND status != 'done') as overdue
  `),
  priorityStats: betterDb.prepare(`
    SELECT priority, COUNT(*) as count FROM tasks
    WHERE creator_id = ? OR assignee_id = ?
    GROUP BY priority
  `),
  weeklyActivity: betterDb.prepare(`
    SELECT date(created_at) as day, COUNT(*) as count
    FROM tasks WHERE creator_id = ?
    AND created_at >= datetime('now', '-7 days')
    GROUP BY day ORDER BY day
  `)
  })
}

module.exports = { initDB, db: betterDb, queries };
