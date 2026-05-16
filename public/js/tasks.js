/* tasks.js — Task CRUD, List View, Kanban Board, Task Detail */

const Tasks = (() => {
  let _tasks   = [];
  let _labels  = [];
  let _filters = { status: '', priority: '', project_id: '', search: '', sort: '' };
  let _viewMode = 'list'; // 'list' | 'kanban'

  // ── Load ────────────────────────────────────────────────────
  async function load() {
    const params = new URLSearchParams();
    Object.entries(_filters).forEach(([k, v]) => { if (v) params.set(k, v); });
    const data = await API.get(`/api/tasks?${params}`);
    _tasks = data?.tasks || [];
    return _tasks;
  }

  async function loadLabels() {
    const data = await API.get('/api/tasks/labels/all');
    _labels = data?.labels || [];
  }

  function getAll() { return _tasks; }

  // ── Render List View ────────────────────────────────────────
  function renderListView(container) {
    container.innerHTML = '';

    // Toolbar
    const toolbar = el('div', 'tasks-toolbar');
    toolbar.innerHTML = `
      <select class="filter-select" id="filter-status">
        <option value="">All Status</option>
        <option value="todo">To Do</option>
        <option value="in_progress">In Progress</option>
        <option value="review">Review</option>
        <option value="done">Done</option>
      </select>
      <select class="filter-select" id="filter-priority">
        <option value="">All Priority</option>
        <option value="critical">Critical</option>
        <option value="high">High</option>
        <option value="medium">Medium</option>
        <option value="low">Low</option>
      </select>
      <select class="filter-select" id="filter-sort">
        <option value="">Default</option>
        <option value="due_date">Due Date</option>
        <option value="priority">Priority</option>
      </select>
      <div class="view-toggle" style="margin-left:auto">
        <button class="view-toggle-btn ${_viewMode==='list'?'active':''}" data-mode="list">≡ List</button>
        <button class="view-toggle-btn ${_viewMode==='kanban'?'active':''}" data-mode="kanban">⊞ Board</button>
      </div>
      <button class="btn btn-primary btn-sm" id="tl-add">+ New Task</button>
    `;
    container.appendChild(toolbar);

    // Filter bindings
    toolbar.querySelector('#filter-status').value = _filters.status;
    toolbar.querySelector('#filter-priority').value = _filters.priority;
    toolbar.querySelector('#filter-sort').value = _filters.sort;

    toolbar.querySelector('#filter-status').onchange   = e => { _filters.status   = e.target.value; reload(container); };
    toolbar.querySelector('#filter-priority').onchange = e => { _filters.priority = e.target.value; reload(container); };
    toolbar.querySelector('#filter-sort').onchange     = e => { _filters.sort     = e.target.value; reload(container); };
    toolbar.querySelectorAll('.view-toggle-btn').forEach(b => {
      b.onclick = () => { _viewMode = b.dataset.mode; reload(container); };
    });
    toolbar.querySelector('#tl-add').onclick = () => openTaskModal(null, container);

    // Task cards
    if (_tasks.length === 0) {
      container.appendChild(emptyState());
      return;
    }

    const list = el('div', 'task-list');
    _tasks.forEach((t, i) => {
      const card = buildTaskCard(t, container);
      card.style.animationDelay = `${i * 30}ms`;
      list.appendChild(card);
    });
    container.appendChild(list);

    // Update nav badge
    const undone = _tasks.filter(t => t.status !== 'done').length;
    const badge = document.getElementById('nav-task-count');
    if (badge) { badge.textContent = undone; badge.classList.toggle('hidden', undone === 0); }
  }

  // ── Kanban Board ────────────────────────────────────────────
  function renderKanbanView(container) {
    container.innerHTML = '';

    const header = el('div','flex items-center gap-3');
    header.style.cssText='justify-content:space-between;margin-bottom:20px;';
    header.innerHTML=`<h2 class="section-title" style="margin-bottom:0">Kanban Board</h2>
      <button class="btn btn-primary btn-sm" id="kb-add">+ New Task</button>`;
    container.appendChild(header);
    header.querySelector('#kb-add').onclick = () => openTaskModal(null, container, true);

    const cols = [
      { id:'todo',        label:'To Do',      color:'var(--c-todo)' },
      { id:'in_progress', label:'In Progress', color:'var(--c-progress)' },
      { id:'review',      label:'Review',      color:'var(--c-review)' },
      { id:'done',        label:'Done',        color:'var(--c-done)' },
    ];

    const board = el('div', 'kanban-board');
    cols.forEach(col => {
      const tasks = _tasks.filter(t => t.status === col.id);
      const colEl = el('div', 'kanban-col');
      colEl.dataset.status = col.id;
      colEl.innerHTML = `
        <div class="kanban-col-header">
          <span class="badge-dot" style="background:${col.color};width:9px;height:9px;border-radius:50%;display:inline-block"></span>
          <span class="kanban-col-title">${col.label}</span>
          <span class="kanban-col-count">${tasks.length}</span>
        </div>
      `;
      const body = el('div', 'kanban-col-body');
      body.dataset.status = col.id;
      tasks.forEach(t => body.appendChild(buildKanbanCard(t, container)));

      // Drag-and-drop
      body.ondragover = e => { e.preventDefault(); body.classList.add('drag-over'); };
      body.ondragleave = () => body.classList.remove('drag-over');
      body.ondrop = async e => {
        e.preventDefault();
        body.classList.remove('drag-over');
        const taskId = e.dataTransfer.getData('taskId');
        const newStatus = col.id;
        try {
          await API.patch(`/api/tasks/${taskId}/status`, { status: newStatus });
          Toast.success(`Moved to ${col.label}`);
          await reload(container, true);
        } catch(err) { Toast.error(err.message); }
      };

      colEl.appendChild(body);

      const addBtn = el('button', 'col-add-btn');
      addBtn.textContent = `+ Add task`;
      addBtn.onclick = () => openTaskModal({ status: col.id }, container, true);
      colEl.appendChild(addBtn);
      board.appendChild(colEl);
    });
    container.appendChild(board);
  }

  // ── Task Card ───────────────────────────────────────────────
  function buildTaskCard(t, container) {
    const overdue = isOverdue(t.due_date) && t.status !== 'done';
    const card = el('div', `task-card fade-in${overdue ? ' overdue-card' : ''}`);
    const subtotalDone = t.subtask_done || 0;
    const subtotalAll  = t.subtask_count || 0;
    const pct = subtotalAll > 0 ? Math.round((subtotalDone / subtotalAll) * 100) : 0;
    const labelChips = (t.labels||[]).map(l =>
      `<span class="label-chip" style="background:${l.color}22;color:${l.color}">${l.name}</span>`
    ).join('');

    card.innerHTML = `
      <div class="task-card-top">
        <div style="flex:1;min-width:0">
          <div class="task-card-title ${t.status==='done'?'done-title':''}">${t.title}</div>
          <div class="task-card-meta" style="margin-top:6px;">
            ${priorityBadge(t.priority)}
            ${statusBadge(t.status)}
            ${t.project_name ? `<span class="badge" style="background:${t.project_color}22;color:${t.project_color}">${t.project_name}</span>` : ''}
            ${t.due_date ? `<span class="due-label ${overdue?'overdue':''}">📅 ${formatDate(t.due_date)}</span>` : ''}
          </div>
        </div>
        <div class="task-card-actions">
          <button class="task-actions-btn" data-open="${t.id}" title="View">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
          </button>
          <button class="task-actions-btn" data-edit="${t.id}" title="Edit">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="task-actions-btn del" data-del="${t.id}" title="Delete">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>
          </button>
        </div>
      </div>
      <div class="task-bottom">
        ${subtotalAll > 0 ? `<div class="subtask-progress"><div class="subtask-bar"><div class="subtask-bar-fill" style="width:${pct}%"></div></div>${subtotalDone}/${subtotalAll}</div>` : '<span></span>'}
        <div class="label-chips">${labelChips}</div>
      </div>
    `;
    card.querySelector('[data-open]').onclick = () => openTaskDetail(t.id, container);
    card.querySelector('[data-edit]').onclick = () => openTaskModal(t, container);
    card.querySelector('[data-del]').onclick  = () => deleteTask(t.id, t.title, container);
    return card;
  }

  // ── Kanban Card ─────────────────────────────────────────────
  function buildKanbanCard(t, container) {
    const card = el('div', 'kanban-card');
    card.draggable = true;
    card.dataset.id = t.id;
    card.innerHTML = `
      <div class="kanban-card-title">${t.title}</div>
      <div class="kanban-card-footer">
        ${priorityBadge(t.priority)}
        ${t.due_date ? `<span class="due-label ${isOverdue(t.due_date)?'overdue':''}">📅 ${formatDate(t.due_date)}</span>` : ''}
      </div>
    `;
    card.ondragstart = e => {
      card.classList.add('dragging');
      e.dataTransfer.setData('taskId', t.id);
    };
    card.ondragend = () => card.classList.remove('dragging');
    card.onclick = () => openTaskDetail(t.id, container, true);
    return card;
  }

  // ── Task Form Modal ──────────────────────────────────────────
  function openTaskModal(task = null, container = null, isKanban = false) {
    const projects = Projects.getAll();
    const projectOptions = projects.map(p =>
      `<option value="${p.id}" ${task?.project_id===p.id?'selected':''}>${p.name}</option>`
    ).join('');
    const isEdit = task && task.id;

    Modal.open(isEdit ? 'Edit Task' : 'New Task', `
      <div class="task-form">
        <div class="field-group">
          <label>Title *</label>
          <input id="tf-title" type="text" placeholder="What needs to be done?" value="${isEdit ? task.title : ''}" />
        </div>
        <div class="field-group">
          <label>Description</label>
          <textarea id="tf-desc" rows="3" placeholder="Add details…">${isEdit ? (task.description||'') : ''}</textarea>
        </div>
        <div class="form-row">
          <div class="field-group">
            <label>Status</label>
            <select id="tf-status">
              ${['todo','in_progress','review','done'].map(s =>
                `<option value="${s}" ${(task?.status||'todo')===s?'selected':''}>${s==='in_progress'?'In Progress':s.charAt(0).toUpperCase()+s.slice(1)}</option>`
              ).join('')}
            </select>
          </div>
          <div class="field-group">
            <label>Priority</label>
            <select id="tf-priority">
              ${['critical','high','medium','low'].map(p =>
                `<option value="${p}" ${(task?.priority||'medium')===p?'selected':''}>${p.charAt(0).toUpperCase()+p.slice(1)}</option>`
              ).join('')}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="field-group">
            <label>Project</label>
            <select id="tf-project">
              <option value="">No Project</option>
              ${projectOptions}
            </select>
          </div>
          <div class="field-group">
            <label>Due Date</label>
            <input id="tf-due" type="date" value="${task?.due_date ? task.due_date.substring(0,10) : ''}" />
          </div>
        </div>
        ${_labels.length > 0 ? `
        <div class="field-group">
          <label>Labels</label>
          <div class="label-selector" id="tf-labels">
            ${_labels.map(l => {
              const sel = (task?.labels||[]).some(tl => tl.id===l.id);
              return `<span class="label-option${sel?' selected':''}" data-id="${l.id}" style="background:${l.color}22;color:${l.color}">${l.name}</span>`;
            }).join('')}
          </div>
        </div>` : ''}
        <div class="form-footer">
          <button class="btn btn-ghost" onclick="Modal.close()">Cancel</button>
          <button class="btn btn-primary" id="tf-save">${isEdit ? 'Save Changes' : 'Create Task'}</button>
        </div>
      </div>
    `, {
      onReady: body => {
        // Label toggle
        body.querySelectorAll('.label-option').forEach(opt => {
          opt.onclick = () => opt.classList.toggle('selected');
        });
        body.querySelector('#tf-save').onclick = () => saveTask(isEdit ? task.id : null, body, container, isKanban);
      }
    });
  }

  async function saveTask(id, body, container, isKanban) {
    const title      = body.querySelector('#tf-title').value.trim();
    const description= body.querySelector('#tf-desc').value.trim();
    const status     = body.querySelector('#tf-status').value;
    const priority   = body.querySelector('#tf-priority').value;
    const project_id = body.querySelector('#tf-project').value || null;
    const due_date   = body.querySelector('#tf-due').value || null;
    const labels     = [...body.querySelectorAll('.label-option.selected')].map(o => o.dataset.id);

    if (!title) { Toast.error('Title is required'); return; }

    try {
      if (id) {
        await API.put(`/api/tasks/${id}`, { title, description, status, priority, project_id, due_date, labels });
        Toast.success('Task updated');
      } else {
        await API.post('/api/tasks', { title, description, status, priority, project_id, due_date, labels });
        Toast.success('Task created! 🎉');
      }
      Modal.close();
      await reload(container, isKanban);
    } catch (err) { Toast.error(err.message); }
  }

  // ── Task Detail ──────────────────────────────────────────────
  async function openTaskDetail(taskId, container, isKanban = false) {
    Modal.open('Task Detail', `<div style="text-align:center;padding:20px;color:var(--c-text-3)">Loading…</div>`);
    try {
      const data = await API.get(`/api/tasks/${taskId}`);
      const t = data.task;
      renderDetailBody(t, container, isKanban);
    } catch(err) { Modal.close(); Toast.error(err.message); }
  }

  function renderDetailBody(t, container, isKanban) {
    const overdue = isOverdue(t.due_date) && t.status !== 'done';
    const subtasks = t.subtasks || [];
    const comments = t.comments || [];
    const labels   = t.labels   || [];

    const subtaskItems = subtasks.map(s => `
      <div class="subtask-item" data-id="${s.id}">
        <input type="checkbox" ${s.completed?'checked':''} data-sid="${s.id}" />
        <span class="subtask-item-text ${s.completed?'done':''}">${s.title}</span>
        <button class="subtask-del" data-del="${s.id}" title="Delete">✕</button>
      </div>
    `).join('');

    const commentItems = comments.map(c => `
      <div class="comment-item">
        <div class="comment-avatar">${avatarLetter(c.username)}</div>
        <div class="comment-bubble">
          <div class="comment-meta">
            <span class="comment-author">${c.username}</span>
            <span class="comment-time">${timeAgo(c.created_at)}</span>
          </div>
          <div class="comment-body">${c.body}</div>
        </div>
      </div>
    `).join('');

    const labelChips = labels.map(l =>
      `<span class="label-chip" style="background:${l.color}22;color:${l.color}">${l.name}</span>`
    ).join('');

    Modal.setBody(`
      <div class="task-detail">
        <div>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">
            ${priorityBadge(t.priority)} ${statusBadge(t.status)}
            ${overdue ? '<span class="badge" style="background:rgba(239,68,68,.15);color:#ef4444">Overdue</span>' : ''}
          </div>
          <h2 class="task-detail-title">${t.title}</h2>
          ${t.description ? `<p class="task-detail-desc" style="margin-top:10px;">${t.description}</p>` : ''}
        </div>

        <div class="detail-meta-grid">
          <div class="meta-item"><span class="meta-label">Project</span><span class="meta-value">${t.project_name||'None'}</span></div>
          <div class="meta-item"><span class="meta-label">Due Date</span><span class="meta-value ${overdue?'':''}">📅 ${formatDate(t.due_date)}</span></div>
          <div class="meta-item"><span class="meta-label">Assigned to</span><span class="meta-value">${t.assignee_name||'Unassigned'}</span></div>
          <div class="meta-item"><span class="meta-label">Created</span><span class="meta-value">${formatDate(t.created_at)}</span></div>
        </div>

        ${labelChips ? `<div><div class="detail-section-title" style="margin-bottom:8px">Labels</div><div class="label-chips">${labelChips}</div></div>` : ''}

        <!-- Subtasks -->
        <div class="detail-section">
          <div class="detail-section-title">Subtasks (${subtasks.filter(s=>s.completed).length}/${subtasks.length})</div>
          <div class="subtask-list" id="subtask-list">${subtaskItems}</div>
          <div class="subtask-add-row">
            <input class="subtask-add-input" id="subtask-input" placeholder="Add a subtask…" />
            <button class="btn btn-ghost btn-sm" id="subtask-add-btn">Add</button>
          </div>
        </div>

        <!-- Comments -->
        <div class="detail-section">
          <div class="detail-section-title">Comments (${comments.length})</div>
          <div class="comment-list" id="comment-list">${commentItems || '<p style="font-size:12px;color:var(--c-text-3)">No comments yet</p>'}</div>
          <div class="comment-form">
            <input class="comment-input" id="comment-input" placeholder="Add a comment…" />
            <button class="btn btn-primary btn-sm" id="comment-send">Send</button>
          </div>
        </div>

        <!-- Actions -->
        <div style="display:flex;gap:10px;justify-content:flex-end;padding-top:4px;">
          <button class="btn btn-ghost btn-sm" id="detail-edit">Edit Task</button>
          <button class="btn btn-danger btn-sm" id="detail-delete">Delete</button>
        </div>
      </div>
    `);

    // Bind subtask checkbox
    document.querySelectorAll('[data-sid]').forEach(cb => {
      cb.onchange = async () => {
        await API.patch(`/api/tasks/${t.id}/subtasks/${cb.dataset.sid}`, { completed: cb.checked });
        const span = cb.nextElementSibling;
        span.classList.toggle('done', cb.checked);
      };
    });

    // Subtask delete
    document.querySelectorAll('[data-del]').forEach(btn => {
      btn.onclick = async () => {
        await API.delete(`/api/tasks/${t.id}/subtasks/${btn.dataset.del}`);
        btn.closest('.subtask-item').remove();
      };
    });

    // Add subtask
    const addSub = async () => {
      const inp = document.getElementById('subtask-input');
      if (!inp.value.trim()) return;
      const res = await API.post(`/api/tasks/${t.id}/subtasks`, { title: inp.value.trim() });
      const s = res.subtask;
      const item = el('div', 'subtask-item');
      item.dataset.id = s.id;
      item.innerHTML = `<input type="checkbox" data-sid="${s.id}" /><span class="subtask-item-text">${s.title}</span><button class="subtask-del" data-del="${s.id}">✕</button>`;
      item.querySelector('input').onchange = async cb => {
        await API.patch(`/api/tasks/${t.id}/subtasks/${s.id}`, { completed: item.querySelector('input').checked });
        item.querySelector('.subtask-item-text').classList.toggle('done', item.querySelector('input').checked);
      };
      item.querySelector('[data-del]').onclick = async () => {
        await API.delete(`/api/tasks/${t.id}/subtasks/${s.id}`);
        item.remove();
      };
      document.getElementById('subtask-list').appendChild(item);
      inp.value = '';
    };
    document.getElementById('subtask-add-btn').onclick = addSub;
    document.getElementById('subtask-input').onkeydown = e => { if(e.key==='Enter') addSub(); };

    // Add comment
    const sendComment = async () => {
      const inp = document.getElementById('comment-input');
      if (!inp.value.trim()) return;
      const res = await API.post(`/api/tasks/${t.id}/comments`, { body: inp.value.trim() });
      const c = res.comment;
      const list = document.getElementById('comment-list');
      if (list.querySelector('p')) list.innerHTML = '';
      const item = el('div', 'comment-item');
      item.innerHTML = `<div class="comment-avatar">${avatarLetter(c.username)}</div><div class="comment-bubble"><div class="comment-meta"><span class="comment-author">${c.username}</span><span class="comment-time">just now</span></div><div class="comment-body">${c.body}</div></div>`;
      list.appendChild(item);
      inp.value = '';
    };
    document.getElementById('comment-send').onclick = sendComment;
    document.getElementById('comment-input').onkeydown = e => { if(e.key==='Enter') sendComment(); };

    // Edit / Delete
    document.getElementById('detail-edit').onclick = () => {
      Modal.close();
      openTaskModal(t, container, isKanban);
    };
    document.getElementById('detail-delete').onclick = () => {
      Modal.close();
      deleteTask(t.id, t.title, container, isKanban);
    };
  }

  // ── Delete ───────────────────────────────────────────────────
  async function deleteTask(id, title, container, isKanban = false) {
    confirmDialog('Delete Task', `Delete "${title}"? This cannot be undone.`, async () => {
      try {
        await API.delete(`/api/tasks/${id}`);
        Toast.success('Task deleted');
        await reload(container, isKanban);
      } catch(err) { Toast.error(err.message); }
    });
  }

  // ── Reload ───────────────────────────────────────────────────
  async function reload(container, isKanban = false) {
    if (!container) return;
    await load();
    if (isKanban || _viewMode === 'kanban') renderKanbanView(container);
    else renderListView(container);
  }

  // ── Search ───────────────────────────────────────────────────
  function setSearch(q) { _filters.search = q; }

  // ── WS refresh hook ──────────────────────────────────────────
  function onRemoteChange(activeContainer, isKanban) {
    reload(activeContainer, isKanban);
  }

  return {
    load, loadLabels, getAll,
    renderListView, renderKanbanView,
    openTaskModal,
    setSearch,
    onRemoteChange
  };
})();
