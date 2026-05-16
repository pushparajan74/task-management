/* auth.js — Login & Register UI logic */

const Auth = (() => {

  function init() {
    // Toggle between forms
    document.getElementById('go-register').onclick = e => { e.preventDefault(); showRegister(); };
    document.getElementById('go-login').onclick    = e => { e.preventDefault(); showLogin(); };

    // Password toggle
    document.querySelectorAll('.toggle-pw').forEach(btn => {
      btn.onclick = () => {
        const inp = document.getElementById(btn.dataset.target);
        inp.type = inp.type === 'password' ? 'text' : 'password';
      };
    });

    // Login form
    document.getElementById('login-form').onsubmit = async e => {
      e.preventDefault();
      await doLogin();
    };

    // Register form
    document.getElementById('register-form').onsubmit = async e => {
      e.preventDefault();
      await doRegister();
    };
  }

  function showLogin() {
    document.getElementById('login-form-wrap').classList.remove('hidden');
    document.getElementById('register-form-wrap').classList.add('hidden');
    clearErrors();
  }

  function showRegister() {
    document.getElementById('register-form-wrap').classList.remove('hidden');
    document.getElementById('login-form-wrap').classList.add('hidden');
    clearErrors();
  }

  function clearErrors() {
    ['login-error','register-error'].forEach(id => {
      const el = document.getElementById(id);
      el.textContent = '';
      el.classList.add('hidden');
    });
  }

  function setLoading(btnId, spinnerId, loading) {
    const btn     = document.getElementById(btnId);
    const text    = btn.querySelector('.btn-text');
    const spinner = btn.querySelector('.btn-spinner');
    btn.disabled  = loading;
    text.classList.toggle('hidden', loading);
    spinner.classList.toggle('hidden', !loading);
  }

  async function doLogin() {
    const email    = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const errEl    = document.getElementById('login-error');

    if (!email || !password) {
      errEl.textContent = 'Please fill in all fields.';
      errEl.classList.remove('hidden');
      return;
    }

    setLoading('login-btn', 'login-spinner', true);
    try {
      const data = await API.post('/api/auth/login', { email, password });
      API.setToken(data.accessToken);
      window.dispatchEvent(new CustomEvent('auth:login', { detail: data.user }));
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    } finally {
      setLoading('login-btn', 'login-spinner', false);
    }
  }

  async function doRegister() {
    const username = document.getElementById('reg-username').value.trim();
    const email    = document.getElementById('reg-email').value.trim();
    const password = document.getElementById('reg-password').value;
    const errEl    = document.getElementById('register-error');

    if (!username || !email || !password) {
      errEl.textContent = 'Please fill in all fields.';
      errEl.classList.remove('hidden');
      return;
    }

    setLoading('register-btn', 'register-spinner', true);
    try {
      const data = await API.post('/api/auth/register', { username, email, password });
      API.setToken(data.accessToken);
      window.dispatchEvent(new CustomEvent('auth:login', { detail: data.user }));
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    } finally {
      setLoading('register-btn', 'register-spinner', false);
    }
  }

  return { init, showLogin, showRegister };
})();
