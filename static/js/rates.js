/* =========================================================
   VX Simulator — Reaction rates and collision theory
   A and B particles move in a box with speeds set by the temperature
   (2D Maxwell–Boltzmann velocities, kept at T by a gentle thermostat).
   When an A meets a B, the collision succeeds with probability equal to
   the fraction of the Maxwell–Boltzmann distribution with E ≥ Ea:
       F(x) = erfc(√x) + 2√(x/π)·e^(−x),   x = Ea / RT
   which is exactly the shaded area on the graph. Successful collisions
   make the product AB; the rest bounce off.
   ========================================================= */
(function () {
    const R = 8.314e-3;           // kJ/(mol·K)
    const CAT = 0.6;              // a catalyst lowers Ea to 60 %
    const V300 = 120;             // px/s, rms speed of A at 300 K
    const RAD = 9;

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
        T: 300, nA: 30, nB: 30, ea: 10, cat: false,
        flashes: true, graphs: true, running: false, t: 0,
        events: [],               // [time, success?] for A–B collisions
        hist: { a: [], b: [], c: [] }, clock: 0,
    };
    let parts = [];
    let sparks = [];

    // ---------------- Physics ----------------
    function erfc(x) {
        // Abramowitz & Stegun 7.1.26
        const t = 1 / (1 + 0.3275911 * x);
        const y = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
        return y * Math.exp(-x * x);
    }
    const eaUsed = () => st.ea * (st.cat ? CAT : 1);
    function fractionAbove(ea, T) {
        const x = ea / (R * T);
        return erfc(Math.sqrt(x)) + 2 * Math.sqrt(x / Math.PI) * Math.exp(-x);
    }
    const kT = () => 0.5 * V300 * V300 * (st.T / 300);     // mean kinetic energy per particle (2D)

    const BOX = { x: 20, y: 20, w: 520, h: 400 };
    function gauss() {
        let u = 0, v = 0;
        while (u === 0) u = Math.random();
        while (v === 0) v = Math.random();
        return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    }
    function makeParticle(type) {
        const m = type === 'C' ? 2 : 1;
        const s = Math.sqrt(kT() / m);
        const r = type === 'C' ? RAD + 2 : RAD;
        for (let tries = 0; tries < 50; tries++) {
            const x = BOX.x + r + Math.random() * (BOX.w - 2 * r);
            const y = BOX.y + r + Math.random() * (BOX.h - 2 * r);
            if (parts.every((p) => Math.hypot(p.x - x, p.y - y) > p.r + r + 2)) {
                return { type, m, r, x, y, vx: s * gauss(), vy: s * gauss(), ang: Math.random() * Math.PI };
            }
        }
        return { type, m, r, x: BOX.x + BOX.w / 2, y: BOX.y + BOX.h / 2, vx: s * gauss(), vy: s * gauss(), ang: 0 };
    }
    function fill() {
        parts = [];
        for (let i = 0; i < st.nA; i++) parts.push(makeParticle('A'));
        for (let i = 0; i < st.nB; i++) parts.push(makeParticle('B'));
        sparks = [];
        st.events = [];
        st.t = 0;
        st.hist = { a: [], b: [], c: [] };
        sample();
    }
    const count = (type) => parts.filter((p) => p.type === type).length;

    function physics(dt) {
        const P = fractionAbove(eaUsed(), st.T);
        parts.forEach((p) => {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.x < BOX.x + p.r) { p.x = BOX.x + p.r; p.vx = Math.abs(p.vx); }
            if (p.x > BOX.x + BOX.w - p.r) { p.x = BOX.x + BOX.w - p.r; p.vx = -Math.abs(p.vx); }
            if (p.y < BOX.y + p.r) { p.y = BOX.y + p.r; p.vy = Math.abs(p.vy); }
            if (p.y > BOX.y + BOX.h - p.r) { p.y = BOX.y + BOX.h - p.r; p.vy = -Math.abs(p.vy); }
            if (p.type === 'C') p.ang += dt * 2;
        });
        const remove = new Set();
        const add = [];
        for (let i = 0; i < parts.length; i++) {
            const a = parts[i];
            if (remove.has(a)) continue;
            for (let j = i + 1; j < parts.length; j++) {
                const b = parts[j];
                if (remove.has(b)) continue;
                const dx = b.x - a.x, dy = b.y - a.y;
                const d = Math.hypot(dx, dy);
                if (d === 0 || d >= a.r + b.r) continue;
                const nx = dx / d, ny = dy / d;
                const vrel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
                if (vrel >= 0) continue;                                   // already separating
                const isAB = (a.type === 'A' && b.type === 'B') || (a.type === 'B' && b.type === 'A');
                if (isAB) {
                    const ok = Math.random() < P;
                    st.events.push([st.t, ok]);
                    if (ok) {
                        remove.add(a); remove.add(b);
                        const c = { type: 'C', m: 2, r: RAD + 2, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, vx: (a.vx + b.vx) / 2, vy: (a.vy + b.vy) / 2, ang: Math.atan2(dy, dx) };
                        add.push(c);
                        sparks.push({ x: c.x, y: c.y, life: 1, ok: true });
                        break;
                    }
                    sparks.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, life: 0.6, ok: false });
                }
                // Elastic bounce
                const imp = (2 * vrel) / (a.m + b.m);
                a.vx += imp * b.m * nx; a.vy += imp * b.m * ny;
                b.vx -= imp * a.m * nx; b.vy -= imp * a.m * ny;
                const overlap = a.r + b.r - d;
                a.x -= nx * overlap / 2; a.y -= ny * overlap / 2;
                b.x += nx * overlap / 2; b.y += ny * overlap / 2;
            }
        }
        if (remove.size) parts = parts.filter((p) => !remove.has(p)).concat(add);
        st.t += dt;
    }

    // Water-bath thermostat: keep the mean kinetic energy at kT.
    function thermostat() {
        if (!parts.length) return;
        const mean = parts.reduce((s, p) => s + 0.5 * p.m * (p.vx * p.vx + p.vy * p.vy), 0) / parts.length;
        if (mean <= 0) return;
        const f = Math.sqrt(kT() / mean);
        const k = 0.15;                  // gentle
        const s = 1 + (f - 1) * k;
        parts.forEach((p) => { p.vx *= s; p.vy *= s; });
    }

    function sample() {
        st.hist.a.push(count('A')); st.hist.b.push(count('B')); st.hist.c.push(count('C'));
        if (st.hist.a.length > 400) { st.hist.a.shift(); st.hist.b.shift(); st.hist.c.shift(); }
    }

    function rates() {
        const win = Math.min(4, st.t);
        if (win < 0.5) return { coll: 0, succ: 0 };
        const recent = st.events.filter((e) => e[0] > st.t - win);
        return { coll: recent.length / win, succ: recent.filter((e) => e[1]).length / win };
    }

    // ---------------- Controls ----------------
    function setStartLabel() {
        startBtn.innerHTML = st.running ? '<i class="fa-solid fa-pause"></i> Pause' : '<i class="fa-solid fa-play"></i> Start';
    }
    $('temp').addEventListener('input', (e) => {
        const old = st.T;
        st.T = parseFloat(e.target.value);
        $('tempDisplay').textContent = `${st.T} K`;
        const s = Math.sqrt(st.T / old);
        parts.forEach((p) => { p.vx *= s; p.vy *= s; });
        refresh();
    });
    function bindCount(id, key) {
        $(id).addEventListener('input', (e) => {
            st[key] = parseInt(e.target.value, 10);
            $(id + 'Display').textContent = String(st[key]);
            fill();
            refresh();
        });
    }
    bindCount('nA', 'nA');
    bindCount('nB', 'nB');
    $('ea').addEventListener('input', (e) => {
        st.ea = parseFloat(e.target.value);
        $('eaDisplay').textContent = `${st.ea.toFixed(1)} kJ/mol`;
        refresh();
    });
    $('catalyst').addEventListener('change', (e) => { st.cat = e.target.checked; refresh(); });
    $('showFlashes').addEventListener('change', (e) => { st.flashes = e.target.checked; });
    $('showGraphs').addEventListener('change', (e) => {
        st.graphs = e.target.checked;
        $('telemetryStrip').classList.toggle('is-hidden', !st.graphs);
        drawGraphs();
    });
    startBtn.addEventListener('click', () => {
        if (!st.running && (count('A') === 0 || count('B') === 0)) fill();
        st.running = !st.running;
        setStartLabel();
        refresh();
    });
    $('resetBtn').addEventListener('click', () => { st.running = false; setStartLabel(); fill(); refresh(); });

    // ---------------- Readouts ----------------
    function setText(id, text) {
        const el = $(id);
        if (el.dataset.en !== text) { el.dataset.en = text; el.textContent = text; }
    }
    function stage() {
        if (count('A') === 0 || count('B') === 0) return 'Reaction complete';
        if (!st.running) return st.t === 0 ? 'Ready' : 'Paused';
        return 'Reacting';
    }
    function refresh() {
        const r = rates();
        setText('collStat', `${r.coll.toFixed(1)} /s`);
        setText('succStat', `${r.succ.toFixed(2)} /s`);
        setText('fracStat', `${(fractionAbove(eaUsed(), st.T) * 100).toFixed(2)} %`);
        setText('eaStat', `${eaUsed().toFixed(1)} kJ/mol`);
        setText('rateStat', `${r.succ.toFixed(2)} AB/s`);
        setText('aStat', String(count('A')));
        setText('bStat', String(count('B')));
        setText('abStat', String(count('C')));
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
    function ball(x, y, r, c0, c1) {
        const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, 1, x, y, r);
        g.addColorStop(0, c0);
        g.addColorStop(1, c1);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    const COL = { A: ['#A9B3FF', '#2F3FD9'], B: ['#FFFFFF', '#9AA0C0'] };

    function drawBox() {
        // Tint the container by temperature (blue = cold, red = hot)
        const k = (st.T - 250) / 250;
        ctx.fillStyle = `rgba(${Math.round(60 + 160 * k)}, ${Math.round(80 - 30 * k)}, ${Math.round(200 - 150 * k)}, 0.10)`;
        roundRect(BOX.x, BOX.y, BOX.w, BOX.h, 12);
        ctx.fill();
        ctx.strokeStyle = 'rgba(220, 226, 255, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        parts.forEach((p) => {
            if (p.type === 'C') {
                const dx = Math.cos(p.ang) * 5, dy = Math.sin(p.ang) * 5;
                ball(p.x - dx, p.y - dy, RAD, ...COL.A);
                ball(p.x + dx, p.y + dy, RAD, ...COL.B);
            } else ball(p.x, p.y, p.r, ...COL[p.type]);
        });
        if (st.flashes) {
            sparks.forEach((s) => {
                if (s.ok) {
                    const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, 26);
                    g.addColorStop(0, `rgba(255, 212, 59, ${0.9 * s.life})`);
                    g.addColorStop(1, 'rgba(255, 212, 59, 0)');
                    ctx.fillStyle = g;
                    ctx.beginPath(); ctx.arc(s.x, s.y, 26, 0, Math.PI * 2); ctx.fill();
                } else {
                    ctx.strokeStyle = `rgba(220, 226, 255, ${0.6 * s.life})`;
                    ctx.lineWidth = 1.2;
                    ctx.beginPath(); ctx.arc(s.x, s.y, 12 + (1 - s.life) * 14, 0, Math.PI * 2); ctx.stroke();
                }
            });
        }
        text(`T = ${st.T} K`, BOX.x + 12, BOX.y + BOX.h - 12, { font: '600 11px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.7)' });
    }

    function drawProfile() {
        const x0 = 560, y0 = 20, w = 214, h = 220;
        roundRect(x0, y0, w, h, 12);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        ctx.lineWidth = 1;
        ctx.stroke();
        text(tr('ENERGY PROFILE', 'مخطط الطاقة'), x0 + 12, y0 + 20, { font: '500 9.5px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.6)' });
        const ax = x0 + 22, ay = y0 + h - 22;
        ctx.strokeStyle = 'rgba(220, 226, 255, 0.5)';
        ctx.beginPath(); ctx.moveTo(ax, y0 + 34); ctx.lineTo(ax, ay); ctx.lineTo(x0 + w - 12, ay); ctx.stroke();
        text(tr('reaction progress →', 'سير التفاعل ←'), x0 + w - 12, ay + 14, { align: 'right', font: '500 9px Inter', color: 'rgba(220, 226, 255, 0.55)' });
        const sc = 5.5;                  // px per kJ/mol
        const yR = ay - 50;              // reactants
        const yP = ay - 18;              // products (exothermic)
        const curve = (ea, dashed, col) => {
            const top = yR - ea * sc;
            ctx.strokeStyle = col;
            ctx.lineWidth = 2;
            if (dashed) ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.moveTo(ax + 6, yR);
            ctx.lineTo(ax + 40, yR);
            ctx.bezierCurveTo(ax + 75, yR, ax + 75, top, ax + 98, top);
            ctx.bezierCurveTo(ax + 121, top, ax + 121, yP, ax + 156, yP);
            ctx.lineTo(x0 + w - 16, yP);
            ctx.stroke();
            ctx.setLineDash([]);
            return top;
        };
        const top = curve(st.ea, false, '#8E9BFF');
        // Ea arrow
        ctx.strokeStyle = '#FFB86B';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(ax + 98, yR); ctx.lineTo(ax + 98, top + 3); ctx.stroke();
        text('Ea', ax + 103, (yR + top) / 2 + 4, { font: '700 11px "Geist Mono", monospace', color: '#FFB86B' });
        if (st.cat) {
            const t2 = curve(st.ea * CAT, true, '#8CE99A');
            text(tr('with catalyst', 'مع العامل المساعد'), ax + 98, t2 + 14, { align: 'center', font: '600 9.5px Inter', color: '#8CE99A' });
        }
        text('A + B', ax + 8, yR - 6, { font: '600 10px "Geist Mono", monospace', color: '#FFFFFF' });
        text('AB', x0 + w - 18, yP - 6, { align: 'right', font: '600 10px "Geist Mono", monospace', color: '#FFFFFF' });
    }

    function drawCounter() {
        const x0 = 560, y0 = 256, w = 214, h = 164;
        roundRect(x0, y0, w, h, 12);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        ctx.stroke();
        const row = (y, label, val, draw) => {
            draw(x0 + 22, y - 4);
            text(label, x0 + 40, y);
            text(String(val), x0 + w - 14, y, { align: 'right', font: '700 13px "Geist Mono", monospace', color: '#FFFFFF' });
        };
        row(y0 + 28, tr('A', 'A'), count('A'), (x, y) => ball(x, y, 7, ...COL.A));
        row(y0 + 54, tr('B', 'B'), count('B'), (x, y) => ball(x, y, 7, ...COL.B));
        row(y0 + 80, 'AB', count('C'), (x, y) => { ball(x - 4, y, 6, ...COL.A); ball(x + 4, y, 6, ...COL.B); });
        const r = rates();
        const frac = fractionAbove(eaUsed(), st.T);
        text(tr('Collisions with E ≥ Ea:', 'تصادمات طاقتها ≥ Ea:'), x0 + 14, y0 + 112, { font: '500 10.5px Inter' });
        text(`${(frac * 100).toFixed(2)} %  (${tr('1 in', '1 من')} ${Math.round(1 / Math.max(frac, 1e-6))})`, x0 + 14, y0 + 130, { font: '700 12px "Geist Mono", monospace', color: '#FFB86B' });
        text(`${tr('rate', 'المعدل')} = ${r.succ.toFixed(2)} AB/s`, x0 + 14, y0 + 150, { font: '600 11px "Geist Mono", monospace', color: '#8CE99A' });
    }

    function drawStatus() {
        const sg = stage();
        let msg;
        let col = '#FFFFFF';
        if (sg === 'Ready') msg = tr('Press Start. Grey rings are collisions that bounce off; yellow flashes are successful collisions that react.', 'اضغط «تشغيل». الحلقات الرمادية تصادمات ترتد، والومضات الصفراء تصادمات ناجحة تتفاعل.');
        else if (sg === 'Reaction complete') { msg = tr('Reaction complete: one of the reactants has been used up.', 'اكتمل التفاعل: استُهلك أحد المتفاعلين.'); col = '#8CE99A'; }
        else if (st.cat) msg = tr('The catalyst lowers Ea, so a bigger fraction of the same collisions succeed.', 'يخفض العامل المساعد طاقة التنشيط، فتنجح نسبة أكبر من التصادمات نفسها.');
        else msg = tr('Most collisions bounce off. Only those with at least Ea react. Try a higher temperature.', 'معظم التصادمات ترتد، ولا يتفاعل إلا ما كانت طاقته Ea على الأقل. جرّب درجة حرارة أعلى.');
        ctx.font = '600 12px Inter, sans-serif';
        ctx.fillStyle = col;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(msg, 20, 456, 754);
    }

    function draw() {
        const w = canvas.width / dpr, h = canvas.height / dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#0B1038';
        ctx.fillRect(0, 0, w, h);
        ctx.save();
        ctx.translate(offX, offY);
        ctx.scale(fit, fit);
        drawBox();
        drawProfile();
        drawCounter();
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
            line: dark ? '#8E9BFF' : '#3B4CF0',
            shade: dark ? 'rgba(255, 184, 107, 0.45)' : 'rgba(232, 89, 12, 0.35)',
            accent: dark ? '#FFB86B' : '#E8590C',
            cat: dark ? '#8CE99A' : '#2F9E44',
            b: dark ? '#C7CDFF' : '#868E96',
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
    function drawGraphs() {
        if (!st.graphs) return;
        // Maxwell–Boltzmann energy distribution at T, shaded for E ≥ Ea
        {
            const el = $('mbGraph');
            const { g, w, h } = prepare(el);
            if (w > 40 && h > 40) {
                const c = palette(el);
                const box = { x: 14, y: 10, w: w - 24, h: h - 36 };
                const Emax = 20;
                const f = (E, T) => 2 * Math.sqrt(E / Math.PI) * Math.pow(1 / (R * T), 1.5) * Math.exp(-E / (R * T));
                const yMax = f(0.5 * R * 250, 250) * 1.08;            // tallest curve on the scale
                const px = (E) => box.x + (E / Emax) * box.w;
                const py = (v) => box.y + box.h - (v / yMax) * box.h;
                g.strokeStyle = c.axis;
                g.lineWidth = 1;
                g.beginPath(); g.moveTo(box.x, box.y); g.lineTo(box.x, box.y + box.h); g.lineTo(box.x + box.w, box.y + box.h); g.stroke();
                // Shaded tail
                const ea = eaUsed();
                g.fillStyle = c.shade;
                g.beginPath();
                g.moveTo(px(ea), py(0));
                for (let E = ea; E <= Emax; E += 0.1) g.lineTo(px(E), py(f(E, st.T)));
                g.lineTo(px(Emax), py(0));
                g.closePath();
                g.fill();
                // Curve
                g.strokeStyle = c.line;
                g.lineWidth = 2;
                g.beginPath();
                for (let E = 0; E <= Emax; E += 0.1) { const y = py(f(E, st.T)); if (E === 0) g.moveTo(px(E), y); else g.lineTo(px(E), y); }
                g.stroke();
                // Ea lines
                const vline = (E, col, label) => {
                    g.strokeStyle = col;
                    g.setLineDash([4, 4]);
                    g.beginPath(); g.moveTo(px(E), box.y); g.lineTo(px(E), box.y + box.h); g.stroke();
                    g.setLineDash([]);
                    g.fillStyle = col;
                    g.font = '600 10px Inter, sans-serif';
                    g.textAlign = 'left';
                    g.fillText(label, px(E) + 3, box.y + 10);
                };
                vline(st.ea, c.accent, 'Ea');
                if (st.cat) vline(eaUsed(), c.cat, tr('Ea (catalyst)', 'Ea (مع عامل مساعد)'));
                g.fillStyle = c.text;
                g.font = '10px Inter, sans-serif';
                g.textAlign = 'right';
                g.fillText(tr('kinetic energy (kJ/mol) →', 'الطاقة الحركية (kJ/mol) ←'), box.x + box.w, box.y + box.h + 14);
                g.textAlign = 'left';
                g.fillText(tr('number of particles', 'عدد الجسيمات'), box.x + 4, box.y + 8);
                g.fillText(`T = ${st.T} K`, box.x + box.w * 0.55, box.y + 24);
            }
        }
        // Amounts against time
        {
            const el = $('amountGraph');
            const { g, w, h } = prepare(el);
            if (w > 40 && h > 40) {
                const c = palette(el);
                const box = { x: 28, y: 10, w: w - 38, h: h - 36 };
                const yMax = Math.max(10, st.nA, st.nB);
                g.font = '10px Inter, sans-serif';
                g.textAlign = 'right';
                g.textBaseline = 'middle';
                [0, Math.round(yMax / 2), yMax].forEach((t) => {
                    const y = Math.round(box.y + box.h - (t / yMax) * box.h) + 0.5;
                    g.strokeStyle = t === 0 ? c.axis : c.grid;
                    g.beginPath(); g.moveTo(box.x, y); g.lineTo(box.x + box.w, y); g.stroke();
                    g.fillStyle = c.text;
                    g.fillText(String(t), box.x - 4, y);
                });
                g.textBaseline = 'alphabetic';
                g.fillText('t →', box.x + box.w, box.y + box.h + 16);
                const series = [[st.hist.a, c.line, 'A'], [st.hist.b, c.b, 'B'], [st.hist.c, c.accent, 'AB']];
                series.forEach(([arr, col]) => {
                    if (arr.length < 2) return;
                    g.strokeStyle = col;
                    g.lineWidth = 2;
                    g.beginPath();
                    arr.forEach((v, i) => {
                        const x = box.x + (i / 399) * box.w;
                        const y = box.y + box.h - (v / yMax) * box.h;
                        if (i) g.lineTo(x, y); else g.moveTo(x, y);
                    });
                    g.stroke();
                });
                let lx = box.x + 10;
                g.font = '600 10px Inter, sans-serif';
                g.textAlign = 'left';
                series.forEach(([, col, label]) => {
                    g.fillStyle = col;
                    g.fillRect(lx, box.y + 2, 10, 3);
                    g.fillText(label, lx + 13, box.y + 7);
                    lx += 40;
                });
            }
        }
    }

    // ---------------- Main loop ----------------
    let last = 0, tick = 0, thermo = 0;
    function frame(now) {
        const dt = last ? Math.min((now - last) / 1000, 0.1) : 0.016;
        last = now;
        if (st.running) {
            const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
            for (let i = 0; i < steps; i++) physics(dt / steps);
            thermo += dt;
            if (thermo > 0.2) { thermo = 0; thermostat(); }
            st.clock += dt;
            while (st.clock >= 0.25) { st.clock -= 0.25; sample(); }
            if (count('A') === 0 || count('B') === 0) { st.running = false; setStartLabel(); }
            st.events = st.events.filter((e) => e[0] > st.t - 5);
        }
        sparks.forEach((s) => { s.life -= dt * 2; });
        sparks = sparks.filter((s) => s.life > 0);
        tick += dt;
        if (tick > 0.2) { tick = 0; refresh(); }
        draw();
        requestAnimationFrame(frame);
    }

    window.addEventListener('resize', resize);
    if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas.parentElement);
    const langBtn = $('langToggle');
    if (langBtn) langBtn.addEventListener('click', () => setTimeout(drawGraphs, 0));
    const modeBtn = $('modeToggle');
    if (modeBtn) modeBtn.addEventListener('click', () => setTimeout(drawGraphs, 0));

    fill();
    resize();
    refresh();
    requestAnimationFrame(frame);
})();
