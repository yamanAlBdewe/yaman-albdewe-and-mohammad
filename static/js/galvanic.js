/* =========================================================
   VX Simulator — Galvanic (voltaic) cell
   The half-cell with the more negative standard reduction potential is
   the anode. With n = lcm(z_anode, z_cathode):
       E°cell = E°cathode − E°anode
       E = E° − (0.0592 / n) log Q,  Q = [anode ion]^(n/z_a) / [cathode ion]^(n/z_c)
   With the switch closed a current I = E / (R + r) flows through a bulb.
   Faraday's law moves the metal: anode loses I·t·M/(z_a F) grams, the
   cathode gains I·t·M/(z_c F) grams, and the ion concentrations change,
   so the voltage falls over time exactly as the Nernst equation says.
   ========================================================= */
(function () {
    const F = 96485;
    const R_LOAD = 10;        // Ω, the bulb
    const R_INT = 2;          // Ω, internal resistance (salt bridge)
    const VOL = 0.1;          // L of solution in each beaker
    const MASS0 = 10;         // g, each electrode at the start
    const METALS = {
        Mg: { E: -2.37, z: 2, M: 24.31, ion: 'Mg²⁺', en: 'Magnesium', ar: 'المغنيسيوم', metal: ['#E8EAF2', '#A9AEC2'], sol: null },
        Zn: { E: -0.76, z: 2, M: 65.38, ion: 'Zn²⁺', en: 'Zinc', ar: 'الخارصين', metal: ['#C7CEDC', '#7E879C'], sol: null },
        Fe: { E: -0.44, z: 2, M: 55.85, ion: 'Fe²⁺', en: 'Iron', ar: 'الحديد', metal: ['#9A9DA8', '#5C606C'], sol: [150, 205, 130] },
        Ni: { E: -0.25, z: 2, M: 58.69, ion: 'Ni²⁺', en: 'Nickel', ar: 'النيكل', metal: ['#D4D7DE', '#8D93A3'], sol: [70, 190, 110] },
        Pb: { E: -0.13, z: 2, M: 207.2, ion: 'Pb²⁺', en: 'Lead', ar: 'الرصاص', metal: ['#8F96AC', '#4D5368'], sol: null },
        Cu: { E: 0.34, z: 2, M: 63.55, ion: 'Cu²⁺', en: 'Copper', ar: 'النحاس', metal: ['#F0A070', '#A5552A'], sol: [60, 130, 245] },
        Ag: { E: 0.8, z: 1, M: 107.87, ion: 'Ag⁺', en: 'Silver', ar: 'الفضة', metal: ['#FFFFFF', '#B9BECC'], sol: null },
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
        left: 'Zn', right: 'Cu', c0L: 1, c0R: 1, speed: 3600,
        particles: true, graphs: true, closed: false, flat: false,
        cL: 1, cR: 1, mL: MASS0, mR: MASS0, t: 0, q: 0,
        hist: { e: [], cL: [], cR: [] }, clock: 0, guess: null,
    };
    let electrons = [];
    let bridge = [];
    let ionDots = { L: [], R: [] };
    let events = [];

    // ---------------- Electrochemistry ----------------
    const gcd = (a, b) => (b ? gcd(b, a % b) : a);
    function roles() {
        const L = METALS[st.left], Rm = METALS[st.right];
        let anode;
        if (L.E !== Rm.E) anode = L.E < Rm.E ? 'L' : 'R';
        else anode = st.cL <= st.cR ? 'L' : 'R';          // concentration cell: dilute side is the anode
        const cath = anode === 'L' ? 'R' : 'L';
        const a = anode === 'L' ? L : Rm;
        const c = cath === 'L' ? L : Rm;
        const n = (a.z * c.z) / gcd(a.z, c.z);
        return { anode, cath, a, c, n };
    }
    const conc = (side) => (side === 'L' ? st.cL : st.cR);
    function e0() { const r = roles(); return r.c.E - r.a.E; }
    function emf() {
        const r = roles();
        const Q = Math.pow(conc(r.anode), r.n / r.a.z) / Math.pow(Math.max(conc(r.cath), 1e-9), r.n / r.c.z);
        return Math.max(0, e0() - (0.0592 / r.n) * Math.log10(Q));
    }
    const current = () => (st.closed && !st.flat ? emf() / (R_LOAD + R_INT) : 0);

    function run(dtSim) {
        const r = roles();
        const I = current();
        if (I <= 0) return;
        const dq = I * dtSim;
        const molA = dq / (r.a.z * F);       // anode metal oxidised
        const molC = dq / (r.c.z * F);       // cathode ions reduced
        const set = (side, dc, dm) => {
            if (side === 'L') { st.cL += dc; st.mL += dm; } else { st.cR += dc; st.mR += dm; }
        };
        set(r.anode, molA / VOL, -molA * r.a.M);
        set(r.cath, -molC / VOL, molC * r.c.M);
        st.q += dq;
        st.t += dtSim;
        // The cell is flat when the cathode ions or the anode metal run out, or E reaches zero.
        if (conc(r.cath) < 1e-4 || (r.anode === 'L' ? st.mL : st.mR) < 0.02 || emf() < 0.002) {
            st.flat = true;
            st.closed = false;
            setStartLabel();
        }
    }

    // ---------------- Controls ----------------
    function setStartLabel() {
        startBtn.innerHTML = st.closed
            ? '<i class="fa-solid fa-toggle-off"></i> Open the Switch'
            : '<i class="fa-solid fa-toggle-on"></i> Close the Switch';
    }
    function reset() {
        st.cL = st.c0L; st.cR = st.c0R; st.mL = MASS0; st.mR = MASS0;
        st.t = 0; st.q = 0; st.closed = false; st.flat = false;
        st.hist = { e: [], cL: [], cR: [] };
        electrons = []; events = [];
        initBridge();
        setStartLabel();
        refresh();
    }
    $('leftMetal').addEventListener('change', (e) => { st.left = e.target.value; st.guess = null; showGuess(); reset(); });
    $('rightMetal').addEventListener('change', (e) => { st.right = e.target.value; st.guess = null; showGuess(); reset(); });
    $('leftConc').addEventListener('input', (e) => { st.c0L = parseFloat(e.target.value); $('leftConcDisplay').textContent = `${st.c0L.toFixed(2)} M`; reset(); });
    $('rightConc').addEventListener('input', (e) => { st.c0R = parseFloat(e.target.value); $('rightConcDisplay').textContent = `${st.c0R.toFixed(2)} M`; reset(); });
    $('speed').addEventListener('change', (e) => { st.speed = parseFloat(e.target.value); });
    $('showParticles').addEventListener('change', (e) => { st.particles = e.target.checked; });
    $('showGraphs').addEventListener('change', (e) => {
        st.graphs = e.target.checked;
        $('telemetryStrip').classList.toggle('is-hidden', !st.graphs);
        drawGraphs();
    });
    startBtn.addEventListener('click', () => {
        if (st.flat) reset();
        if (st.left === st.right && st.cL === st.cR) { st.closed = false; refresh(); return; }
        st.closed = !st.closed;
        setStartLabel();
        refresh();
    });
    $('resetBtn').addEventListener('click', reset);

    // ---------------- E°cell prediction ----------------
    function check() {
        const v = parseFloat($('guessInput').value);
        if (!Number.isFinite(v)) st.guess = { key: 'empty' };
        else {
            const err = Math.abs(v - e0());
            st.guess = { key: err <= 0.011 ? 'good' : Math.abs(v + e0()) <= 0.011 ? 'sign' : 'bad' };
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
        let t;
        if (!g) t = tr('Use the E° values in the lists: E°cell = E°cathode − E°anode.', 'استخدم قيم E° في القوائم: E°cell = E°cathode − E°anode.');
        else if (g.key === 'empty') t = tr('Type your answer in volts.', 'اكتب إجابتك بالفولت.');
        else if (g.key === 'good') { el.classList.add('is-good'); t = tr(`Correct! E°cell = ${e0().toFixed(2)} V.`, `إجابة صحيحة! E°cell = ${e0().toFixed(2)} V.`); }
        else if (g.key === 'sign') { el.classList.add('is-close'); t = tr('Right size, wrong sign. A working cell always has a positive E°cell: which metal is the anode?', 'المقدار صحيح والإشارة خاطئة. للخلية العاملة E°cell موجبة دائمًا: أي الفلزين هو المصعد؟'); }
        else { el.classList.add('is-bad'); t = tr('Not quite. The anode is the metal with the more negative E°. Do not multiply E° by the number of electrons.', 'ليست صحيحة. المصعد هو الفلز ذو E° الأكثر سالبية، ولا تضرب E° في عدد الإلكترونات.'); }
        el.textContent = t;
    }

    // ---------------- Readouts ----------------
    function setText(id, text) {
        const el = $(id);
        if (el.dataset.en !== text) { el.dataset.en = text; el.textContent = text; }
    }
    function fmtTime(s) {
        const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
        return h ? `${h} h ${m} min` : `${m} min`;
    }
    const sideName = (side) => (side === 'L' ? st.left : st.right);
    function stage() {
        if (st.flat) return 'The cell is flat';
        if (st.left === st.right && st.cL === st.cR) return 'Same metal, same concentration: no voltage';
        return st.closed ? 'Running: electrons flow from anode to cathode' : 'Switch open';
    }
    function refresh() {
        const r = roles();
        const E = emf();
        setText('e0Stat', `${e0().toFixed(2)} V`);
        setText('eStat', `${E.toFixed(3)} V`);
        setText('anodeStat', `${sideName(r.anode)} (${r.anode === 'L' ? 'left' : 'right'})`);
        setText('cathodeStat', `${sideName(r.cath)} (${r.cath === 'L' ? 'left' : 'right'})`);
        setText('nStat', String(r.n));
        setText('iStat', `${(current() * 1000).toFixed(1)} mA`);
        setText('timeStat', fmtTime(st.t));
        setText('qStat', `${st.q.toFixed(0)} C`);
        const dmA = (r.anode === 'L' ? st.mL : st.mR) - MASS0;
        const dmC = (r.cath === 'L' ? st.mL : st.mR) - MASS0;
        setText('dmAStat', `${dmA <= 0 ? '−' : '+'}${Math.abs(dmA).toFixed(3)} g`);
        setText('dmCStat', `${dmC >= 0 ? '+' : '−'}${Math.abs(dmC).toFixed(3)} g`);
        setText('stageStat', stage());
        drawGraphs();
    }

    // ---------------- Drawing ----------------
    const W = 790, H = 520;
    const BEAKER = { L: { x: 70, w: 230 }, R: { x: 490, w: 230 } };
    const B_TOP = 230, B_BOT = 440, SOL_TOP = 270;
    const EL_TOP = 120, EL_BOT = 410;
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
    // Electrode centre x: each electrode sits on the outer side, the salt bridge on the inner side.
    const elX = (side) => BEAKER[side].x + BEAKER[side].w / 2 + (side === 'L' ? -50 : 50);
    const elWidth = (side) => 14 + 10 * Math.sqrt(Math.max(0, side === 'L' ? st.mL : st.mR) / MASS0);

    function initBridge() {
        bridge = [];
        for (let i = 0; i < 14; i++) bridge.push({ t: Math.random(), pos: i % 2 === 0 });
        ionDots = { L: [], R: [] };
    }
    // Salt bridge path (left leg → over the top → right leg)
    const bridgePath = [[BEAKER.L.x + 175, 360], [BEAKER.L.x + 175, 190], [BEAKER.R.x + 55, 190], [BEAKER.R.x + 55, 360]];
    function along(path, t) {
        const segs = [];
        let total = 0;
        for (let i = 1; i < path.length; i++) { const d = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); segs.push(d); total += d; }
        let d = Math.max(0, Math.min(1, t)) * total;
        for (let i = 0; i < segs.length; i++) {
            if (d <= segs[i] || i === segs.length - 1) { const k = segs[i] ? d / segs[i] : 0; return [path[i][0] + (path[i + 1][0] - path[i][0]) * k, path[i][1] + (path[i + 1][1] - path[i][1]) * k]; }
            d -= segs[i];
        }
        return path[path.length - 1];
    }
    const wirePath = () => {
        const r = roles();
        const a = [elX(r.anode), EL_TOP], c = [elX(r.cath), EL_TOP];
        return [a, [a[0], 60], [c[0], 60], c];
    };

    function drawBeaker(side) {
        const b = BEAKER[side];
        const m = METALS[sideName(side)];
        const cc = conc(side);
        // Solution
        const col = m.sol;
        const a = col ? Math.min(0.75, 0.12 + 0.4 * cc) : 0.12;
        ctx.fillStyle = col ? `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${a})` : 'rgba(200, 210, 240, 0.12)';
        ctx.fillRect(b.x + 2, SOL_TOP, b.w - 4, B_BOT - SOL_TOP - 2);
        // Glass
        ctx.strokeStyle = 'rgba(220, 226, 255, 0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(b.x, B_TOP); ctx.lineTo(b.x, B_BOT - 10);
        ctx.quadraticCurveTo(b.x, B_BOT, b.x + 10, B_BOT);
        ctx.lineTo(b.x + b.w - 10, B_BOT);
        ctx.quadraticCurveTo(b.x + b.w, B_BOT, b.x + b.w, B_BOT - 10);
        ctx.lineTo(b.x + b.w, B_TOP);
        ctx.stroke();
        text(`${m.ion}  ${cc.toFixed(2)} M`, b.x + b.w - 10, B_BOT - 12, { align: 'right', font: '600 11px "Geist Mono", monospace', color: '#FFFFFF' });
        // Ions in solution
        if (st.particles) {
            const n = Math.min(26, Math.round(cc * 13));
            const arr = ionDots[side];
            const x0 = side === 'L' ? b.x + 90 : b.x + 20;
            while (arr.length < n) arr.push({ x: x0 + Math.random() * (b.w - 110), y: SOL_TOP + 14 + Math.random() * (B_BOT - SOL_TOP - 40), p: Math.random() * 6 });
            while (arr.length > n) arr.pop();
            arr.forEach((d) => {
                const x = d.x + Math.sin(st.anim * 1.3 + d.p) * 3;
                const y = d.y + Math.cos(st.anim * 1.1 + d.p) * 3;
                ctx.fillStyle = col ? `rgb(${col[0]}, ${col[1]}, ${col[2]})` : '#C7CDFF';
                ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
                text('+', x + 5, y - 3, { font: '700 8px Inter', color: '#FFFFFF' });
            });
        }
        // Electrode (width shows its mass)
        const w = elWidth(side);
        const g = ctx.createLinearGradient(elX(side) - w / 2, 0, elX(side) + w / 2, 0);
        g.addColorStop(0, m.metal[0]);
        g.addColorStop(1, m.metal[1]);
        ctx.fillStyle = g;
        ctx.fillRect(elX(side) - w / 2, EL_TOP, w, EL_BOT - EL_TOP);
        text(sideName(side), elX(side), EL_TOP - 8, { align: 'center', font: '700 13px Inter', color: '#FFFFFF' });
    }

    function drawCircuit() {
        const r = roles();
        // Wire
        ctx.strokeStyle = 'rgba(199, 205, 255, 0.75)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        wirePath().forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
        // Voltmeter, connected in parallel by two leads (it shows the EMF)
        const vx = 395, vy = 24;
        ctx.strokeStyle = 'rgba(199, 205, 255, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(vx - 50, vy + 18); ctx.lineTo(vx - 50, 60); ctx.moveTo(vx + 50, vy + 18); ctx.lineTo(vx + 50, 60); ctx.stroke();
        ctx.fillStyle = '#20275E';
        roundRect(vx - 56, vy - 22, 112, 42, 10);
        ctx.fill();
        ctx.strokeStyle = 'rgba(199, 205, 255, 0.6)';
        ctx.lineWidth = 1;
        ctx.stroke();
        text(`${emf().toFixed(3)} V`, vx, vy + 5, { align: 'center', font: '700 17px "Geist Mono", monospace', color: '#8CE99A' });
        // Switch and bulb on the right-hand wire
        const sx = 230;
        const I = current();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        if (st.closed) { ctx.moveTo(sx - 18, 60); ctx.lineTo(sx + 18, 60); }
        else { ctx.moveTo(sx - 18, 60); ctx.lineTo(sx + 12, 42); }
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        [sx - 18, sx + 18].forEach((x) => { ctx.beginPath(); ctx.arc(x, 60, 3, 0, Math.PI * 2); ctx.fill(); });
        text(st.closed ? tr('switch closed', 'المفتاح مغلق') : tr('switch open', 'المفتاح مفتوح'), sx, 84, { align: 'center', font: '500 9.5px Inter', color: 'rgba(220, 226, 255, 0.6)' });
        const bx = 505, by = 60;
        const glow = Math.min(1, I / 0.1);
        if (glow > 0.02) {
            const gg = ctx.createRadialGradient(bx, by, 2, bx, by, 34);
            gg.addColorStop(0, `rgba(255, 236, 150, ${0.85 * glow})`);
            gg.addColorStop(1, 'rgba(255, 200, 80, 0)');
            ctx.fillStyle = gg;
            ctx.beginPath(); ctx.arc(bx, by, 34, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = `rgba(255, 240, 190, ${0.15 + 0.85 * glow})`;
        ctx.strokeStyle = 'rgba(220, 226, 255, 0.6)';
        ctx.beginPath(); ctx.arc(bx, by, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // Electrons in the wire
        if (st.particles && I > 0) {
            electrons.forEach((e) => {
                const [x, y] = along(wirePath(), e.t);
                ctx.fillStyle = '#6CB4FF';
                ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
                text('e⁻', x + 5, y - 4, { font: '600 8px Inter', color: '#9BD3FF' });
            });
        }
        // Salt bridge
        ctx.strokeStyle = 'rgba(230, 233, 245, 0.28)';
        ctx.lineWidth = 22;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        bridgePath.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
        ctx.lineJoin = 'miter';
        text(tr('salt bridge (KNO₃)', 'القنطرة الملحية (KNO₃)'), 395, 182, { align: 'center', font: '600 10px Inter', color: 'rgba(220, 226, 255, 0.75)' });
        if (st.particles) {
            bridge.forEach((b) => {
                const [x, y] = along(bridgePath, b.t);
                ctx.fillStyle = b.pos ? '#FF8A8A' : '#8CE99A';
                ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
            });
            text('K⁺', 470, 206, { font: '600 9px Inter', color: '#FF8A8A' });
            text('NO₃⁻', 300, 206, { font: '600 9px Inter', color: '#8CE99A' });
        }
        // Ions leaving the anode / plating on the cathode
        events.forEach((ev) => {
            const a = Math.max(0, 1 - ev.t);
            ctx.fillStyle = ev.kind === 'out' ? `rgba(255, 212, 59, ${a})` : `rgba(140, 233, 154, ${a})`;
            const x = ev.kind === 'out' ? ev.x + ev.t * 30 : ev.x + (1 - ev.t) * 30;
            ctx.beginPath(); ctx.arc(x, ev.y, 4, 0, Math.PI * 2); ctx.fill();
        });
    }

    function drawLabels() {
        const r = roles();
        const half = (side) => {
            const m = METALS[sideName(side)];
            const sym = sideName(side);
            const e = m.z === 1 ? 'e⁻' : `${m.z}e⁻`;
            return side === r.anode
                ? { title: tr('ANODE (−)  oxidation', 'المصعد (−)  أكسدة'), eq: `${sym} → ${m.ion} + ${e}`, col: '#FFB86B' }
                : { title: tr('CATHODE (+)  reduction', 'المهبط (+)  اختزال'), eq: `${m.ion} + ${e} → ${sym}`, col: '#8CE99A' };
        };
        ['L', 'R'].forEach((side) => {
            const h = half(side);
            const x = BEAKER[side].x + BEAKER[side].w / 2;
            text(h.title, x, 466, { align: 'center', font: '700 11px Inter', color: h.col });
            text(h.eq, x, 484, { align: 'center', font: '600 12px "Geist Mono", monospace', color: '#FFFFFF' });
        });
        text(`E°cell = ${r.c.E.toFixed(2)} − (${r.a.E.toFixed(2)}) = ${e0().toFixed(2)} V`, 395, 508, { align: 'center', font: '600 12px "Geist Mono", monospace', color: '#8E9BFF' });
        // Electron direction arrow
        if (current() > 0) {
            const y = 100;
            const left = r.anode === 'L';
            const x1 = left ? 300 : 490, x2 = left ? 490 : 300;
            ctx.strokeStyle = '#6CB4FF';
            ctx.fillStyle = '#6CB4FF';
            ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
            const d = Math.sign(x2 - x1);
            ctx.beginPath(); ctx.moveTo(x2 + d * 6, y); ctx.lineTo(x2 - d * 4, y - 5); ctx.lineTo(x2 - d * 4, y + 5); ctx.closePath(); ctx.fill();
            text(tr('electron flow', 'سريان الإلكترونات'), (x1 + x2) / 2, y - 6, { align: 'center', font: '600 9.5px Inter', color: '#9BD3FF' });
        }
        if (st.flat) text(tr('The cell is flat.', 'نفدت طاقة الخلية.'), 395, 152, { align: 'center', font: '700 13px Inter', color: '#FFB3B3' });
    }

    function draw() {
        const w = canvas.width / dpr, h = canvas.height / dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#0B1038';
        ctx.fillRect(0, 0, w, h);
        ctx.save();
        ctx.translate(offX, offY);
        ctx.scale(fit, fit);
        drawBeaker('L');
        drawBeaker('R');
        drawCircuit();
        drawLabels();
        ctx.restore();
    }

    // ---------------- Graphs ----------------
    function palette(el) {
        const dark = document.documentElement.getAttribute('data-mode') === 'dark' || !(el && el.closest('.on-light'));
        return {
            axis: dark ? 'rgba(163, 169, 214, 0.45)' : 'rgba(84, 90, 140, 0.35)',
            grid: dark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(34, 40, 110, 0.07)',
            text: dark ? '#A3A9D6' : '#6B7099',
            e: dark ? '#8CE99A' : '#2F9E44',
            a: dark ? '#FFB86B' : '#E8590C',
            c: dark ? '#8E9BFF' : '#3B4CF0',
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
    function chart(el, series, yMax, unit, fmt) {
        const { g, w, h } = prepare(el);
        if (w < 40 || h < 40) return;
        const c = palette(el);
        const box = { x: 40, y: 10, w: w - 50, h: h - 34 };
        g.font = '10px Inter, sans-serif';
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        [0, yMax / 2, yMax].forEach((t) => {
            const y = Math.round(box.y + box.h - (t / yMax) * box.h) + 0.5;
            g.strokeStyle = t === 0 ? c.axis : c.grid;
            g.beginPath(); g.moveTo(box.x, y); g.lineTo(box.x + box.w, y); g.stroke();
            g.fillStyle = c.text;
            g.fillText(fmt(t), box.x - 4, y);
        });
        g.textBaseline = 'alphabetic';
        g.fillText(`t → (${fmtTime(st.t)})`, box.x + box.w, box.y + box.h + 16);
        g.textAlign = 'left';
        g.fillText(unit, box.x + 4, box.y + 8);
        series.forEach(([arr, key]) => {
            if (arr.length < 2) return;
            g.strokeStyle = c[key];
            g.lineWidth = 2;
            g.beginPath();
            arr.forEach((v, i) => {
                const x = box.x + (i / Math.max(arr.length - 1, 1)) * box.w;
                const y = box.y + box.h - (Math.min(v, yMax) / yMax) * box.h;
                if (i) g.lineTo(x, y); else g.moveTo(x, y);
            });
            g.stroke();
        });
        let lx = box.x + 40;
        g.font = '600 10px Inter, sans-serif';
        series.forEach(([, key, label]) => {
            if (!label) return;
            g.fillStyle = c[key];
            g.fillRect(lx, box.y + 3, 10, 3);
            g.fillText(label, lx + 13, box.y + 8);
            lx += g.measureText(label).width + 30;
        });
    }
    function drawGraphs() {
        if (!st.graphs) return;
        const r = roles();
        const yV = Math.max(0.5, Math.ceil(e0() * 1.2 * 10) / 10);
        chart($('voltGraph'), [[st.hist.e, 'e']], yV, 'E (V)', (t) => t.toFixed(2));
        const yC = Math.max(0.5, Math.ceil(Math.max(st.c0L, st.c0R, ...st.hist.cL, ...st.hist.cR) * 1.15 * 10) / 10);
        const labA = `${METALS[sideName(r.anode)].ion} (${tr('anode', 'المصعد')})`;
        const labC = `${METALS[sideName(r.cath)].ion} (${tr('cathode', 'المهبط')})`;
        chart($('concGraph'), [[r.anode === 'L' ? st.hist.cL : st.hist.cR, 'a', labA], [r.cath === 'L' ? st.hist.cL : st.hist.cR, 'c', labC]], yC, 'M', (t) => t.toFixed(2));
    }

    // ---------------- Main loop ----------------
    let last = 0, tick = 0, spawnE = 0, spawnEv = 0;
    st.anim = 0;
    function frame(now) {
        const dt = last ? Math.min((now - last) / 1000, 0.1) : 0.016;
        last = now;
        st.anim += dt;
        if (st.closed && !st.flat) {
            // Integrate the chemistry in small pieces of simulated time
            const sim = dt * st.speed;
            const pieces = Math.max(1, Math.ceil(sim / 30));
            for (let i = 0; i < pieces && !st.flat; i++) run(sim / pieces);
            st.clock += dt;
            if (st.clock >= 0.2) {
                st.clock = 0;
                st.hist.e.push(emf()); st.hist.cL.push(st.cL); st.hist.cR.push(st.cR);
                if (st.hist.e.length > 600) {
                    // Keep the whole run on the graph: halve the resolution
                    ['e', 'cL', 'cR'].forEach((k) => { st.hist[k] = st.hist[k].filter((_, i) => i % 2 === 0); });
                }
            }
        }
        // Electrons and salt-bridge ions move at a speed set by the current
        const I = current();
        const flow = Math.min(1, I / 0.1);
        if (I > 0) {
            spawnE += dt * (4 + 10 * flow);
            while (spawnE >= 1) { spawnE -= 1; electrons.push({ t: 0 }); }
            spawnEv += dt * (2 + 4 * flow);
            while (spawnEv >= 1) {
                spawnEv -= 1;
                const r = roles();
                events.push({ kind: 'out', x: elX(r.anode) + 8, y: SOL_TOP + 20 + Math.random() * 120, t: 0 });
                events.push({ kind: 'in', x: elX(r.cath) + 8, y: SOL_TOP + 20 + Math.random() * 120, t: 0 });
            }
        }
        electrons.forEach((e) => { e.t += dt * (0.15 + 0.35 * flow); });
        electrons = electrons.filter((e) => e.t < 1);
        events.forEach((e) => { e.t += dt; });
        events = events.filter((e) => e.t < 1);
        if (I > 0) {
            // Anions (NO₃⁻) drift towards the anode, cations (K⁺) towards the cathode.
            const towardsRight = roles().cath === 'R';
            bridge.forEach((b) => {
                const dir = (b.pos ? 1 : -1) * (towardsRight ? 1 : -1);
                b.t += dir * dt * 0.06 * (0.5 + flow);
                if (b.t > 1) b.t -= 1;
                if (b.t < 0) b.t += 1;
            });
        }
        tick += dt;
        if (tick > 0.15) { tick = 0; refresh(); }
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
