(function () {
  'use strict';

  /* ── Theme toggle ─────────────────────────────────────────── */
  var KEY = 'cc-theme';
  var html = document.documentElement;

  function applyTheme(dark) {
    html.setAttribute('data-theme', dark ? 'dark' : 'light');
    try { localStorage.setItem(KEY, dark ? 'dark' : 'light'); } catch (_) {}
  }

  function prefersDark() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  /* Apply saved preference or system preference on load */
  var saved;
  try { saved = localStorage.getItem(KEY); } catch (_) {}

  if (saved === 'dark')  applyTheme(true);
  else if (saved === 'light') applyTheme(false);
  else applyTheme(prefersDark());

  document.addEventListener('DOMContentLoaded', function () {
    var btn = document.getElementById('themeToggle');
    if (btn) {
      btn.addEventListener('click', function () {
        applyTheme(html.getAttribute('data-theme') !== 'dark');
      });
    }

    /* ── Password visibility toggle ─────────────────────── */
    window.togglePassword = function (inputId, btn) {
      var input = document.getElementById(inputId);
      if (!input) return;
      var isText = input.type === 'text';
      input.type = isText ? 'password' : 'text';
      var svg = btn.querySelector('.cc-eye-icon');
      if (!svg) return;
      if (isText) {
        svg.innerHTML = '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>';
      } else {
        svg.innerHTML = '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>';
      }
    };
  });
})();
