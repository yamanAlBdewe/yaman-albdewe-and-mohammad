/* VX Simulator — "The Lab" catalogue: search, subject and level filters.
   The subject can come from the link (/lab?d=physics). */
(function () {
    const grid = document.getElementById('labGrid');
    if (!grid) return;
    const cards = Array.from(grid.querySelectorAll('.x-card'));
    const search = document.getElementById('labSearch');
    const level = document.getElementById('levelFilter');
    const chips = Array.from(document.querySelectorAll('.c-bar .chip'));
    const count = document.getElementById('labCount');
    const none = document.getElementById('labNone');

    const params = new URLSearchParams(location.search);
    let subject = ['physics', 'chemistry'].includes(params.get('d')) ? params.get('d') : 'all';

    const norm = (s) => (s || '').toLowerCase().replace(/[⁦-⁩]/g, '').normalize('NFKD').replace(/[̀-ͯ]/g, '');

    function apply() {
        const q = norm(search.value.trim());
        let shown = 0;
        cards.forEach((card) => {
            // Search both the English data and the visible text (Arabic when the page is translated).
            const hay = norm(card.dataset.search + ' ' + card.textContent);
            const ok = (subject === 'all' || card.dataset.d === subject)
                && (level.value === 'all' || card.dataset.level === level.value)
                && (!q || q.split(/\s+/).every((word) => hay.includes(word)));
            card.hidden = !ok;
            if (ok) shown++;
        });
        const ar = window.VXi18n && window.VXi18n.language === 'ar';
        count.textContent = ar ? `${shown} تجارب` : `${shown} experiment${shown === 1 ? '' : 's'}`;
        none.hidden = shown > 0;
        chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.d === subject)));
    }

    chips.forEach((c) => c.addEventListener('click', () => {
        subject = c.dataset.d;
        const url = new URL(location.href);
        if (subject === 'all') url.searchParams.delete('d'); else url.searchParams.set('d', subject);
        history.replaceState(null, '', url);
        apply();
    }));
    search.addEventListener('input', apply);
    level.addEventListener('change', apply);
    document.getElementById('langToggle')?.addEventListener('click', () => setTimeout(apply, 0));
    document.addEventListener('DOMContentLoaded', apply);   // after i18n.js has applied the saved language
    apply();
})();
