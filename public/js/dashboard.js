/* dashboard.js — Analytics dashboard with charts and activity feed */

const Dashboard = (() => {

  async function render(container) {
    container.innerHTML = `<div style="padding:20px;text-align:center;color:var(--c-text-3)">Loading dashboard…</div>`;
    try {
      const data = await API.get('/api/analytics/dashboard');
      renderDashboard(container, data);
    } catch(err) {
      container.innerHTML = `<p style="color:var(--c-critical)">Failed to load: ${err.message}</p>`;
    }
  }

  function renderDashboard(container, { stats, priority, weekly, activity }) {
    container.innerHTML = '';
    container.appendChild(buildHeader());
    container.appendChild(buildStatGrid(stats));
    const twoCol = el('div', 'analytics-grid');
    twoCol.appendChild(buildDonutChart(stats));
    twoCol.appendChild(buildPriorityChart(priority));
    container.appendChild(twoCol);
    const twoCol2 = el('div', 'analytics-grid');
    twoCol2.appendChild(buildWeeklyChart(weekly));
    twoCol2.appendChild(buildActivityFeed(activity));
    container.appendChild(twoCol2);
  }

  function buildHeader() {
    const d = el('div', '');
    d.style.cssText = 'margin-bottom:24px;';
    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const user = JSON.parse(localStorage.getItem('tf_user') || '{}');
    d.innerHTML = `
      <h2 class="section-title" style="margin-bottom:4px">${greeting}, ${user.username || 'there'} 👋</h2>
      <p style="color:var(--c-text-3);font-size:var(--fs-sm)">Here's an overview of your workspace.</p>
    `;
    return d;
  }

  function buildStatGrid(s) {
    const items = [
      { cls:'total',    icon:'📋', value: s.total,       label:'Total Tasks' },
      { cls:'done',     icon:'✅', value: s.done,        label:'Completed' },
      { cls:'progress', icon:'⚡', value: s.in_progress, label:'In Progress' },
      { cls:'review',   icon:'🔍', value: s.review,      label:'In Review' },
      { cls:'overdue',  icon:'🔴', value: s.overdue,     label:'Overdue' },
    ];
    const grid = el('div', 'stat-grid');
    items.forEach(item => {
      const card = el('div', `stat-card ${item.cls} fade-in`);
      card.innerHTML = `
        <div class="stat-icon" style="background:var(--c-surface-2)">${item.icon}</div>
        <div class="stat-value">${item.value || 0}</div>
        <div class="stat-label">${item.label}</div>
      `;
      grid.appendChild(card);
    });
    return grid;
  }

  function buildDonutChart(s) {
    const card = el('div', 'chart-card');
    const total = s.total || 1;
    const segments = [
      { label:'Done',        value: s.done,        color:'#22c55e' },
      { label:'In Progress', value: s.in_progress,  color:'#3b82f6' },
      { label:'Review',      value: s.review,       color:'#f59e0b' },
      { label:'To Do',       value: s.todo,         color:'#64748b' },
    ];

    // Build SVG donut
    const r = 52, cx = 60, cy = 60, strokeW = 16;
    const circ = 2 * Math.PI * r;
    let offset = 0;
    const paths = segments.map(seg => {
      const frac = (seg.value || 0) / total;
      const dash = `${frac * circ} ${circ}`;
      const path = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${seg.color}" stroke-width="${strokeW}" stroke-dasharray="${dash}" stroke-dashoffset="${-offset * circ}" stroke-linecap="round" transform="rotate(-90 ${cx} ${cy})" />`;
      offset += frac;
      return path;
    }).join('');

    const pct = total > 0 ? Math.round(((s.done||0) / total) * 100) : 0;
    const legend = segments.map(seg =>
      `<div class="legend-item"><span class="legend-dot" style="background:${seg.color}"></span><span>${seg.label}: <strong>${seg.value||0}</strong></span></div>`
    ).join('');

    card.innerHTML = `
      <div class="chart-title">Completion Overview</div>
      <div class="donut-wrap">
        <svg class="donut-svg" width="120" height="120" viewBox="0 0 120 120">
          <circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--c-surface-2)" stroke-width="${strokeW}" />
          ${paths}
          <text x="60" y="58" text-anchor="middle" font-size="18" font-weight="800" fill="var(--c-text)">${pct}%</text>
          <text x="60" y="72" text-anchor="middle" font-size="9" fill="var(--c-text-3)">complete</text>
        </svg>
        <div class="donut-legend">${legend}</div>
      </div>
    `;
    return card;
  }

  function buildPriorityChart(priority) {
    const card = el('div', 'chart-card');
    const maxVal = Math.max(...(priority.map(p => p.count)), 1);
    const order = ['critical','high','medium','low'];
    const colors = { critical:'#ef4444', high:'#f97316', medium:'#eab308', low:'#22c55e' };
    const labels = { critical:'Critical', high:'High', medium:'Medium', low:'Low' };

    const bars = order.map(p => {
      const row = priority.find(r => r.priority === p) || { count: 0 };
      const pct = Math.round((row.count / maxVal) * 100);
      return `
        <div class="pbar-row">
          <div class="pbar-label"><span>${labels[p]}</span><span>${row.count}</span></div>
          <div class="pbar-track"><div class="pbar-fill" style="width:${pct}%;background:${colors[p]}"></div></div>
        </div>
      `;
    }).join('');

    card.innerHTML = `<div class="chart-title">Priority Breakdown</div><div class="priority-bars">${bars}</div>`;
    return card;
  }

  function buildWeeklyChart(weekly) {
    const card = el('div', 'chart-card');
    // Build 7-day data
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const key = d.toISOString().substring(0, 10);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' });
      const found = weekly.find(w => w.day === key);
      days.push({ label, count: found ? found.count : 0 });
    }
    const maxCount = Math.max(...days.map(d => d.count), 1);
    const bars = days.map(d => {
      const h = Math.max(Math.round((d.count / maxCount) * 60), 4);
      return `<div class="heatmap-bar" style="height:${h}px;background:${d.count>0?'var(--c-primary)':'var(--c-surface-2)'}" title="${d.count} tasks on ${d.label}"></div>`;
    }).join('');
    const lbls = days.map(d => `<div class="heatmap-label">${d.label}</div>`).join('');
    card.innerHTML = `
      <div class="chart-title">7-Day Activity</div>
      <div class="heatmap">${bars}</div>
      <div class="heatmap-labels">${lbls}</div>
    `;
    return card;
  }

  function buildActivityFeed(activity) {
    const card = el('div', 'chart-card');
    const actionLabels = {
      created: 'created task', updated: 'updated task',
      deleted: 'deleted task', status_changed: 'changed status of'
    };
    const items = (activity || []).slice(0, 8).map(a => {
      let meta = {};
      try { meta = JSON.parse(a.meta || '{}'); } catch {}
      const action = actionLabels[a.action] || a.action;
      const detail = meta.title || meta.name || (meta.to ? `→ ${meta.to}` : '');
      return `
        <div class="activity-item">
          <div class="activity-avatar">${avatarLetter(a.username)}</div>
          <div class="activity-body">
            <div class="activity-text"><strong>${a.username}</strong> ${action} <em>${detail}</em></div>
            <div class="activity-time">${timeAgo(a.created_at)}</div>
          </div>
        </div>
      `;
    }).join('') || '<p style="font-size:12px;color:var(--c-text-3);padding:8px">No recent activity</p>';

    card.innerHTML = `<div class="chart-title">Recent Activity</div><div class="activity-feed">${items}</div>`;
    return card;
  }

  return { render };
})();
