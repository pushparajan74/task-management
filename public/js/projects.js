/* projects.js — Project management UI */

const Projects = (() => {
  let _projects = [];
  let _onSelect = null;

  async function load() {
    const data = await API.get('/api/projects');
    _projects = data?.projects || [];
    return _projects;
  }

  function getAll() { return _projects; }

  function renderSidebar() {
    const list = document.getElementById('sidebar-project-list');
    if (!list) return;
    list.innerHTML = '';
    if (_projects.length === 0) {
      list.innerHTML = `<p style="font-size:11px;color:var(--c-text-3);padding:4px 10px;">No projects yet</p>`;
      return;
    }
    _projects.forEach(p => {
      const item = el('button', 'sidebar-project-item');
      item.innerHTML = `<span class="project-color-dot" style="background:${p.color}"></span><span class="truncate">${p.name}</span>`;
      item.onclick = () => {
        if (_onSelect) _onSelect(p);
      };
      list.appendChild(item);
    });
  }

  function renderView(container) {
    container.innerHTML = '';
    const header = el('div', 'flex items-center gap-3');
    header.style.cssText = 'justify-content:space-between;margin-bottom:24px;';
    header.innerHTML = `
      <h2 class="section-title" style="margin-bottom:0">Projects</h2>
      <button class="btn btn-primary btn-sm" id="new-project-btn">+ New Project</button>
    `;
    container.appendChild(header);
    header.querySelector('#new-project-btn').onclick = openNewProjectModal;

    if (_projects.length === 0) {
      container.appendChild(emptyState());
      return;
    }

    const grid = el('div', 'projects-grid');
    _projects.forEach(p => {
      const pct = p.task_count > 0 ? Math.round((p.done_count / p.task_count) * 100) : 0;
      const card = el('div', 'project-card fade-in');
      card.innerHTML = `
        <div class="project-card-stripe" style="background:${p.color}"></div>
        <div style="display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:8px;">
          <h3 class="project-card-name">${p.name}</h3>
          <div style="display:flex;gap:4px;">
            <button class="task-actions-btn" data-edit="${p.id}" title="Edit">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button class="task-actions-btn del" data-del="${p.id}" title="Delete">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>
            </button>
          </div>
        </div>
        <p class="project-card-desc">${p.description || 'No description'}</p>
        <div class="project-progress-label"><span>Progress</span><span>${pct}%</span></div>
        <div class="project-progress-track"><div class="project-progress-fill" style="width:${pct}%;background:${p.color}"></div></div>
        <div class="project-card-footer">
          <span class="project-stat"><span>${p.task_count}</span> tasks</span>
          <span class="project-stat"><span>${p.done_count}</span> done</span>
        </div>
      `;
      card.querySelector('[data-edit]').onclick = e => { e.stopPropagation(); openEditModal(p); };
      card.querySelector('[data-del]').onclick  = e => { e.stopPropagation(); deleteProject(p.id, p.name); };
      grid.appendChild(card);
    });
    container.appendChild(grid);
  }

  function emptyState() {
    const d = el('div', 'empty-state');
    d.innerHTML = `
      <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/></svg>
      <h3>No projects yet</h3>
      <p>Create a project to organise your tasks.</p>
      <button class="btn btn-primary btn-sm" onclick="Projects.openNewProjectModal()">+ New Project</button>
    `;
    return d;
  }

  function projectFormHTML(p = {}) {
    const swatches = COLORS.map(c =>
      `<span class="color-swatch${p.color === c ? ' selected' : ''}" style="background:${c}" data-color="${c}"></span>`
    ).join('');
    return `
      <div class="task-form" id="proj-form">
        <div class="field-group">
          <label>Project Name *</label>
          <input id="pf-name" type="text" placeholder="My Project" value="${p.name || ''}" required />
        </div>
        <div class="field-group">
          <label>Description</label>
          <textarea id="pf-desc" rows="2" placeholder="What is this project about?">${p.description || ''}</textarea>
        </div>
        <div class="field-group">
          <label>Color</label>
          <div class="color-swatches" id="pf-swatches">${swatches}</div>
          <input type="hidden" id="pf-color" value="${p.color || COLORS[0]}" />
        </div>
        <div class="form-footer">
          <button class="btn btn-ghost" type="button" onclick="Modal.close()">Cancel</button>
          <button class="btn btn-primary" id="pf-save">${p.id ? 'Save Changes' : 'Create Project'}</button>
        </div>
      </div>
    `;
  }

  function openNewProjectModal() {
    Modal.open('New Project', projectFormHTML(), {
      onReady: body => {
        setupSwatches(body);
        body.querySelector('#pf-save').onclick = () => saveProject(null, body);
      }
    });
  }

  function openEditModal(p) {
    Modal.open('Edit Project', projectFormHTML(p), {
      onReady: body => {
        setupSwatches(body);
        body.querySelector('#pf-save').onclick = () => saveProject(p.id, body);
      }
    });
  }

  function setupSwatches(body) {
    body.querySelectorAll('.color-swatch').forEach(s => {
      s.onclick = () => {
        body.querySelectorAll('.color-swatch').forEach(x => x.classList.remove('selected'));
        s.classList.add('selected');
        body.querySelector('#pf-color').value = s.dataset.color;
      };
    });
  }

  async function saveProject(id, body) {
    const name  = body.querySelector('#pf-name').value.trim();
    const desc  = body.querySelector('#pf-desc').value.trim();
    const color = body.querySelector('#pf-color').value;
    if (!name) { Toast.error('Project name is required'); return; }

    try {
      if (id) {
        await API.put(`/api/projects/${id}`, { name, description: desc, color });
        Toast.success('Project updated');
      } else {
        await API.post('/api/projects', { name, description: desc, color });
        Toast.success('Project created');
      }
      Modal.close();
      await load();
      renderSidebar();
      window.dispatchEvent(new CustomEvent('projects:updated'));
    } catch (err) { Toast.error(err.message); }
  }

  async function deleteProject(id, name) {
    confirmDialog('Delete Project', `Delete "${name}" and all its tasks? This cannot be undone.`, async () => {
      try {
        await API.delete(`/api/projects/${id}`);
        Toast.success('Project deleted');
        await load();
        renderSidebar();
        window.dispatchEvent(new CustomEvent('projects:updated'));
      } catch (err) { Toast.error(err.message); }
    });
  }

  function onSelect(fn) { _onSelect = fn; }

  return { load, getAll, renderSidebar, renderView, openNewProjectModal, onSelect };
})();
