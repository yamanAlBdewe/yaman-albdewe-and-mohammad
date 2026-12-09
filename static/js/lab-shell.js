/* =========================================================
   VX Simulator — lab page shell
   Runs BEFORE the simulation script. It arranges the page into the lab
   layout by MOVING existing elements (ids, classes and listeners are kept):
     * main column: the canvas card, then graphs and readouts underneath
     * side panel:  Controls (the simulation's own controls) / Notebook / Theory
   It also wires the header Reset / Share buttons and the lab notebook.
   No simulation logic is changed.
   ========================================================= */
(function () {
    const container = document.querySelector('.sim-container');
    const side = document.getElementById('labSide');
    const source = document.getElementById('labSideSource');
    if (!container || !side) return;

    const slug = side.dataset.slug;
    const canvasSection = container.querySelector('.canvas-section');
    const controls = container.querySelector('.controls-section');

    // ---------------- 1. Layout ----------------
    const main = document.createElement('div');
    main.className = 'lab-main';
    container.insertBefore(main, canvasSection);
    main.appendChild(canvasSection);

    const under = document.createElement('div');
    under.className = 'lab-under on-light';
    main.appendChild(under);

    // Graphs that lived inside the canvas card go underneath it.
    const strip = canvasSection.querySelector('.telemetry-strip');
    if (strip) under.appendChild(strip);

    // Readouts ("Physics Data" etc.) sit next to the experiment, not inside the controls.
    const readouts = document.createElement('div');
    readouts.className = 'lab-readouts';
    readouts.id = 'labReadouts';
    if (controls) controls.querySelectorAll('.stats-section').forEach((s) => readouts.appendChild(s));
    if (readouts.children.length) under.appendChild(readouts);

    container.appendChild(side);
    if (controls) document.getElementById('panelControls').appendChild(controls);
    if (source) source.remove();

    // ---------------- 2. Tabs ----------------
    const tabs = Array.from(side.querySelectorAll('.lab-tab'));
    const TAB_KEY = 'vx-lab-tab';

    function selectTab(tab, focus) {
        tabs.forEach((t) => {
            const on = t === tab;
            t.setAttribute('aria-selected', String(on));
            t.tabIndex = on ? 0 : -1;
            document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
        });
        if (focus) tab.focus();
        try { sessionStorage.setItem(TAB_KEY, tab.id); } catch (e) { /* ignore */ }
    }

    tabs.forEach((tab, i) => {
        tab.addEventListener('click', () => selectTab(tab));
        tab.addEventListener('keydown', (e) => {
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
            e.preventDefault();
            const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
            selectTab(next, true);
        });
    });
    try {
        const saved = document.getElementById(sessionStorage.getItem(TAB_KEY) || '');
        if (saved && tabs.includes(saved)) selectTab(saved);
    } catch (e) { /* ignore */ }

    // ---------------- 3. Toast ----------------
    const toast = document.getElementById('labToast');
    let toastTimer = null;
    const isAr = () => window.VXi18n && window.VXi18n.language === 'ar';
    function showToast(en, ar) {
        if (!toast) return;
        toast.textContent = isAr() ? ar : en;
        toast.classList.add('is-on');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.remove('is-on'), 2200);
    }

    // ---------------- 4. Header actions ----------------
    const resetBtn = document.getElementById('labReset');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            const own = document.getElementById('resetBtn');      // every simulation has one
            if (own) own.click();
            showToast('Experiment reset', 'أُعيد ضبط التجربة');
        });
    }

    const shareBtn = document.getElementById('labShare');
    if (shareBtn) {
        shareBtn.addEventListener('click', async () => {
            const url = location.origin + location.pathname;
            const title = document.title;
            try {
                if (navigator.share) {
                    await navigator.share({ title, url });
                    return;
                }
                await navigator.clipboard.writeText(url);
                showToast('Link copied', 'تم نسخ الرابط');
            } catch (err) {
                if (err && err.name === 'AbortError') return;          // share sheet closed
                window.prompt(isAr() ? 'انسخ الرابط:' : 'Copy this link:', url);
            }
        });
    }

    // Theory tab: ask the tutor (sends its first quick question in the current language).
    const ask = document.getElementById('thAskTutor');
    if (ask) {
        ask.addEventListener('click', () => {
            if (window.VXTutor) window.VXTutor.open();
            const chip = document.querySelector('.tutor-chip');
            if (chip) setTimeout(() => chip.click(), 150);
        });
    }

    // ---------------- 5. Notebook ----------------
    const STORE = `vx-notebook-${slug}`;
    const hyp = document.getElementById('nbHypothesis');
    const concl = document.getElementById('nbConclusion');
    const table = document.getElementById('nbTable');
    const empty = document.getElementById('nbEmpty');
    const hint = side.querySelector('#panelNotebook .nb-hint');
    const MAX_TRIALS = 30;

    function load() {
        try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; }
    }
    const book = Object.assign({ hypothesis: '', conclusion: '', trials: [] }, load());
    function save() {
        try { localStorage.setItem(STORE, JSON.stringify(book)); } catch (e) { /* storage full or blocked */ }
    }

    const clean = (s) => (s || '').replace(/[⁦-⁩]/g, '').replace(/\s+/g, ' ').trim();

    function isHidden(el) {
        for (let n = el; n && !n.classList.contains('controls-section'); n = n.parentElement) {
            if (n.hidden || getComputedStyle(n).display === 'none') return true;
        }
        return false;
    }

    function controlValue(group) {
        const parts = [];
        const display = group.querySelector('.value-display');
        const select = group.querySelector('select');
        const active = group.querySelector('button.active');
        if (select && select.selectedOptions[0]) parts.push(clean(select.selectedOptions[0].textContent));
        if (active) parts.push(clean(active.textContent));
        if (display) parts.push(clean(display.textContent));
        else group.querySelectorAll('input[type="range"], input[type="number"], input[type="text"]').forEach((el) => {
            if (el.value !== '') parts.push(el.value);
        });
        return parts.filter(Boolean).join(' ');
    }

    // One row: [[label, value], ...] from the visible controls and the live readouts.
    function snapshot() {
        const cols = [];
        if (controls) {
            controls.querySelectorAll('.control-group').forEach((g) => {
                if (g.classList.contains('checkbox-group') || isHidden(g)) return;
                const label = Array.from(g.children).find((el) => el.tagName === 'LABEL' && !el.classList.contains('checkbox-label'));
                const value = controlValue(g);
                if (!label || !value) return;
                const owner = g.closest('.ball-config');
                const prefix = owner && owner.querySelector('h4') ? clean(owner.querySelector('h4').textContent) + ' · ' : '';
                cols.push([prefix + clean(label.textContent), value]);
            });
        }
        const sections = readouts.querySelectorAll('.stats-section');
        sections.forEach((sec) => {
            if (sec.hidden) return;                 // a readout card the simulation has hidden
            const head = sections.length > 1 && sec.querySelector('h4') ? clean(sec.querySelector('h4').textContent) + ' · ' : '';
            sec.querySelectorAll('.stat-item').forEach((item) => {
                const l = clean((item.querySelector('.stat-label') || {}).textContent);
                const v = clean((item.querySelector('.stat-value') || {}).textContent);
                if (l && v) cols.push([head + l, v]);
            });
        });
        document.querySelectorAll('.gas-info-panel .info-item').forEach((item) => {
            const l = clean((item.querySelector('.info-label') || {}).textContent);
            const v = clean((item.querySelector('.info-value') || {}).textContent);
            if (l && v) cols.push([l, v]);
        });
        return cols;
    }

    function render() {
        const thead = table.tHead;
        const tbody = table.tBodies[0];
        thead.innerHTML = '';
        tbody.innerHTML = '';
        empty.hidden = book.trials.length > 0;
        table.hidden = book.trials.length === 0;
        if (!book.trials.length) return;

        const headers = [];
        book.trials.forEach((t) => t.cols.forEach(([l]) => { if (!headers.includes(l)) headers.push(l); }));

        const hr = document.createElement('tr');
        ['#', isAr() ? 'التوقع' : 'Prediction'].concat(headers, ['']).forEach((h) => {
            const th = document.createElement('th');
            th.textContent = h;
            hr.appendChild(th);
        });
        thead.appendChild(hr);

        book.trials.forEach((t, i) => {
            const tr = document.createElement('tr');
            const map = new Map(t.cols);
            [String(i + 1), t.prediction || '—'].concat(headers.map((h) => map.get(h) || '—')).forEach((v, ci) => {
                const td = document.createElement('td');
                td.textContent = v;
                if (ci === 1) td.className = 'nb-pred';
                tr.appendChild(td);
            });
            const del = document.createElement('td');
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'nb-del';
            btn.setAttribute('aria-label', isAr() ? `حذف المحاولة ${i + 1}` : `Delete trial ${i + 1}`);
            btn.innerHTML = '<i class="fa-solid fa-xmark"></i>';
            btn.addEventListener('click', () => { book.trials.splice(i, 1); save(); render(); });
            del.appendChild(btn);
            tr.appendChild(del);
            tbody.appendChild(tr);
        });
    }

    hyp.value = book.hypothesis;
    concl.value = book.conclusion;
    hyp.addEventListener('input', () => { book.hypothesis = hyp.value; hint.classList.remove('is-warn'); save(); });
    concl.addEventListener('input', () => { book.conclusion = concl.value; save(); });
    // Keys typed in the notebook must not reach the simulation's keyboard shortcuts.
    [hyp, concl].forEach((el) => el.addEventListener('keydown', (e) => e.stopPropagation()));

    document.getElementById('nbRecord').addEventListener('click', () => {
        if (!hyp.value.trim()) {
            hint.classList.add('is-warn');
            hyp.focus();
            return;
        }
        if (book.trials.length >= MAX_TRIALS) book.trials.shift();
        const unit = side.querySelector('.nb-unit');
        book.trials.push({
            prediction: hyp.value.trim() + (unit ? ' ' + clean(unit.textContent) : ''),
            cols: snapshot(),
        });
        save();
        render();
        const wrap = table.parentElement;
        wrap.scrollLeft = 0;
        showToast(`Trial ${book.trials.length} recorded`, `سُجّلت المحاولة ${book.trials.length}`);
    });

    document.getElementById('nbClear').addEventListener('click', () => {
        if (!book.trials.length) return;
        const ok = window.confirm(isAr() ? 'حذف كل المحاولات المسجّلة؟' : 'Delete all recorded trials?');
        if (!ok) return;
        book.trials = [];
        save();
        render();
    });

    render();
    // Re-label the generated table when the language changes (and once i18n.js has applied the saved one).
    const langBtn = document.getElementById('langToggle');
    if (langBtn) langBtn.addEventListener('click', () => setTimeout(render, 0));
    document.addEventListener('DOMContentLoaded', () => setTimeout(render, 0));
})();
