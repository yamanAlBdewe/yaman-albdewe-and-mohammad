/* =========================================================
   VX Simulator — Electromagnetic induction (Faraday and Lenz)
   The bar magnet is a magnetic dipole m on the axis of the coil. The flux
   of a dipole through a coaxial loop of radius R at axial distance z is
       Φ = μ₀ m R² / (2 (R² + z²)^(3/2))
   The coil is modelled as 40 loops spread along its length, each standing
   for N/40 turns. EMF: ε = −d(NΦ)/dt = −(d(NΦ)/dx) · v, current I = ε / R.
   ========================================================= */
(function () {
    const MU0 = 4 * Math.PI * 1e-7;
    const R_COIL = 0.03;          // m
    const L_COIL = 0.10;          // m
    const LOOPS = 40;
    const RESIST = 5;             // Ω, coil + galvanometer
    const X_RANGE = 0.17;         // m, how far the magnet can go either side
    const AMP = 0.15;             // m, automatic motion amplitude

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
        motion: 'drag',
        speed: 1,
        N: 200,
        m: 2,
        dir: 1,                   // +1: north pole points right (+x)
        x: -0.14,                 // magnet centre, m (coil centre at 0)
        v: 0,
        running: false,
        phase: -Math.PI / 2,
        field: true,
        arrows: true,
        graphs: true,
        fluxHist: [],
        emfHist: [],
        clock: 0,
    };

    // ---------------- Physics ----------------
    function flux(xm) {
        let sum = 0;
        for (let i = 0; i < LOOPS; i++) {
            const z = -L_COIL / 2 + (L_COIL * (i + 0.5)) / LOOPS - xm;
            sum += (MU0 * st.m * R_COIL * R_COIL) / (2 * Math.pow(R_COIL * R_COIL + z * z, 1.5));
        }
        return st.dir * (st.N / LOOPS) * sum;            // NΦ, Wb
    }
    const dFluxDx = (xm) => (flux(xm + 1e-4) - flux(xm - 1e-4)) / 2e-4;
    const emf = () => -dFluxDx(st.x) * st.v;            // V

    // ---------------- Controls ----------------
    function clearHistory() { st.fluxHist = []; st.emfHist = []; }
    function bind(id, key, fmt) {
        $(id).addEventListener('input', (e) => {
            st[key] = parseFloat(e.target.value);
            $(id + 'Display').textContent = fmt(st[key]);
            refresh();
        });
    }
    bind('speed', 'speed', (v) => `${v.toFixed(1)} ×`);
    bind('turns', 'N', (v) => `${v} turns`);
    bind('strength', 'm', (v) => `${v.toFixed(1)} A·m²`);
    $('motion').addEventListener('change', (e) => {
        st.motion = e.target.value;
        $('speedGroup').hidden = st.motion !== 'auto';
        st.running = st.motion === 'auto';
        if (st.running) st.phase = Math.asin(Math.max(-1, Math.min(1, st.x / AMP)));
        st.v = 0;
        setStartLabel();
        refresh();
    });
    $('showField').addEventListener('change', (e) => { st.field = e.target.checked; });
    $('showCurrent').addEventListener('change', (e) => { st.arrows = e.target.checked; });
    $('showGraphs').addEventListener('change', (e) => {
        st.graphs = e.target.checked;
        $('telemetryStrip').classList.toggle('is-hidden', !st.graphs);
        drawGraphs();
    });
    $('flipBtn').addEventListener('click', () => { st.dir = -st.dir; clearHistory(); refresh(); });
    startBtn.addEventListener('click', () => {
        if (st.motion !== 'auto') {
            st.motion = 'auto';
            $('motion').value = 'auto';
            $('speedGroup').hidden = false;
            st.phase = Math.asin(Math.max(-1, Math.min(1, st.x / AMP)));
        }
        st.running = !st.running;
        if (!st.running) st.v = 0;
        setStartLabel();
        refresh();
    });
    $('resetBtn').addEventListener('click', () => {
        st.running = false;
        st.x = -0.14;
        st.v = 0;
        st.phase = -Math.PI / 2;
        clearHistory();
        setStartLabel();
        refresh();
    });
    function setStartLabel() {
        startBtn.innerHTML = st.running ? '<i class="fa-solid fa-pause"></i> Pause' : '<i class="fa-solid fa-play"></i> Start';
    }

    // ---------------- Readouts ----------------
    function setText(id, text) {
        const el = $(id);
        if (el.dataset.en !== text) { el.dataset.en = text; el.textContent = text; }
    }
    const signed = (x, d) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(d)}`;
    // The induced field opposes the change: rising flux (+x) makes the coil's left end a north pole.
    function leftPole() {
        const rate = dFluxDx(st.x) * st.v;
        if (Math.abs(emf()) < 1e-4) return 0;
        return rate > 0 ? 1 : -1;            // +1 north, −1 south
    }
    function stage() {
        if (Math.abs(st.v) < 1e-3) return 'Magnet at rest: no change in flux, no current';
        if (Math.abs(emf()) < 1e-4) return 'Flux not changing here: no current';
        return dFluxDx(st.x) * st.v > 0 ? 'Flux increasing: the coil pushes back' : 'Flux decreasing: the coil pulls back';
    }
    function refresh() {
        const e = emf();
        setText('fluxStat', `${signed(flux(st.x) * 1000, 2)} mWb`);
        setText('rateStat', `${signed(dFluxDx(st.x) * st.v, 3)} Wb/s`);
        setText('emfStat', `${signed(e * 1000, 1)} mV`);
        setText('currentStat', `${signed((e / RESIST) * 1000, 1)} mA`);
        setText('speedStat', `${Math.abs(st.v).toFixed(2)} m/s`);
        const p = leftPole();
        setText('poleStat', p > 0 ? 'North pole' : p < 0 ? 'South pole' : 'No pole');
        setText('stageStat', stage());
        drawGraphs();
    }

    // ---------------- Drawing ----------------
    const W = 790;
    const H = 520;
    const SC = 2000;              // px per metre
    const CX = 430;
    const CY = 200;
    let fit = 1, offX = 0, offY = 0, dpr = 1;
    const sx = (x) => CX + x * SC;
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

    const MAG_LEN = 140;
    const MAG_H = 40;
    const coilR = R_COIL * SC;
    const coilX0 = sx(-L_COIL / 2);
    const coilX1 = sx(L_COIL / 2);
    const nDraw = 14;

    function drawField() {
        // Dipole field lines r = k sin²θ around the magnet, drawn faintly.
        const mx = sx(st.x);
        ctx.strokeStyle = 'rgba(142, 155, 255, 0.22)';
        ctx.lineWidth = 1;
        [70, 110, 170, 260].forEach((k) => {
            [1, -1].forEach((side) => {
                ctx.beginPath();
                let first = true;
                for (let i = 6; i <= 174; i += 3) {
                    const th = (i * Math.PI) / 180;
                    const r = k * Math.sin(th) * Math.sin(th);
                    const x = mx + r * Math.cos(th);
                    const y = CY + side * r * Math.sin(th);
                    if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
                }
                ctx.stroke();
            });
        });
    }

    function drawCoil(half) {
        // half = 'back' or 'front'
        const I = emf() / RESIST;
        for (let i = 0; i < nDraw; i++) {
            const x = coilX0 + ((coilX1 - coilX0) * (i + 0.5)) / nDraw;
            ctx.strokeStyle = half === 'back' ? 'rgba(201, 142, 85, 0.35)' : '#D9955A';
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            if (half === 'back') ctx.ellipse(x, CY, 11, coilR, 0, Math.PI / 2, (3 * Math.PI) / 2, false);
            else ctx.ellipse(x, CY, 11, coilR, 0, -Math.PI / 2, Math.PI / 2, false);
            ctx.stroke();
        }
        if (half === 'front' && st.arrows && Math.abs(I) > 2e-4) {
            // Near-side current: up when the induced field points −x inside the coil
            const up = leftPole() > 0;
            const a = Math.min(1, 0.35 + Math.abs(I) * 20);
            for (let i = 1; i < nDraw; i += 3) {
                const x = coilX0 + ((coilX1 - coilX0) * (i + 0.5)) / nDraw + 11;
                const y = CY + (up ? 8 : -8);
                ctx.fillStyle = `rgba(255, 212, 59, ${a})`;
                ctx.beginPath();
                ctx.moveTo(x, y + (up ? -12 : 12));
                ctx.lineTo(x - 5, y);
                ctx.lineTo(x + 5, y);
                ctx.closePath();
                ctx.fill();
            }
        }
    }

    function drawMagnet() {
        const mx = sx(st.x);
        const x0 = mx - MAG_LEN / 2;
        const y0 = CY - MAG_H / 2;
        const rightIsN = st.dir > 0;
        ctx.fillStyle = rightIsN ? '#1C64D8' : '#E03131';
        ctx.fillRect(x0, y0, MAG_LEN / 2, MAG_H);
        ctx.fillStyle = rightIsN ? '#E03131' : '#1C64D8';
        ctx.fillRect(mx, y0, MAG_LEN / 2, MAG_H);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x0, y0, MAG_LEN, MAG_H);
        text(rightIsN ? 'S' : 'N', x0 + MAG_LEN / 4, CY + 6, { align: 'center', font: '800 17px Inter', color: '#FFFFFF' });
        text(rightIsN ? 'N' : 'S', mx + MAG_LEN / 4, CY + 6, { align: 'center', font: '800 17px Inter', color: '#FFFFFF' });
        // Motion arrow
        if (Math.abs(st.v) > 0.01) {
            const len = Math.max(-80, Math.min(80, st.v * 90));
            const ay = y0 - 16;
            ctx.strokeStyle = '#FFFFFF';
            ctx.fillStyle = '#FFFFFF';
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(mx, ay); ctx.lineTo(mx + len, ay); ctx.stroke();
            const d = Math.sign(len);
            ctx.beginPath(); ctx.moveTo(mx + len + d * 6, ay); ctx.lineTo(mx + len - d * 4, ay - 5); ctx.lineTo(mx + len - d * 4, ay + 5); ctx.closePath(); ctx.fill();
            text('v', mx + len + d * 14, ay + 4, { align: 'center', font: '600 11px "Geist Mono", monospace', color: '#FFFFFF' });
        }
    }

    function drawInducedPoles() {
        const p = leftPole();
        if (!p) return;
        const left = p > 0 ? 'N' : 'S';
        const right = p > 0 ? 'S' : 'N';
        const col = (c) => (c === 'N' ? '#FF6B6B' : '#6CB4FF');
        text(left, coilX0 - 18, CY - coilR - 10, { align: 'center', font: '800 16px Inter', color: col(left) });
        text(right, coilX1 + 18, CY - coilR - 10, { align: 'center', font: '800 16px Inter', color: col(right) });
        text(tr('induced poles', 'أقطاب مستحثة'), (coilX0 + coilX1) / 2, CY - coilR - 14, { align: 'center', font: '500 9.5px "Geist Mono", monospace', color: 'rgba(255, 212, 59, 0.85)' });
    }

    function drawCircuit() {
        const I = emf() / RESIST;
        // Wires from both ends of the coil down to the meter
        ctx.strokeStyle = 'rgba(217, 149, 90, 0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(coilX0 + 4, CY + coilR); ctx.lineTo(coilX0 + 4, 380); ctx.lineTo(CX - 52, 380);
        ctx.moveTo(coilX1 - 4, CY + coilR); ctx.lineTo(coilX1 - 4, 380); ctx.lineTo(CX + 52, 380);
        ctx.stroke();
        // Galvanometer (centre zero)
        const gx = CX, gy = 392;
        ctx.fillStyle = '#20275E';
        roundRect(gx - 52, gy - 52, 104, 74, 12);
        ctx.fill();
        ctx.strokeStyle = 'rgba(199, 205, 255, 0.5)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.beginPath(); ctx.arc(gx, gy + 6, 40, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
        for (let k = -4; k <= 4; k++) {
            const a = -Math.PI / 2 + (k / 4) * 0.3 * Math.PI;
            ctx.beginPath();
            ctx.moveTo(gx + Math.cos(a) * 36, gy + 6 + Math.sin(a) * 36);
            ctx.lineTo(gx + Math.cos(a) * (k === 0 ? 30 : 33), gy + 6 + Math.sin(a) * (k === 0 ? 30 : 33));
            ctx.stroke();
        }
        const FULL = 0.025;          // 25 mA full scale (a sensitive galvanometer)
        const frac = Math.max(-1, Math.min(1, I / FULL));
        const na = -Math.PI / 2 + frac * 0.3 * Math.PI;
        ctx.strokeStyle = '#FFB86B';
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(gx, gy + 6); ctx.lineTo(gx + Math.cos(na) * 40, gy + 6 + Math.sin(na) * 40); ctx.stroke();
        text('G', gx, gy + 18, { align: 'center', font: '700 10px Inter', color: 'rgba(220, 226, 255, 0.7)' });
        text(`I = ${signed(I * 1000, 1)} mA`, gx, gy + 40, { align: 'center', font: '700 12px "Geist Mono", monospace', color: '#FFB86B' });
        text('−', gx - 44, gy - 34, { align: 'center', font: '700 12px Inter' });
        text('+', gx + 44, gy - 34, { align: 'center', font: '700 12px Inter' });
        // Bulb
        const bx = 640, by = 380;
        const glow = Math.min(1, Math.abs(I) / 0.02);
        if (glow > 0.02) {
            const g = ctx.createRadialGradient(bx, by - 26, 2, bx, by - 26, 46);
            g.addColorStop(0, `rgba(255, 236, 150, ${0.85 * glow})`);
            g.addColorStop(1, 'rgba(255, 200, 80, 0)');
            ctx.fillStyle = g;
            ctx.beginPath(); ctx.arc(bx, by - 26, 46, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = `rgba(255, 240, 190, ${0.15 + 0.85 * glow})`;
        ctx.strokeStyle = 'rgba(220, 226, 255, 0.6)';
        ctx.beginPath(); ctx.arc(bx, by - 26, 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#6B7186';
        ctx.fillRect(bx - 8, by - 12, 16, 12);
        ctx.strokeStyle = 'rgba(217, 149, 90, 0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(CX + 52, 380); ctx.lineTo(bx - 8, 380); ctx.stroke();
        text(tr('bulb', 'مصباح'), bx, by + 16, { align: 'center', font: '500 10px Inter' });
    }

    function drawPanel() {
        roundRect(600, 14, 172, 96, 12);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        ctx.lineWidth = 1;
        ctx.stroke();
        const row = (y, label, val, col) => {
            text(label, 614, y);
            text(val, 758, y, { align: 'right', font: '600 12px "Geist Mono", monospace', color: col || '#FFFFFF' });
        };
        row(38, 'NΦ', `${signed(flux(st.x) * 1000, 2)} mWb`, '#8E9BFF');
        row(62, 'ε', `${signed(emf() * 1000, 1)} mV`, '#FFB86B');
        row(86, 'v', `${signed(st.v, 2)} m/s`);

        let msg;
        let col = '#FFFFFF';
        const sg = stage();
        if (sg.startsWith('Magnet at rest')) msg = st.motion === 'drag'
            ? tr('Drag the magnet into the coil. No motion, no change in flux, no current.', 'اسحب المغناطيس داخل الملف. لا حركة، لا تغيّر في التدفق، لا تيار.')
            : tr('Press Start to move the magnet in and out of the coil.', 'اضغط «تشغيل» لتحريك المغناطيس داخل الملف وخارجه.');
        else if (sg.startsWith('Flux not')) msg = tr('The flux is at its maximum and not changing at this moment, so the EMF is zero.', 'التدفق في قيمته العظمى ولا يتغيّر في هذه اللحظة، لذلك تنعدم القوة الدافعة.');
        else if (sg.startsWith('Flux increasing')) { msg = tr('Flux increasing: the induced current makes a pole that repels the magnet (Lenz’s law).', 'التدفق يزداد: يولّد التيار المستحث قطبًا يتنافر مع المغناطيس (قانون لنز).'); col = '#FFD43B'; }
        else { msg = tr('Flux decreasing: the induced current makes a pole that attracts the magnet back (Lenz’s law).', 'التدفق يتناقص: يولّد التيار المستحث قطبًا يجذب المغناطيس إلى الخلف (قانون لنز).'); col = '#FFD43B'; }
        ctx.font = '600 12px Inter, sans-serif';
        ctx.fillStyle = col;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(msg, 24, 504, 742);
    }

    function draw() {
        const w = canvas.width / dpr, h = canvas.height / dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#0B1038';
        ctx.fillRect(0, 0, w, h);
        ctx.save();
        ctx.translate(offX, offY);
        ctx.scale(fit, fit);
        if (st.field) drawField();
        drawCoil('back');
        drawMagnet();
        drawCoil('front');
        drawInducedPoles();
        drawCircuit();
        drawPanel();
        ctx.restore();
    }

    // ---------------- Dragging ----------------
    let drag = null;
    function toDesign(ev) {
        const r = canvas.getBoundingClientRect();
        return { x: (ev.clientX - r.left - offX) / fit, y: (ev.clientY - r.top - offY) / fit };
    }
    const onMagnet = (p) => Math.abs(p.x - sx(st.x)) <= MAG_LEN / 2 + 6 && Math.abs(p.y - CY) <= MAG_H / 2 + 10;
    canvas.addEventListener('pointerdown', (ev) => {
        const p = toDesign(ev);
        if (!onMagnet(p)) return;
        if (st.running) { st.running = false; setStartLabel(); }
        st.motion = 'drag';
        $('motion').value = 'drag';
        $('speedGroup').hidden = true;
        drag = { dx: p.x - sx(st.x) };
        canvas.setPointerCapture(ev.pointerId);
        canvas.style.cursor = 'grabbing';
    });
    let target = null;
    canvas.addEventListener('pointermove', (ev) => {
        const p = toDesign(ev);
        if (!drag) { canvas.style.cursor = onMagnet(p) ? 'grab' : 'default'; return; }
        target = Math.max(-X_RANGE, Math.min(X_RANGE, (p.x - drag.dx - CX) / SC));
    });
    const endDrag = () => { drag = null; target = null; canvas.style.cursor = 'default'; };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    // ---------------- Graphs ----------------
    function palette(el) {
        const dark = document.documentElement.getAttribute('data-mode') === 'dark' || !(el && el.closest('.on-light'));
        return {
            axis: dark ? 'rgba(163, 169, 214, 0.45)' : 'rgba(84, 90, 140, 0.35)',
            grid: dark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(34, 40, 110, 0.07)',
            text: dark ? '#A3A9D6' : '#6B7099',
            line: dark ? '#8E9BFF' : '#3B4CF0',
            emf: dark ? '#FFB86B' : '#E8590C',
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
    const nice = (x) => {
        const e = Math.pow(10, Math.floor(Math.log10(x)));
        const m = x / e;
        return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e;
    };
    function plot(el, data, yMax, colour, unit) {
        const { g, w, h } = prepare(el);
        if (w < 40 || h < 40) return;
        const c = palette(el);
        const box = { x: 40, y: 8, w: w - 50, h: h - 30 };
        g.font = '10px Inter, sans-serif';
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        [-yMax, 0, yMax].forEach((t) => {
            const y = Math.round(box.y + box.h / 2 - (t / yMax) * (box.h / 2)) + 0.5;
            g.strokeStyle = t === 0 ? c.axis : c.grid;
            g.beginPath(); g.moveTo(box.x, y); g.lineTo(box.x + box.w, y); g.stroke();
            g.fillStyle = c.text;
            g.fillText(String(+t.toPrecision(2)), box.x - 4, y);
        });
        g.textAlign = 'right';
        g.textBaseline = 'alphabetic';
        g.fillText('t →', box.x + box.w, box.y + box.h + 18);
        g.textAlign = 'left';
        g.fillText(unit, box.x + 4, box.y + 8);
        if (data.length < 2) return;
        g.strokeStyle = colour(c);
        g.lineWidth = 1.8;
        g.beginPath();
        data.forEach((v, i) => {
            const x = box.x + (i / 299) * box.w;
            const y = box.y + box.h / 2 - (Math.max(-yMax, Math.min(yMax, v)) / yMax) * (box.h / 2);
            if (i) g.lineTo(x, y); else g.moveTo(x, y);
        });
        g.stroke();
    }
    function drawGraphs() {
        if (!st.graphs) return;
        const fMax = nice(Math.abs(flux(0)) * 1000 * 1.1);
        plot($('fluxGraph'), st.fluxHist, fMax, (c) => c.line, 'NΦ (mWb)');
        const eMax = nice(Math.max(50, ...st.emfHist.map(Math.abs)) * 1.1);
        plot($('emfGraph'), st.emfHist, eMax, (c) => c.emf, 'ε (mV)');
    }

    // ---------------- Main loop ----------------
    let last = 0;
    let tick = 0;
    function frame(now) {
        const dt = last ? Math.min((now - last) / 1000, 0.1) : 0.016;
        last = now;
        const before = st.x;
        if (st.running && st.motion === 'auto') {
            const w = 2 * Math.PI * 0.45 * st.speed;          // rad/s
            st.phase += w * dt;
            st.x = AMP * Math.sin(st.phase);
            st.v = AMP * w * Math.cos(st.phase);
        } else {
            if (target !== null) st.x = target;
            const vNow = dt > 0 ? (st.x - before) / dt : 0;
            st.v += (vNow - st.v) * Math.min(1, dt * 18);   // smoothed drag speed
            if (Math.abs(st.v) < 1e-4) st.v = 0;
        }
        st.clock += dt;
        while (st.clock >= 1 / 30) {
            st.clock -= 1 / 30;
            st.fluxHist.push(flux(st.x) * 1000);
            st.emfHist.push(emf() * 1000);
            if (st.fluxHist.length > 300) { st.fluxHist.shift(); st.emfHist.shift(); }
        }
        tick += dt;
        if (tick > 0.08) { tick = 0; refresh(); }
        draw();
        requestAnimationFrame(frame);
    }

    window.addEventListener('resize', resize);
    if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas.parentElement);
    const langBtn = $('langToggle');
    if (langBtn) langBtn.addEventListener('click', () => setTimeout(drawGraphs, 0));
    const modeBtn = $('modeToggle');
    if (modeBtn) modeBtn.addEventListener('click', () => setTimeout(drawGraphs, 0));

    resize();
    refresh();
    requestAnimationFrame(frame);
})();
