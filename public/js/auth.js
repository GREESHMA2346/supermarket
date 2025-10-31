// ======================================
// public/js/auth.js
// - Handles login and registration flows
// - Writes auth token/name/role to localStorage
// - Redirects user based on role
// - Note: Frontend never connects to the DB directly. It calls
//   backend endpoints like /auth/login and /auth/register, and the
//   backend (server.js + db.js) talks to MySQL.
// ======================================
// Helper to show messages
function showMsg(id, text, ok = false) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = text || '';
  el.style.color = ok ? '#059669' : '#dc2626';
}

// --------------- LOGIN ---------------
const loginForm = document.getElementById('loginForm');
if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const email = document.getElementById('email')?.value?.trim();
    const password = document.getElementById('password')?.value?.trim();
    const role = document.getElementById('role')?.value;

    showMsg('msg', ''); // clear

    if (!email || !password || !role) {
      showMsg('msg', 'Please fill all fields');
      return;
    }

    try {
      const res = await fetch('/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, role })
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        showMsg('msg', data.error || 'Login failed');
        return;
      }

      // Save session
      localStorage.setItem('token', data.token);
      localStorage.setItem('role', data.role);
      localStorage.setItem('name', data.name || '');

      // Redirect by role
      if (data.role === 'admin') window.location.href = '/admin.html';
      else if (data.role === 'staff') window.location.href = '/staff.html';
      else window.location.href = '/customer.html';
    } catch (err) {
      console.error('[LOGIN ERR]', err);
      showMsg('msg', 'Network error. Is the server running?');
    }
  });
}

// --------------- REGISTER ---------------
const registerForm = document.getElementById('registerForm');
if (registerForm) {
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = document.getElementById('name')?.value?.trim();
    const email = document.getElementById('regEmail')?.value?.trim();
    const password = document.getElementById('regPassword')?.value?.trim();

    showMsg('regMsg', ''); // clear

    if (!name || !email || !password) {
      showMsg('regMsg', 'Please fill all fields');
      return;
    }

    try {
      const res = await fetch('/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password })
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        showMsg('regMsg', data.error || 'Registration failed');
        return;
      }

      showMsg('regMsg', 'Registered! Redirecting to login…', true);
      setTimeout(() => (window.location.href = '/login.html'), 800);
    } catch (err) {
      console.error('[REGISTER ERR]', err);
      showMsg('regMsg', 'Network error. Is the server running?');
    }
  });
}
