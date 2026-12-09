// VX Simulator — page theme.
// 1. Canvases: each simulation script picks its canvas palette from body[data-theme].
//    "dark" is fixed here and means "navy canvas" — canvases are navy in both page modes.
// 2. Page mode: html[data-mode] is "light" or "dark" (set before first paint in base.html,
//    remembered in localStorage "vx-mode"), switched by the #modeToggle button.
(function () {
    document.body.setAttribute('data-theme', 'dark');
    try { localStorage.removeItem('theme'); } catch (e) { /* storage unavailable */ }

    const KEY = 'vx-mode';
    const root = document.documentElement;
    const btn = document.getElementById('modeToggle');
    const current = () => (root.getAttribute('data-mode') === 'dark' ? 'dark' : 'light');

    // The button describes what it will do; written in the current language.
    function updateButton() {
        if (!btn) return;
        const dark = current() === 'dark';
        const ar = root.lang === 'ar';
        const text = dark
            ? (ar ? 'التبديل إلى الوضع الفاتح' : 'Switch to light mode')
            : (ar ? 'التبديل إلى الوضع الداكن' : 'Switch to dark mode');
        btn.querySelector('i').className = dark ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
        btn.setAttribute('aria-label', text);
        btn.setAttribute('title', text);
        btn.setAttribute('aria-pressed', String(dark));
    }

    function setMode(mode) {
        root.setAttribute('data-mode', mode);
        try { localStorage.setItem(KEY, mode); } catch (e) { /* ignore */ }
        updateButton();
        window.dispatchEvent(new CustomEvent('vx-mode', { detail: mode }));
    }

    if (btn) btn.addEventListener('click', () => setMode(current() === 'dark' ? 'light' : 'dark'));
    if (!root.hasAttribute('data-mode')) root.setAttribute('data-mode', 'light');
    updateButton();

    // Keep the button label in the right language.
    const lang = document.getElementById('langToggle');
    if (lang) lang.addEventListener('click', () => setTimeout(updateButton, 0));
    document.addEventListener('DOMContentLoaded', () => setTimeout(updateButton, 0));
})();
