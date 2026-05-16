/* components.js — Toasts, Modal, Confirm, shared UI helpers */

// ── Toasts ─────────────────────────────────────────────────────
const Toast = (() => {
  const container = () => document.getElementById('toast-container');

  const icons = {
    success: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 6L9 17l-5-5"/></svg>`,
    error:   `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`,
    info:    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
    warning: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  };

  function show(msg, type = 'info', duration = 4000) {
    const t = document.createElement('div');
    t.className = `toast toast-${type}`;
    t.innerHTML = `
      <span class="toast-icon">${icons[type] || icons.info}</span>
      <span class="toast-msg">${msg}</span>
      <span class="toast-close" role="button">&#x2715;</span>
    `;
    t.querySelector('.toast-close').onclick = () => remove(t);
    container().appendChild(t);
    if (duration > 0) setTimeout(() => remove(t), duration);
    return t;
  }

  function remove(el) {
    el.classList.add('removing');
    setTimeout(() => el.remove(), 220);
  }

  return {
    success: (m, d) => show(m, 'success', d),
    error:   (m, d) => show(m, 'error',   d),
    info:    (m, d) => show(m, 'info',    d),
    warning: (m, d) => show(m, 'warning', d),
  };
})();

// ── Modal ──────────────────────────────────────────────────────
const Modal = (() => {
  let _onClose = null;

  function open(title, bodyHTML, options = {}) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = bodyHTML;
    document.getElementById('modal-overlay').classList.remove('hidden');
    _onClose = options.onClose || null;
    document.getElementById('modal-close').onclick = close;
    document.getElementById('modal-overlay').onclick = e => {
      if (e.target === document.getElementById('modal-overlay')) close();
    };
    if (options.onReady) options.onReady(document.getElementById('modal-body'));
  }

  function close() {
    document.getElementById('modal-overlay').classList.add('hidden');
    document.getElementById('modal-body').innerHTML = '';
    if (_onClose) { _onClose(); _onClose = null; }
  }

  function setBody(html) {
    document.getElementById('modal-body').innerHTML = html;
  }

  return { open, close, setBody };
})();

// ── Confirm ────────────────────────────────────────────────────
function confirmDialog(title, message, onConfirm) {
  Modal.open(title, `
    <div class="confirm-box">
      <div class="confirm-icon">⚠️</div>
      <h3>${title}</h3>
      <p>${message}</p>
      <div class="confirm-actions">
        <button class="btn btn-ghost" id="confirm-cancel">Cancel</button>
        <button class="btn btn-danger" id="confirm-ok">Delete</button>
      </div>
    </div>
  `, {
    onReady: body => {
      body.querySelector('#confirm-cancel').onclick = Modal.close;
      body.querySelector('#confirm-ok').onclick = () => { Modal.close(); onConfirm(); };
    }
  });
}

// ── Helpers ────────────────────────────────────────────────────
function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function isOverdue(due) {
  if (!due) return false;
  return new Date(due) < new Date() ;
}

function timeAgo(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function priorityBadge(p) {
  return `<span class="badge badge-${p}"><span class="badge-dot" style="background:var(--c-${p})"></span>${p}</span>`;
}

function statusBadge(s) {
  const labels = { todo:'To Do', in_progress:'In Progress', review:'Review', done:'Done' };
  return `<span class="badge badge-${s}">${labels[s] || s}</span>`;
}

function avatarLetter(name) {
  return (name || '?').charAt(0).toUpperCase();
}

function el(tag, cls, html = '') {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

const COLORS = ['#6366f1','#8b5cf6','#ec4899','#ef4444','#f97316','#eab308','#22c55e','#06b6d4','#3b82f6','#14b8a6'];
