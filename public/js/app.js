/* app.js — Router, App Init, WebSocket wiring, Global Nav */

(async () => {
  // ── State ──────────────────────────────────────────────────
  let _currentView = 'dashboard';
  let _user = null;

  // ── DOM refs ───────────────────────────────────────────────
  const authPage = document.getElementById('auth-page');
  const appPage  = document.getElementById('app-page');
  const views    = {
    dashboard: document.getElementById('view-dashboard'),
    tasks:     document.getElementById('view-tasks'),
    kanban:    document.getElementById('view-kanban'),
    projects:  document.getElementById('view-projects'),
    analytics: document.getElementById('view-analytics'),
    'ai-assistant': document.getElementById('view-ai-assistant')
  };

  // ── Boot ───────────────────────────────────────────────────
  Auth.init();
  if (window.AI) AI.initSmartSuggest();

  // Try silent refresh on load
  try {
    const res = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
    if (res.ok) {
      const json = await res.json();
      API.setToken(json.accessToken);
      const me = await API.get('/api/auth/me');
      if (me?.user) {
        _user = me.user;
        enterApp(_user);
      } else {
        showAuth();
      }
    } else {
      showAuth();
    }
  } catch {
    showAuth();
  }

  // ── Auth events ────────────────────────────────────────────
  window.addEventListener('auth:login', e => {
    _user = e.detail;
    enterApp(_user);
  });

  window.addEventListener('auth:expired', () => {
    exitApp();
    Toast.warning('Session expired. Please sign in again.');
  });

  // ── Enter / Exit App ────────────────────────────────────────
  async function enterApp(user) {
    localStorage.setItem('tf_user', JSON.stringify(user));
    authPage.classList.add('hidden');
    appPage.classList.remove('hidden');

    // Populate sidebar user info
    document.getElementById('sidebar-username').textContent = user.username;
    document.getElementById('sidebar-email').textContent    = user.email;
    document.getElementById('sidebar-avatar').textContent   = avatarLetter(user.username);

    // Load initial data
    await Promise.all([Projects.load(), Tasks.load(), Tasks.loadLabels()]);
    Projects.renderSidebar();
    updateNavBadge();
    navigateTo('dashboard');
    setupWebSocket();
  }

  function exitApp() {
    API.clearToken();
    localStorage.removeItem('tf_user');
    _user = null;
    WS.disconnect();
    appPage.classList.add('hidden');
    authPage.classList.remove('hidden');
    Auth.showLogin();
  }

  function showAuth() {
    authPage.classList.remove('hidden');
    appPage.classList.add('hidden');
  }

  // ── Navigation ─────────────────────────────────────────────
  function navigateTo(view) {
    _currentView = view;
    Object.keys(views).forEach(k => {
      views[k].classList.toggle('hidden', k !== view);
    });
    document.querySelectorAll('.nav-item').forEach(item => {
      item.classList.toggle('active', item.dataset.view === view);
    });
    renderView(view);
  }

  async function renderView(view) {
    switch(view) {
      case 'dashboard':
        await Dashboard.render(views.dashboard);
        break;
      case 'tasks':
        await Tasks.load();
        Tasks.renderListView(views.tasks);
        break;
      case 'kanban':
        await Tasks.load();
        Tasks.renderKanbanView(views.kanban);
        break;
      case 'projects':
        await Projects.load();
        Projects.renderSidebar();
        Projects.renderView(views.projects);
        break;
      case 'analytics':
        await Dashboard.render(views.analytics);
        break;
      case 'ai-assistant':
        if (window.AI) { await AI.render(views['ai-assistant']); }
        break;
    }
  }

  // Nav items
  document.querySelectorAll('.nav-item[data-view]').forEach(item => {
    item.onclick = () => navigateTo(item.dataset.view);
  });

  // Quick-add project in sidebar
  document.getElementById('quick-add-project').onclick = () => Projects.openNewProjectModal();

  // Projects updated → re-render sidebar
  window.addEventListener('projects:updated', async () => {
    await Projects.load();
    Projects.renderSidebar();
    if (_currentView === 'projects') renderView('projects');
  });

  // Project select from sidebar → filter tasks
  Projects.onSelect(p => {
    navigateTo('tasks');
    // Slight hack: set filter via Tasks internals—for now just navigate
  });

  // Topbar "New Task"
  document.getElementById('add-task-btn').onclick = () => {
    if (_currentView !== 'tasks') navigateTo('tasks');
    else Tasks.openTaskModal(null, views.tasks);
  };

  // Global search (debounced)
  let _searchTimer;
  document.getElementById('global-search').oninput = e => {
    clearTimeout(_searchTimer);
    _searchTimer = setTimeout(async () => {
      Tasks.setSearch(e.target.value.trim());
      if (_currentView !== 'tasks') navigateTo('tasks');
      else {
        await Tasks.load();
        Tasks.renderListView(views.tasks);
      }
    }, 300);
  };

  // Logout
  document.getElementById('logout-btn').onclick = async () => {
    await API.post('/api/auth/logout');
    exitApp();
    Toast.success('Logged out');
  };

  // Mobile sidebar
  document.getElementById('menu-toggle').onclick  = () => {
    document.getElementById('sidebar').classList.add('open');
    document.getElementById('sidebar-overlay').classList.remove('hidden');
  };
  document.getElementById('sidebar-close').onclick   = closeMobileSidebar;
  document.getElementById('sidebar-overlay').onclick = closeMobileSidebar;
  function closeMobileSidebar() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebar-overlay').classList.add('hidden');
  }

  // Close mobile sidebar on nav click
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', closeMobileSidebar);
  });

  // ── WebSocket ──────────────────────────────────────────────
  function setupWebSocket() {
    WS.connect();

    WS.on('__connected', () => {
      document.getElementById('ws-dot').className   = 'ws-dot ws-dot--online';
      document.getElementById('ws-label').textContent = 'Live';
    });

    WS.on('__disconnected', () => {
      document.getElementById('ws-dot').className    = 'ws-dot ws-dot--offline';
      document.getElementById('ws-label').textContent = 'Reconnecting…';
    });

    WS.on('presence', data => {
      const cnt = document.getElementById('online-count');
      cnt.classList.toggle('hidden', !data.online || data.online < 2);
      cnt.textContent = `${data.online} online`;
    });

    // Task real-time updates
    WS.on('task:created', data => {
      Toast.info(`New task: "${data.task?.title}"`, 3000);
      refreshCurrentView();
    });

    WS.on('task:updated', () => refreshCurrentView());
    WS.on('task:deleted', () => refreshCurrentView());
    WS.on('comment:created', data => {
      Toast.info('New comment added', 2500);
    });
  }

  async function refreshCurrentView() {
    if (_currentView === 'tasks')     { await Tasks.load(); Tasks.renderListView(views.tasks); }
    if (_currentView === 'kanban')    { await Tasks.load(); Tasks.renderKanbanView(views.kanban); }
    if (_currentView === 'dashboard' || _currentView === 'analytics') { Dashboard.render(views[_currentView]); }
    updateNavBadge();
  }

  function updateNavBadge() {
    const undone = Tasks.getAll().filter(t => t.status !== 'done').length;
    const badge = document.getElementById('nav-task-count');
    if (badge) { badge.textContent = undone; badge.classList.toggle('hidden', undone === 0); }
  }

})();
