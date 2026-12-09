/* =========================================================
   VX Simulator — Calorimetry: specific heat of a metal
   A metal heated to T_m is dropped into water at T_w in a coffee-cup
   calorimeter. Heat flows at a rate k (T_metal − T_water):
       m_m c_m dT_m/dt = −k (T_m − T_w)
       m_w c_w dT_w/dt = +k (T_m − T_w) − loss (T_w − T_room)
   With perfect insulation (loss = 0) the heat lost by the metal always
   equals the heat gained by the water, and both reach
       T_f = (m_m c_m T_m + m_w c_w T_w) / (m_m c_m + m_w c_w).
   The motion is sped up so the run takes a few seconds.
   ========================================================= */
(function () {
    const CW = 4.184;          // J/(g·°C)
    const K = 25;              // W/°C, heat transfer between metal and water (sped up)
    const LOSS = 3;            // W/°C to the room when not insulated
    const T_ROOM = 22;
    const METALS = {
        Al: { c: 0.897, en: 'Aluminium', ar: 'الألومنيوم', col: ['#E6E9F2', '#9EA5BA'] },
        Ti: { c: 0.523, en: 'Titanium', ar: 'التيتانيوم', col: ['#C9CCD6', '#7D8394'] },
        Fe: { c: 0.449, en: 'Iron', ar: 'الحديد', col: ['#A4A8B4', '#5F6472'] },
        Cu: { c: 0.385, en: 'Copper', ar: 'النحاس', col: ['#F0A070', '#A5552A'] },
        Ag: { c: 0.235, en: 'Silver', ar: 'الفضة', col: ['#FFFFFF', '#B9BECC'] },
        Pb: { c: 0.129, en: 'Lead', ar: 'الرصاص', col: ['#8F96AC', '#4D5368'] },
    };

    const $ = (id) => document.getElementById(id);
    const canvas = $('canvas');
    const ctx = canvas.getContext('2d');
    const startBtn = $('startBtn');
    window.addEventListener('load', () => {
        setTimeout(() => $('loadingScreen').classList.add('hidden'), 800);
    });
    const isAr = () => window.VXi18n && window.VXi18n.language === 'ar';
    const tr = (en, ar) => (isAr() ? ar : en);

    const st = {
        metal: 'Al', mm: 50, tm0: 100, mw: 100, tw0: 20, unknown: false, hidden: 'Fe',
        insulated: true, graphs: true,
        phase: 'heating', move: 0, Tm: 100, Tw: 20, t: 0, lost: 0,
        hist: { tm: [], tw: [], qw: [], qm: [] }, clock: 0, guess: null,
    };
    const metal = () => METALS[st.unknown ? st.hidden : st.metal];
    const Cm = () => st.mm * metal().c;
    const Cw = () => st.mw * CW;
    const idealTf = () => (Cm() * st.tm0 + Cw() * st.tw0) / (Cm() + Cw());
    const qWater = () => Cw() * (st.Tw - st.tw0);
    const qMetal = () => Cm() * (st.Tm - st.tm0);               // negative: heat lost

    function step(dt) {
        const h = 0.01;
        let left = dt;
        while (left > 1e-9) {
            const d = Math.min(h, left);
            left -= d;
            const flow = K * (st.Tm - st.Tw);                    // W from metal to water
            const loss = st.insulated ? 0 : LOSS * (st.Tw - T_ROOM);
            st.Tm -= (flow / Cm()) * d;
            st.Tw += ((flow - loss) / Cw()) * d;
            st.lost += loss * d;
            st.t += d;
        }
    }

    // ---------------- Controls ----------------
    function setStartLabel() {
        startBtn.disabled = st.phase !== 'heating';
        startBtn.innerHTML = '<i class="fa-solid fa-hand-holding"></i> Transfer the Metal';
    }
    function reset() {
        st.phase = 'heating'; st.move = 0; st.Tm = st.tm0; st.Tw = st.tw0; st.t = 0; st.lost = 0;
        st.hist = { tm: [], tw: [], qw: [], qm: [] }; st.clock = 0;
        setStartLabel();
        refresh();
    }
    function bind(id, key, fmt) {
        $(id).addEventListener('input', (e) => {
            st[key] = parseFloat(e.target.value);
            $(id + 'Display').textContent = fmt(st[key]);
            reset();
        });
    }
    bind('mm', 'mm', (v) => `${v} g`);
    bind('tm', 'tm0', (v) => `${v} °C`);
    bind('mw', 'mw', (v) => `${v} g`);
    bind('tw', 'tw0', (v) => `${v} °C`);
    $('metal').addEventListener('change', (e) => { st.metal = e.target.value; reset(); });
    $('insulated').addEventListener('change', (e) => { st.insulated = e.target.checked; reset(); });
    $('showGraphs').addEventListener('change', (e) => {
        st.graphs = e.target.checked;
        $('telemetryStrip').classList.toggle('is-hidden', !st.graphs);
        drawGraphs();
    });
    $('unknown').addEventListener('change', (e) => {
        st.unknown = e.target.checked;
        if (st.unknown) {
            const keys = Object.keys(METALS).filter((k) => k !== st.metal);
            st.hidden = keys[Math.floor(Math.random() * keys.length)];
        }
        $('metalGroup').hidden = st.unknown;
        $('guessLabel').textContent = st.unknown ? 'Your calculated specific heat (J/g·°C)' : 'Your predicted final temperature (°C)';
        $('guessInput').value = '';
        st.guess = null;
        showGuess();
        reset();
    });
    startBtn.addEventListener('click', () => { if (st.phase === 'heating') { st.phase = 'transfer'; st.move = 0; setStartLabel(); } });
    $('resetBtn').addEventListener('click', reset);

    // ---------------- Answer check ----------------
    function check() {
        const v = parseFloat($('guessInput').value);
        if (!Number.isFinite(v)) st.guess = { key: 'empty' };
        else if (st.unknown) {
            if (st.phase !== 'done') st.guess = { key: 'wait' };
            else {
                const err = Math.abs(v - metal().c) / metal().c;
                st.guess = { key: err <= 0.05 ? 'goodC' : err <= 0.15 ? 'close' : 'badC' };
            }
        } else {
            const err = Math.abs(v - idealTf());
            st.guess = st.phase !== 'done' ? { key: 'waitT' } : { key: err <= 0.3 ? 'goodT' : err <= 1.5 ? 'close' : 'badT' };
        }
        showGuess();
    }
    $('checkBtn').addEventListener('click', check);
    $('guessInput').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') check(); });
    function showGuess() {
        const el = $('guessResult');
        const g = st.guess;
        el.className = 'guess-result';
        el.setAttribute('data-i18n-skip', '');
        const m = metal();
        let t;
        if (!g) t = st.unknown
            ? tr('Run the experiment, then c = q(water) / (m(metal) × ΔT(metal)).', 'أجرِ التجربة، ثم c = q(water) / (m(metal) × ΔT(metal)).')
            : tr('Use heat lost = heat gained to predict T(final), then press Transfer.', 'استخدم: الحرارة المفقودة = الحرارة المكتسبة لتتوقع T(final)، ثم اضغط «انقل الفلز».');
        else if (g.key === 'empty') t = tr('Type your answer first.', 'اكتب إجابتك أولًا.');
        else if (g.key === 'wait' || g.key === 'waitT') t = tr('Transfer the metal and wait until the temperatures are equal.', 'انقل الفلز وانتظر حتى تتساوى درجتا الحرارة.');
        else if (g.key === 'goodT') { el.classList.add('is-good'); t = tr(`Correct! T(final) = ${idealTf().toFixed(1)} °C.`, `إجابة صحيحة! T(final) = ${idealTf().toFixed(1)} °C.`); }
        else if (g.key === 'goodC') { el.classList.add('is-good'); t = tr(`Correct! c = ${m.c} J/g·°C, so the metal is ${m.en.toLowerCase()}.`, `إجابة صحيحة! c = ${m.c} J/g·°C، إذن الفلز هو ${m.ar}.`); }
        else if (g.key === 'close') { el.classList.add('is-close'); t = tr('Close. Check your temperature changes and use c(water) = 4.184 J/g·°C.', 'قريبة. راجع التغيّرات في درجات الحرارة واستخدم c(water) = 4.184 J/g·°C.'); }
        else if (g.key === 'badT') { el.classList.add('is-bad'); t = tr('Not quite. T(final) = (m₁c₁T₁ + m₂c₂T₂) / (m₁c₁ + m₂c₂).', 'ليست صحيحة. T(final) = (m₁c₁T₁ + m₂c₂T₂) / (m₁c₁ + m₂c₂).'); }
        else { el.classList.add('is-bad'); t = tr('Not quite. q(water) = m c ΔT, then divide by the metal’s mass and its ΔT.', 'ليست صحيحة. q(water) = m c ΔT، ثم اقسم على كتلة الفلز وعلى ΔT الخاص به.'); }
        el.textContent = t;
    }

    // ---------------- Readouts ----------------
    function setText(id, text) {
        const el = $(id);
        if (el.dataset.en !== text) { el.dataset.en = text; el.textContent = text; }
    }
    const signed = (x, d) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(d)}`;
    function stage() {
        if (st.phase === 'heating') return 'Metal heating in boiling water';
        if (st.phase === 'transfer') return 'Moving the metal into the calorimeter';
        if (st.phase === 'mixing') return 'Heat flows from the metal to the water';
        return 'Thermal equilibrium: same temperature';
    }
    function refresh() {
        const started = st.phase === 'mixing' || st.phase === 'done';
        setText('tmStat', `${st.Tm.toFixed(1)} °C`);
        setText('twStat', `${st.Tw.toFixed(1)} °C`);
        setText('dtwStat', started ? `${signed(st.Tw - st.tw0, 1)} °C` : '—');
        setText('dtmStat', started ? `${signed(st.Tm - st.tm0, 1)} °C` : '—');
        setText('qmStat', started ? (st.unknown ? 'Hidden' : `${signed(qMetal(), 0)} J`) : '—');
        setText('qwStat', started ? `${signed(qWater(), 0)} J` : '—');
        const cMeas = started && st.tm0 - st.Tm > 0.5 ? qWater() / (st.mm * (st.tm0 - st.Tm)) : null;
        setText('cStat', st.unknown ? 'Hidden' : st.phase === 'done' && cMeas ? `${cMeas.toFixed(3)} J/g·°C` : '—');
        setText('stageStat', stage());
        drawGraphs();
    }

    // ---------------- Drawing ----------------
    const W = 790, H = 520;
    let fit = 1, offX = 0, offY = 0, dpr = 1;
    function resize() {
        const wrap = canvas.parentElement;
        dpr = window.devicePixelRatio || 1;
        const w = wrap.clientWidth, h = wrap.clientHeight;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        fit = Math.min(w / W, h / H);
        offX = (w - W * fit) / 2;
        offY = (h - H * fit) / 2;
        draw();
        drawGraphs();
    }
    function roundRect(x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }
    function text(str, x, y, o) {
        o = o || {};
        ctx.font = o.font || '500 11px Inter, sans-serif';
        ctx.fillStyle = o.color || 'rgba(220, 226, 255, 0.8)';
        ctx.textAlign = o.align || 'left';
        ctx.textBaseline = o.base || 'alphabetic';
        ctx.fillText(str, x, y);
    }
    // Colour for a temperature: blue (cold) → red (hot)
    function tempColour(T, a) {
        const k = Math.max(0, Math.min(1, (T - 10) / 90));
        return `rgba(${Math.round(70 + 185 * k)}, ${Math.round(140 - 60 * k)}, ${Math.round(255 - 200 * k)}, ${a})`;
    }

    const BEAK = { x: 60, y: 210, w: 170, h: 190 };
    const CUP = { x: 370, y: 200, w: 180, h: 210 };
    const blockSize = () => 26 + st.mm * 0.22;

    function drawHeater() {
        // Hot plate
        ctx.fillStyle = '#3A3F55';
        roundRect(BEAK.x - 20, BEAK.y + BEAK.h, BEAK.w + 40, 26, 6); ctx.fill();
        ctx.fillStyle = '#E8590C';
        ctx.fillRect(BEAK.x - 6, BEAK.y + BEAK.h - 2, BEAK.w + 12, 5);
        // Boiling water
        ctx.fillStyle = tempColour(st.tm0, 0.35);
        ctx.fillRect(BEAK.x + 3, BEAK.y + 40, BEAK.w - 6, BEAK.h - 43);
        for (let i = 0; i < 12; i++) {
            const bx = BEAK.x + 14 + ((i * 37) % (BEAK.w - 28));
            const by = BEAK.y + BEAK.h - 8 - ((st.anim * 60 + i * 23) % (BEAK.h - 52));
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
            ctx.beginPath(); ctx.arc(bx, by, 2 + (i % 3), 0, Math.PI * 2); ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(220, 226, 255, 0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(BEAK.x, BEAK.y); ctx.lineTo(BEAK.x, BEAK.y + BEAK.h); ctx.lineTo(BEAK.x + BEAK.w, BEAK.y + BEAK.h); ctx.lineTo(BEAK.x + BEAK.w, BEAK.y); ctx.stroke();
        text(`${tr('Hot water bath', 'حمّام ماء ساخن')}  ${st.tm0} °C`, BEAK.x + BEAK.w / 2, BEAK.y + BEAK.h + 46, { align: 'center', font: '600 11px Inter', color: 'rgba(220, 226, 255, 0.75)' });
        // Steam
        ctx.strokeStyle = 'rgba(220, 226, 255, 0.25)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
            const sx = BEAK.x + 50 + i * 35;
            ctx.beginPath();
            for (let y = 0; y < 50; y += 4) { const x = sx + Math.sin((y + st.anim * 40) / 8) * 5; if (y === 0) ctx.moveTo(x, BEAK.y + 30 - y); else ctx.lineTo(x, BEAK.y + 30 - y); }
            ctx.stroke();
        }
    }

    function drawCup() {
        // Styrofoam cups (two nested) with lid
        ctx.fillStyle = '#F4F5FF';
        ctx.beginPath();
        ctx.moveTo(CUP.x, CUP.y); ctx.lineTo(CUP.x + 18, CUP.y + CUP.h); ctx.lineTo(CUP.x + CUP.w - 18, CUP.y + CUP.h); ctx.lineTo(CUP.x + CUP.w, CUP.y); ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#0B1038';
        ctx.beginPath();
        ctx.moveTo(CUP.x + 10, CUP.y + 6); ctx.lineTo(CUP.x + 26, CUP.y + CUP.h - 10); ctx.lineTo(CUP.x + CUP.w - 26, CUP.y + CUP.h - 10); ctx.lineTo(CUP.x + CUP.w - 10, CUP.y + 6); ctx.closePath();
        ctx.fill();
        // Water
        const top = CUP.y + 70;
        ctx.fillStyle = tempColour(st.Tw, 0.5);
        ctx.beginPath();
        const xl = (y) => CUP.x + 10 + ((y - CUP.y - 6) / (CUP.h - 16)) * 16;
        const xr = (y) => CUP.x + CUP.w - 10 - ((y - CUP.y - 6) / (CUP.h - 16)) * 16;
        ctx.moveTo(xl(top), top); ctx.lineTo(xl(CUP.y + CUP.h - 10), CUP.y + CUP.h - 10); ctx.lineTo(xr(CUP.y + CUP.h - 10), CUP.y + CUP.h - 10); ctx.lineTo(xr(top), top); ctx.closePath();
        ctx.fill();
        // Lid
        ctx.fillStyle = '#DDE1F5';
        roundRect(CUP.x - 8, CUP.y - 12, CUP.w + 16, 14, 4); ctx.fill();
        text(tr('Coffee-cup calorimeter', 'مسعر كوب القهوة'), CUP.x + CUP.w / 2, CUP.y + CUP.h + 46, { align: 'center', font: '600 11px Inter', color: 'rgba(220, 226, 255, 0.75)' });
        // Thermometer
        const tx = CUP.x + CUP.w - 46;
        ctx.fillStyle = '#FFFFFF';
        roundRect(tx - 5, CUP.y - 110, 10, 260, 5); ctx.fill();
        const frac = Math.max(0, Math.min(1, st.Tw / 100));
        ctx.fillStyle = '#E03131';
        ctx.fillRect(tx - 2, CUP.y + 140 - frac * 240, 4, frac * 240 + 4);
        ctx.beginPath(); ctx.arc(tx, CUP.y + 148, 8, 0, Math.PI * 2); ctx.fill();
        // Digital reading
        ctx.fillStyle = '#20275E';
        roundRect(tx + 12, CUP.y - 110, 86, 34, 8); ctx.fill();
        text(`${st.Tw.toFixed(1)} °C`, tx + 55, CUP.y - 87, { align: 'center', font: '700 15px "Geist Mono", monospace', color: '#FFB86B' });
        // Stirrer
        const sy = Math.sin(st.anim * 6) * (st.phase === 'mixing' ? 10 : 0);
        ctx.strokeStyle = '#C7CDFF';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(CUP.x + 50, CUP.y - 60 + sy); ctx.lineTo(CUP.x + 50, CUP.y + 150 + sy); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(CUP.x + 36, CUP.y + 150 + sy); ctx.lineTo(CUP.x + 64, CUP.y + 150 + sy); ctx.stroke();
    }

    function blockPos() {
        const s = blockSize();
        const inBeaker = { x: BEAK.x + BEAK.w / 2, y: BEAK.y + 110 };
        const inCup = { x: CUP.x + CUP.w / 2 + 4, y: CUP.y + CUP.h - 30 - s / 2 };
        if (st.phase === 'heating') return inBeaker;
        if (st.phase === 'transfer') {
            const k = st.move;
            const x = inBeaker.x + (inCup.x - inBeaker.x) * k;
            const y = inBeaker.y + (inCup.y - inBeaker.y) * k - Math.sin(Math.PI * k) * 170;
            return { x, y };
        }
        return inCup;
    }

    function drawBlock() {
        const p = blockPos();
        const s = blockSize();
        const c = metal().col;
        // String from above while it is hanging or moving
        if (st.phase === 'heating' || st.phase === 'transfer') {
            ctx.strokeStyle = 'rgba(220, 226, 255, 0.6)';
            ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(p.x, p.y - s / 2); ctx.lineTo(p.x, p.y - s / 2 - 120); ctx.stroke();
        }
        const g = ctx.createLinearGradient(p.x - s / 2, p.y - s / 2, p.x + s / 2, p.y + s / 2);
        g.addColorStop(0, c[0]);
        g.addColorStop(1, c[1]);
        ctx.fillStyle = g;
        roundRect(p.x - s / 2, p.y - s / 2, s, s, 4); ctx.fill();
        // Hot glow
        const hot = Math.max(0, (st.Tm - st.Tw) / 80);
        if (hot > 0.02) {
            ctx.strokeStyle = `rgba(255, 120, 60, ${0.8 * hot})`;
            ctx.lineWidth = 3;
            roundRect(p.x - s / 2 - 2, p.y - s / 2 - 2, s + 4, s + 4, 5); ctx.stroke();
        }
        text(st.unknown ? '?' : st.metal, p.x, p.y + 5, { align: 'center', font: '700 13px Inter', color: '#0B1038' });
        // Heat-flow arrows during mixing
        if (st.phase === 'mixing') {
            const n = Math.min(6, Math.ceil((st.Tm - st.Tw) / 6));
            for (let i = 0; i < n; i++) {
                const a = (i / n) * Math.PI * 2 + st.anim;
                const r0 = s / 2 + 6, r1 = s / 2 + 22;
                ctx.strokeStyle = 'rgba(255, 140, 60, 0.85)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(p.x + Math.cos(a) * r0, p.y + Math.sin(a) * r0);
                ctx.lineTo(p.x + Math.cos(a) * r1, p.y + Math.sin(a) * r1);
                ctx.stroke();
            }
        }
    }

    function drawGauges() {
        const x0 = 604, y0 = 20, w = 172, h = 300;
        roundRect(x0, y0, w, h, 14);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        ctx.lineWidth = 1;
        ctx.stroke();
        text(tr('TEMPERATURES', 'درجات الحرارة'), x0 + 12, y0 + 20, { font: '500 9.5px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.6)' });
        const bar = (cx, T, label) => {
            const top = y0 + 40, bot = y0 + h - 50;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
            roundRect(cx - 12, top, 24, bot - top, 10); ctx.fill();
            const hh = ((bot - top) * Math.max(0, Math.min(100, T))) / 100;
            ctx.fillStyle = tempColour(T, 0.9);
            roundRect(cx - 12, bot - hh, 24, hh, 10); ctx.fill();
            text(`${T.toFixed(1)}°`, cx, bot - hh - 6, { align: 'center', font: '700 11px "Geist Mono", monospace', color: '#FFFFFF' });
            text(label, cx, bot + 18, { align: 'center', font: '600 10.5px Inter', color: 'rgba(220, 226, 255, 0.8)' });
        };
        bar(x0 + 50, st.Tm, tr('metal', 'الفلز'));
        bar(x0 + 122, st.Tw, tr('water', 'الماء'));
        // Heat balance
        const started = st.phase === 'mixing' || st.phase === 'done';
        roundRect(x0, y0 + h + 12, w, 104, 14);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        ctx.stroke();
        text(tr('HEAT (J)', 'الحرارة (J)'), x0 + 12, y0 + h + 32, { font: '500 9.5px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.6)' });
        const qm = started ? -qMetal() : 0, qw = started ? qWater() : 0;
        const mx = Math.max(Cm() * (st.tm0 - idealTf()), 1);
        const row = (y, label, v, col) => {
            text(label, x0 + 12, y + 4, { font: '600 10px Inter' });
            ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
            ctx.fillRect(x0 + 62, y - 5, w - 74, 10);
            ctx.fillStyle = col;
            ctx.fillRect(x0 + 62, y - 5, ((w - 74) * Math.min(v, mx)) / mx, 10);
        };
        row(y0 + h + 52, tr('lost', 'المفقودة'), qm, '#FF8A8A');
        row(y0 + h + 74, tr('gained', 'المكتسبة'), qw, '#8E9BFF');
        text(st.unknown ? `${Math.round(qw)} J` : `${Math.round(qm)} = ${Math.round(qw)}${st.insulated ? '' : ' + ' + Math.round(st.lost)}`, x0 + w / 2, y0 + h + 100, { align: 'center', font: '600 11px "Geist Mono", monospace', color: '#FFFFFF' });
    }

    function drawStatus() {
        let msg;
        let col = '#FFFFFF';
        if (st.phase === 'heating') msg = tr(`The ${st.unknown ? 'unknown metal' : metal().en.toLowerCase()} has reached ${st.tm0} °C in the hot water. Press "Transfer the Metal".`, `وصل ${st.unknown ? 'الفلز المجهول' : metal().ar} إلى ${st.tm0} °C في الماء الساخن. اضغط «انقل الفلز».`);
        else if (st.phase === 'transfer') msg = tr('Moving the hot metal quickly into the calorimeter…', 'نقل الفلز الساخن بسرعة إلى المسعر…');
        else if (st.phase === 'mixing') { msg = tr('Heat flows from the hot metal into the water until both have the same temperature.', 'تنتقل الحرارة من الفلز الساخن إلى الماء حتى تتساوى درجتا حرارتهما.'); col = '#FFB86B'; }
        else { msg = st.insulated ? tr(`Equilibrium at ${st.Tw.toFixed(1)} °C: the heat lost by the metal equals the heat gained by the water.`, `اتزان عند ${st.Tw.toFixed(1)} °C: الحرارة التي فقدها الفلز تساوي الحرارة التي اكتسبها الماء.`) : tr('Some heat escaped to the room, so the water gained less heat than the metal lost.', 'تسرّب جزء من الحرارة إلى الغرفة، لذلك اكتسب الماء حرارة أقل مما فقده الفلز.'); col = '#8CE99A'; }
        ctx.font = '600 12px Inter, sans-serif';
        ctx.fillStyle = col;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(msg, 20, 500, 754);
    }

    function draw() {
        const w = canvas.width / dpr, h = canvas.height / dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#0B1038';
        ctx.fillRect(0, 0, w, h);
        ctx.save();
        ctx.translate(offX, offY);
        ctx.scale(fit, fit);
        drawHeater();
        drawCup();
        drawBlock();
        drawGauges();
        drawStatus();
        ctx.restore();
    }

    // ---------------- Graphs ----------------
    function palette(el) {
        const dark = document.documentElement.getAttribute('data-mode') === 'dark' || !(el && el.closest('.on-light'));
        return {
            axis: dark ? 'rgba(163, 169, 214, 0.45)' : 'rgba(84, 90, 140, 0.35)',
            grid: dark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(34, 40, 110, 0.07)',
            text: dark ? '#A3A9D6' : '#6B7099',
            hot: dark ? '#FF8A8A' : '#E03131',
            cold: dark ? '#8E9BFF' : '#3B4CF0',
        };
    }
    function prepare(el) {
        const r = window.devicePixelRatio || 1;
        const w = el.clientWidth, h = el.clientHeight;
        if (el.width !== Math.round(w * r) || el.height !== Math.round(h * r)) { el.width = Math.round(w * r); el.height = Math.round(h * r); }
        const g = el.getContext('2d');
        g.setTransform(r, 0, 0, r, 0, 0);
        g.clearRect(0, 0, w, h);
        return { g, w, h };
    }
    function chart(el, series, yMax, unit, ticks, extra) {
        const { g, w, h } = prepare(el);
        if (w < 40 || h < 40) return;
        const c = palette(el);
        const box = { x: 40, y: 10, w: w - 50, h: h - 34 };
        g.font = '10px Inter, sans-serif';
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        ticks.forEach((t) => {
            const y = Math.round(box.y + box.h - (t / yMax) * box.h) + 0.5;
            g.strokeStyle = t === 0 ? c.axis : c.grid;
            g.beginPath(); g.moveTo(box.x, y); g.lineTo(box.x + box.w, y); g.stroke();
            g.fillStyle = c.text;
            g.fillText(String(Math.round(t)), box.x - 4, y);
        });
        g.textBaseline = 'alphabetic';
        g.fillText('t →', box.x + box.w, box.y + box.h + 16);
        g.textAlign = 'left';
        g.fillText(unit, box.x + 4, box.y + 8);
        if (extra) extra(g, c, box);
        series.forEach(([arr, key]) => {
            if (arr.length < 2) return;
            g.strokeStyle = c[key];
            g.lineWidth = 2;
            g.beginPath();
            arr.forEach((v, i) => {
                const x = box.x + (i / 299) * box.w;
                const y = box.y + box.h - (Math.max(0, Math.min(v, yMax)) / yMax) * box.h;
                if (i) g.lineTo(x, y); else g.moveTo(x, y);
            });
            g.stroke();
        });
        let lx = box.x + 60;
        g.font = '600 10px Inter, sans-serif';
        series.forEach(([, key, label]) => {
            g.fillStyle = c[key];
            g.fillRect(lx, box.y + 3, 10, 3);
            g.fillText(label, lx + 13, box.y + 8);
            lx += g.measureText(label).width + 30;
        });
    }
    function drawGraphs() {
        if (!st.graphs) return;
        chart($('tempGraph'), [[st.hist.tm, 'hot', tr('metal', 'الفلز')], [st.hist.tw, 'cold', tr('water', 'الماء')]], 100, 'T (°C)', [0, 50, 100], (g, c, box) => {
            if (!st.unknown && st.phase !== 'heating') {
                const y = box.y + box.h - (idealTf() / 100) * box.h;
                g.strokeStyle = c.grid;
                g.setLineDash([4, 4]);
                g.strokeStyle = c.text;
                g.beginPath(); g.moveTo(box.x, y); g.lineTo(box.x + box.w, y); g.stroke();
                g.setLineDash([]);
                g.fillStyle = c.text;
                g.textAlign = 'right';
                g.fillText(`T(final) = ${idealTf().toFixed(1)} °C`, box.x + box.w, y - 4);
            }
        });
        const qMax = Math.max(100, Math.ceil((Cm() * (st.tm0 - idealTf())) / 500) * 500 * 1.1);
        chart($('heatGraph'), [[st.hist.qm, 'hot', tr('lost by the metal', 'مفقودة من الفلز')], [st.hist.qw, 'cold', tr('gained by the water', 'مكتسبة للماء')]], qMax, 'q (J)', [0, qMax / 2, qMax]);
    }

    // ---------------- Main loop ----------------
    let last = 0, tick = 0;
    st.anim = 0;
    function frame(now) {
        // Up to 0.5 s per frame: the heat flow is integrated in 10 ms steps, so slow devices keep real time.
        const dt = last ? Math.min((now - last) / 1000, 0.5) : 0.016;
        last = now;
        st.anim += dt;
        if (st.phase === 'transfer') {
            st.move = Math.min(1, st.move + dt / 1.2);
            if (st.move >= 1) st.phase = 'mixing';
        } else if (st.phase === 'mixing') {
            step(dt);
            st.clock += dt;
            while (st.clock >= 0.05) {
                st.clock -= 0.05;
                st.hist.tm.push(st.Tm); st.hist.tw.push(st.Tw); st.hist.qm.push(-qMetal()); st.hist.qw.push(qWater());
                if (st.hist.tm.length > 300) ['tm', 'tw', 'qm', 'qw'].forEach((k) => st.hist[k].shift());
            }
            if (st.insulated ? Math.abs(st.Tm - st.Tw) < 0.05 : st.t > 14) {
                if (st.insulated) { st.Tm = st.Tw = idealTf(); }
                st.phase = 'done';
                if ($('guessInput').value !== '') check();
            }
        }
        tick += dt;
        if (tick > 0.12) { tick = 0; refresh(); }
        draw();
        requestAnimationFrame(frame);
    }

    window.addEventListener('resize', resize);
    if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas.parentElement);
    const langBtn = $('langToggle');
    if (langBtn) langBtn.addEventListener('click', () => setTimeout(() => { showGuess(); drawGraphs(); }, 0));
    const modeBtn = $('modeToggle');
    if (modeBtn) modeBtn.addEventListener('click', () => setTimeout(drawGraphs, 0));

    reset();
    resize();
    showGuess();
    requestAnimationFrame(frame);
})();
