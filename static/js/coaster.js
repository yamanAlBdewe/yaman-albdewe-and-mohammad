/* =========================================================
   VX Simulator — Energy roller coaster (McGraw Hill chapter 6)
   The track is a smooth curve through the hill tops and valleys. The car
   moves along the track's arc length s with
       dv/dt = −g sinα − sign(v)·μ·|g cosα + v²κ|
   (α = slope angle, κ = curvature, so the normal force includes the
   centripetal part), integrated with RK4 in 1 ms steps. Heat is the
   integral of the friction force over the path, so KE + PE + heat stays
   constant and can be checked on screen.
   ========================================================= */
(function () {
    const VALLEY = 2;          // m, height of the valleys
    const BACK_H = 4;          // m, back wall above the start
    const END_H = 38;          // m, the end buffer (higher than any start)
    const X_MIN = -5;
    const X_MAX = 82;
    const DX = 0.01;
    const V_PUSH = 0.2;        // m/s, a gentle push off the start platform
    const HILL_X = [0, 20, 40, 60];   // start, hill 1, hill 2, hill 3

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
        h: [30, 18, 26, 12],     // start, hill 1, hill 2, hill 3
        m: 1000,
        mu: 0,
        g: 9.81,
        arrow: true,
        slow: false,
        graphs: true,
        running: false,
        s: 0,
        v: V_PUSH,
        t: 0,
        heat: 0,
        stopped: false,
        turned: false,
        hill1: null,             // speed recorded at the top of hill 1 (0 if it never got there)
        guess: null,
        hist: { ke: [], pe: [], heat: [], tot: [] },
        sampleClock: 0,
    };

    // ---------------- Track ----------------
    let tr_x, tr_y, tr_s, tr_sin, tr_cos, tr_k, S_START, S_END;

    function controlPoints() {
        return [
            [X_MIN, st.h[0] + BACK_H], [0, st.h[0]], [10, VALLEY], [20, st.h[1]], [30, VALLEY],
            [40, st.h[2]], [50, VALLEY], [60, st.h[3]], [70, VALLEY], [X_MAX, END_H],
        ];
    }

    // Smooth curve: half-cosine between neighbouring points (zero slope at every point).
    function heightAt(x, pts) {
        for (let i = 0; i < pts.length - 1; i++) {
            const [x0, y0] = pts[i];
            const [x1, y1] = pts[i + 1];
            if (x <= x1 || i === pts.length - 2) {
                const u = Math.max(0, Math.min(1, (x - x0) / (x1 - x0)));
                return y0 + (y1 - y0) * (1 - Math.cos(Math.PI * u)) / 2;
            }
        }
        return pts[pts.length - 1][1];
    }

    function buildTrack() {
        const pts = controlPoints();
        const n = Math.round((X_MAX - X_MIN) / DX) + 1;
        tr_x = new Float64Array(n);
        tr_y = new Float64Array(n);
        tr_s = new Float64Array(n);
        tr_sin = new Float64Array(n);
        tr_cos = new Float64Array(n);
        tr_k = new Float64Array(n);
        for (let i = 0; i < n; i++) {
            tr_x[i] = X_MIN + i * DX;
            tr_y[i] = heightAt(tr_x[i], pts);
        }
        for (let i = 0; i < n; i++) {
            const a = Math.max(0, i - 1);
            const b = Math.min(n - 1, i + 1);
            const dy = (tr_y[b] - tr_y[a]) / (tr_x[b] - tr_x[a]);
            const d2 = i > 0 && i < n - 1 ? (tr_y[i + 1] - 2 * tr_y[i] + tr_y[i - 1]) / (DX * DX) : 0;
            const sec = Math.sqrt(1 + dy * dy);
            tr_sin[i] = dy / sec;
            tr_cos[i] = 1 / sec;
            tr_k[i] = d2 / (sec * sec * sec);
            if (i > 0) tr_s[i] = tr_s[i - 1] + Math.hypot(DX, tr_y[i] - tr_y[i - 1]);
        }
        S_START = tr_s[Math.round((0 - X_MIN) / DX)];
        S_END = tr_s[n - 1];
    }

    // Track properties at arc length s (linear interpolation between samples).
    let hint = 0;
    function track(s) {
        const n = tr_s.length;
        let i = Math.max(0, Math.min(n - 2, hint));
        while (i < n - 2 && tr_s[i + 1] < s) i++;
        while (i > 0 && tr_s[i] > s) i--;
        hint = i;
        const f = Math.max(0, Math.min(1, (s - tr_s[i]) / (tr_s[i + 1] - tr_s[i] || 1)));
        const L = (arr) => arr[i] + (arr[i + 1] - arr[i]) * f;
        return { x: L(tr_x), y: L(tr_y), sin: L(tr_sin), cos: L(tr_cos), k: L(tr_k) };
    }

    // Normal force per unit mass (it includes the centripetal part v²κ).
    const normalPerMass = (p, v) => st.g * p.cos + v * v * p.k;
    // The start platform (the flat top, |x| < 0.5 m) runs on rollers without friction,
    // otherwise the gentle push would stop the car before it reaches the slope.
    const muAt = (p) => (Math.abs(p.x) < 0.5 ? 0 : st.mu);

    function accel(s, v) {
        const p = track(s);
        const fr = v === 0 ? 0 : Math.sign(v) * muAt(p) * Math.abs(normalPerMass(p, v));
        return -st.g * p.sin - fr;
    }

    function step(dt) {
        const h = 0.001;
        let left = dt;
        while (left > 1e-9 && !st.stopped) {
            const d = Math.min(h, left);
            left -= d;
            const s0 = st.s;
            const v0 = st.v;
            const p0 = track(s0);
            // Heat: friction force × distance travelled in this step
            st.heat += st.m * muAt(p0) * Math.abs(normalPerMass(p0, v0)) * Math.abs(v0) * d;
            const k1s = v0, k1v = accel(s0, v0);
            const k2s = v0 + 0.5 * d * k1v, k2v = accel(s0 + 0.5 * d * k1s, k2s);
            const k3s = v0 + 0.5 * d * k2v, k3v = accel(s0 + 0.5 * d * k2s, k3s);
            const k4s = v0 + d * k3v, k4v = accel(s0 + d * k3s, k4s);
            st.s = s0 + (d / 6) * (k1s + 2 * k2s + 2 * k3s + k4s);
            st.v = v0 + (d / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
            st.t += d;

            // Ends of the track (not reached in practice): bounce back.
            if (st.s < tr_s[0]) { st.s = tr_s[0]; st.v = Math.abs(st.v); }
            if (st.s > S_END) { st.s = S_END; st.v = -Math.abs(st.v); }

            const x0 = p0.x;
            const x1 = track(st.s).x;
            // Speed at the top of hill 1, the first time the car gets there
            if (st.hill1 === null && x0 < HILL_X[1] && x1 >= HILL_X[1]) {
                st.hill1 = Math.abs(st.v);
                onHill1();
            }
            // First turning point
            if (!st.turned && v0 > 0 && st.v <= 0) {
                st.turned = true;
                if (st.hill1 === null && x1 < HILL_X[1]) { st.hill1 = 0; onHill1(); }
            }
            // With friction the car comes to rest where static friction can hold it.
            if (st.mu > 0 && Math.abs(st.v) < 0.02) {
                const p = track(st.s);
                if (muAt(p) > 0 && Math.abs(p.sin) <= st.mu * p.cos) {
                    st.v = 0;
                    st.stopped = true;
                    st.running = false;
                    setStartLabel();
                }
            }
        }
    }

    // ---------------- Controls ----------------
    function reset() {
        buildTrack();
        hint = 0;
        st.running = false;
        st.s = S_START;
        st.v = V_PUSH;
        st.t = 0;
        st.heat = 0;
        st.stopped = false;
        st.turned = false;
        st.hill1 = null;
        st.hist = { ke: [], pe: [], heat: [], tot: [] };
        st.sampleClock = 0;
        sample();
        setStartLabel();
        refresh();
    }

    function setStartLabel() {
        startBtn.innerHTML = st.running ? '<i class="fa-solid fa-pause"></i> Pause' : '<i class="fa-solid fa-play"></i> Start';
    }

    function syncHill(i) {
        const id = `h${i}`;
        $(id).value = st.h[i];
        $(id + 'Display').textContent = `${st.h[i].toFixed(1)} m`;
    }

    [0, 1, 2, 3].forEach((i) => {
        $(`h${i}`).addEventListener('input', (e) => {
            st.h[i] = parseFloat(e.target.value);
            syncHill(i);
            reset();
        });
    });
    $('mass').addEventListener('input', (e) => {
        st.m = parseFloat(e.target.value);
        $('massDisplay').textContent = `${st.m} kg`;
        reset();
    });
    $('mu').addEventListener('input', (e) => {
        st.mu = parseFloat(e.target.value);
        $('muDisplay').textContent = st.mu === 0 ? '0.000 (no friction)' : st.mu.toFixed(3);
        reset();
    });
    $('gravity').addEventListener('change', (e) => { st.g = parseFloat(e.target.value); reset(); });
    $('showArrow').addEventListener('change', (e) => { st.arrow = e.target.checked; });
    $('slowMotion').addEventListener('change', (e) => { st.slow = e.target.checked; });
    $('showGraphs').addEventListener('change', (e) => {
        st.graphs = e.target.checked;
        $('telemetryStrip').classList.toggle('is-hidden', !st.graphs);
        drawGraphs();
    });

    startBtn.addEventListener('click', () => {
        if (st.stopped) reset();
        st.running = !st.running;
        setStartLabel();
        refresh();
    });
    $('resetBtn').addEventListener('click', reset);

    // ---------------- Prediction ----------------
    function onHill1() {
        if ($('guessInput').value !== '') check();
        refresh();
    }
    function check() {
        const v = parseFloat($('guessInput').value);
        if (!Number.isFinite(v)) st.guess = { key: 'empty' };
        else if (st.hill1 === null) st.guess = { key: 'wait' };
        else if (st.hill1 === 0) st.guess = { key: Math.abs(v) < 0.01 ? 'good0' : 'never' };
        else {
            const err = Math.abs(v - st.hill1) / st.hill1;
            st.guess = { key: err <= 0.03 ? 'good' : err <= 0.1 ? 'close' : 'bad' };
        }
        showGuess();
    }
    $('checkBtn').addEventListener('click', check);
    $('guessInput').addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') check();
    });

    function showGuess() {
        const el = $('guessResult');
        const g = st.guess;
        el.className = 'guess-result';
        el.setAttribute('data-i18n-skip', '');
        let text;
        if (!g) text = tr('Use ½mv² + mgh = mgh₀, type your answer, then press Start.', 'استخدم ½mv² + mgh = mgh₀، واكتب إجابتك، ثم اضغط «تشغيل».');
        else if (g.key === 'empty') text = tr('Type your answer in m/s.', 'اكتب إجابتك بوحدة m/s.');
        else if (g.key === 'wait') text = tr('Press Start: your answer is checked when the car reaches Hill 1.', 'اضغط «تشغيل»: ستُصحَّح إجابتك عندما تصل العربة إلى قمة التل 1.');
        else if (g.key === 'good') { el.classList.add('is-good'); text = tr(`Correct! v = ${st.hill1.toFixed(2)} m/s at the top of Hill 1.`, `إجابة صحيحة! v = ${st.hill1.toFixed(2)} m/s عند قمة التل 1.`); }
        else if (g.key === 'good0') { el.classList.add('is-good'); text = tr('Correct! The car never reaches the top of Hill 1.', 'إجابة صحيحة! لا تصل العربة إلى قمة التل 1 أبدًا.'); }
        else if (g.key === 'never') { el.classList.add('is-bad'); text = tr('The car never reached Hill 1: Hill 1 is higher than its energy allows.', 'لم تصل العربة إلى التل 1: التل أعلى مما تسمح به طاقتها.'); }
        else if (g.key === 'close') { el.classList.add('is-close'); text = tr(`Close. The measured speed was ${st.hill1.toFixed(2)} m/s. Did you include friction?`, `قريبة. السرعة المقيسة ${st.hill1.toFixed(2)} m/s. هل أخذت الاحتكاك في الحسبان؟`); }
        else { el.classList.add('is-bad'); text = tr('Not quite. Without friction v = √(2g(h₀ − h₁)), and the mass cancels.', 'ليست صحيحة. بدون احتكاك v = √(2g(h₀ − h₁))، والكتلة تُختصر.'); }
        el.textContent = text;
    }

    // ---------------- Readouts ----------------
    function setText(id, text) {
        const el = $(id);
        if (el.dataset.en !== text) { el.dataset.en = text; el.textContent = text; }
    }
    const kJ = (j) => `${(j / 1000).toFixed(1)} kJ`;
    function energies() {
        const p = track(st.s);
        const ke = 0.5 * st.m * st.v * st.v;
        const pe = st.m * st.g * p.y;
        return { p, ke, pe, heat: st.heat, me: ke + pe, tot: ke + pe + st.heat };
    }

    function stage() {
        if (st.stopped) return 'Stopped by friction';
        if (!st.running && st.t === 0) return 'Ready';
        if (!st.running) return 'Paused';
        if (st.turned) return st.mu > 0 ? 'Rolling back and forth, losing energy' : 'Rolling back and forth';
        return 'Rolling';
    }

    function refresh() {
        const e = energies();
        setText('keStat', kJ(e.ke));
        setText('peStat', kJ(e.pe));
        setText('heatStat', kJ(e.heat));
        setText('meStat', kJ(e.me));
        setText('totalStat', kJ(e.tot));
        setText('speedStat', `${Math.abs(st.v).toFixed(2)} m/s`);
        setText('heightStat', `${e.p.y.toFixed(2)} m`);
        setText('gStat', `${(normalPerMass(e.p, st.v) / st.g).toFixed(2)} g`);
        setText('hill1Stat', st.hill1 === null ? '—' : st.hill1 === 0 ? 'Never reached' : `${st.hill1.toFixed(2)} m/s`);
        setText('stageStat', stage());
        drawGraphs();
    }

    function sample() {
        const e = energies();
        const h = st.hist;
        h.ke.push(e.ke / 1000); h.pe.push(e.pe / 1000); h.heat.push(e.heat / 1000); h.tot.push(e.tot / 1000);
        if (h.ke.length > 600) { h.ke.shift(); h.pe.shift(); h.heat.shift(); h.tot.shift(); }
    }

    // ---------------- Drawing ----------------
    const W = 790;
    const H = 520;
    const PX = 7.5;           // px per metre (same on both axes)
    const X0 = 60;            // screen x of x = 0
    const GY = 446;           // screen y of height 0
    const scrX = (x) => X0 + x * PX;
    const scrY = (y) => GY - y * PX;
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

    function drawTrack() {
        // Ground
        ctx.fillStyle = '#141A4A';
        ctx.fillRect(0, GY, W, 30);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
        ctx.fillRect(0, GY, W, 1.5);
        // Height scale
        for (let hm = 0; hm <= 35; hm += 5) {
            const y = scrY(hm);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
            ctx.beginPath(); ctx.moveTo(18, y); ctx.lineTo(W, y); ctx.stroke();
            text(`${hm}`, 14, y + 3, { align: 'right', font: '500 9px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.45)' });
        }
        text('h (m)', 4, scrY(37) + 3, { font: '500 9px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.45)' });
        // Supports
        ctx.strokeStyle = 'rgba(122, 132, 220, 0.35)';
        ctx.lineWidth = 2;
        for (let x = -4; x <= X_MAX; x += 3) {
            const y = tr_y[Math.round((x - X_MIN) / DX)];
            ctx.beginPath(); ctx.moveTo(scrX(x), scrY(y) + 4); ctx.lineTo(scrX(x), GY); ctx.stroke();
        }
        // Rails
        const rail = (dy, colour, width) => {
            ctx.strokeStyle = colour;
            ctx.lineWidth = width;
            ctx.beginPath();
            for (let i = 0; i < tr_x.length; i += 20) {
                const x = scrX(tr_x[i]) - tr_sin[i] * dy;
                const y = scrY(tr_y[i]) + tr_cos[i] * dy;
                if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
            }
            ctx.stroke();
        };
        rail(5, '#3A4596', 3);
        rail(0, '#8E9BFF', 3);
        // Start platform
        ctx.fillStyle = '#2B3380';
        ctx.fillRect(scrX(-1.5), scrY(st.h[0]) + 4, 3 * PX, 6);
        text(tr('START', 'البداية'), scrX(0), scrY(st.h[0]) - 30, { align: 'center', font: '600 9px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.6)' });
        // End buffer
        text(tr('END', 'النهاية'), scrX(X_MAX) - 6, scrY(END_H) - 10, { align: 'right', font: '600 9px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.5)' });
    }

    function drawHandles() {
        const names = ['h₀', 'h₁', 'h₂', 'h₃'];
        HILL_X.forEach((x, i) => {
            const sx = scrX(x);
            const sy = scrY(st.h[i]);
            ctx.fillStyle = drag && drag.i === i ? '#FFFFFF' : 'rgba(255, 255, 255, 0.85)';
            ctx.strokeStyle = '#3B4CF0';
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(sx, sy - 14, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(sx, sy - 7); ctx.lineTo(sx, sy - 2); ctx.stroke();
            if (i > 0) text(`${names[i]} = ${st.h[i].toFixed(1)} m`, sx, sy - 28, { align: 'center', font: '600 10px "Geist Mono", monospace', color: '#FFFFFF' });
            else text(`${names[i]} = ${st.h[i].toFixed(1)} m`, sx + 12, sy - 18, { font: '600 10px "Geist Mono", monospace', color: '#FFFFFF' });
        });
    }

    function drawEnergyLine(e) {
        // The highest point the car could reach with its mechanical energy.
        const hE = e.me / (st.m * st.g);
        const y = scrY(hE);
        ctx.strokeStyle = 'rgba(255, 184, 107, 0.7)';
        ctx.setLineDash([6, 5]);
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(18, y); ctx.lineTo(W - 8, y); ctx.stroke();
        ctx.setLineDash([]);
        text(tr('energy level: the car can never go above this line', 'مستوى الطاقة: لا تستطيع العربة تجاوز هذا الخط'), scrX(66), y - 5, { align: 'center', font: '500 9.5px "Geist Mono", monospace', color: 'rgba(255, 184, 107, 0.9)' });
    }

    function drawCar(e) {
        const p = e.p;
        const sx = scrX(p.x);
        const sy = scrY(p.y);
        const ang = -Math.atan2(p.sin, p.cos);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(ang);
        ctx.fillStyle = '#FFB86B';
        roundRect(-16, -18, 32, 14, 4);
        ctx.fill();
        ctx.fillStyle = '#FFE0B8';
        roundRect(-11, -24, 10, 7, 2);
        ctx.fill();
        roundRect(2, -24, 10, 7, 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        [-9, 9].forEach((wx) => { ctx.beginPath(); ctx.arc(wx, -3, 3.5, 0, Math.PI * 2); ctx.fill(); });
        ctx.restore();
        // Velocity arrow along the track
        if (st.arrow && Math.abs(st.v) > 0.3) {
            const len = Math.min(110, Math.abs(st.v) * 4.5) * Math.sign(st.v);
            const ux = p.cos;
            const uy = -p.sin;
            const ax = sx + ux * len;
            const ay = sy - 26 + uy * len;
            ctx.strokeStyle = '#51CF66';
            ctx.fillStyle = '#51CF66';
            ctx.lineWidth = 2.2;
            ctx.beginPath(); ctx.moveTo(sx, sy - 26); ctx.lineTo(ax, ay); ctx.stroke();
            const dx = Math.sign(len) * ux, dy = Math.sign(len) * uy;
            ctx.beginPath();
            ctx.moveTo(ax + dx * 4, ay + dy * 4);
            ctx.lineTo(ax - dx * 7 - dy * 5, ay - dy * 7 + dx * 5);
            ctx.lineTo(ax - dx * 7 + dy * 5, ay - dy * 7 - dx * 5);
            ctx.closePath();
            ctx.fill();
            text('v', ax + dx * 12, ay + dy * 12 + 4, { align: 'center', font: '600 11px "Geist Mono", monospace', color: '#51CF66' });
        }
        // Height marker
        ctx.strokeStyle = 'rgba(220, 226, 255, 0.35)';
        ctx.setLineDash([2, 4]);
        ctx.beginPath(); ctx.moveTo(sx, sy + 6); ctx.lineTo(sx, GY); ctx.stroke();
        ctx.setLineDash([]);
    }

    function drawPanels(e) {
        // Energy bar chart
        roundRect(20, 14, 236, 150, 12);
        ctx.fillStyle = 'rgba(11, 16, 56, 0.85)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        ctx.lineWidth = 1;
        ctx.stroke();
        text(tr('ENERGY (kJ)', 'الطاقة (kJ)'), 34, 34, { font: '500 9.5px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.6)' });
        const bars = [
            [tr('KE', 'حركية'), e.ke, '#51CF66'],
            [tr('PE', 'وضع'), e.pe, '#FFB86B'],
            [tr('Heat', 'حرارة'), e.heat, '#FF6B6B'],
            [tr('Total', 'الكلية'), e.tot, '#8E9BFF'],
        ];
        const top = 46;
        const base = 136;
        const maxE = Math.max(e.tot, 1);
        bars.forEach(([label, val, col], i) => {
            const x = 40 + i * 54;
            const hgt = ((base - top) * val) / maxE;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
            ctx.fillRect(x, top, 30, base - top);
            ctx.fillStyle = col;
            ctx.fillRect(x, base - hgt, 30, hgt);
            text(label, x + 15, base + 14, { align: 'center', font: '600 10px Inter, sans-serif' });
            text((val / 1000).toFixed(0), x + 15, base - hgt - 4, { align: 'center', font: '600 9.5px "Geist Mono", monospace', color: '#FFFFFF' });
        });

        // Readings
        roundRect(600, 14, 170, 104, 12);
        ctx.fillStyle = 'rgba(11, 16, 56, 0.85)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        ctx.stroke();
        const row = (y, label, val, col) => {
            text(label, 614, y);
            text(val, 756, y, { align: 'right', font: '600 12px "Geist Mono", monospace', color: col || '#FFFFFF' });
        };
        row(38, 'v', `${Math.abs(st.v).toFixed(2)} m/s`, '#51CF66');
        row(60, 'h', `${e.p.y.toFixed(2)} m`, '#FFB86B');
        row(82, tr('g-force', 'قوة g'), `${(normalPerMass(e.p, st.v) / st.g).toFixed(2)} g`);
        row(104, 'KE + PE', kJ(e.me), '#8E9BFF');

        // Status line
        let msg;
        let col = '#FFFFFF';
        const sg = stage();
        if (sg === 'Ready') msg = tr('Drag the hills or use the sliders, then press Start. The dashed line shows the highest point the car can reach.', 'اسحب التلال أو استخدم المنزلقات ثم اضغط «تشغيل». يوضح الخط المتقطع أعلى نقطة تستطيع العربة بلوغها.');
        else if (st.stopped) { msg = tr('Friction has turned the mechanical energy into heat. KE + PE + heat is still the same total.', 'حوّل الاحتكاك الطاقة الميكانيكية إلى حرارة، ومجموع الطاقة الحركية وطاقة الوضع والحرارة ما زال ثابتًا.'); col = '#8CE99A'; }
        else if (st.turned) { msg = tr('Turning point: a hill is higher than the energy line, so the car stops there for an instant and rolls back.', 'نقطة انعكاس: التل أعلى من خط الطاقة، فتتوقف العربة لحظيًا ثم ترجع.'); col = '#FFB86B'; }
        else if (st.mu === 0) msg = tr('No friction: KE + PE stays constant. Fast at the bottom, slow at the top.', 'بدون احتكاك: يبقى مجموع الطاقة الحركية وطاقة الوضع ثابتًا. سريعة في الأسفل وبطيئة في الأعلى.');
        else msg = tr('Friction turns some mechanical energy into heat, so the energy line slowly drops.', 'يحوّل الاحتكاك جزءًا من الطاقة الميكانيكية إلى حرارة، فينخفض خط الطاقة تدريجيًا.');
        ctx.font = '600 12px Inter, sans-serif';
        ctx.fillStyle = col;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(msg, 24, 500, 742);
    }

    function draw() {
        const w = canvas.width / dpr, h = canvas.height / dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#0B1038';
        ctx.fillRect(0, 0, w, h);
        ctx.save();
        ctx.translate(offX, offY);
        ctx.scale(fit, fit);
        const e = energies();
        drawTrack();
        drawEnergyLine(e);
        drawHandles();
        drawCar(e);
        drawPanels(e);
        ctx.restore();
    }

    // ---------------- Dragging hills ----------------
    let drag = null;
    function toDesign(ev) {
        const r = canvas.getBoundingClientRect();
        return { x: (ev.clientX - r.left - offX) / fit, y: (ev.clientY - r.top - offY) / fit };
    }
    function handleAt(p) {
        for (let i = 0; i < HILL_X.length; i++) {
            if (Math.hypot(p.x - scrX(HILL_X[i]), p.y - (scrY(st.h[i]) - 14)) < 16) return i;
        }
        return -1;
    }
    canvas.addEventListener('pointerdown', (ev) => {
        const i = handleAt(toDesign(ev));
        if (i < 0) return;
        drag = { i };
        canvas.setPointerCapture(ev.pointerId);
        canvas.style.cursor = 'grabbing';
    });
    canvas.addEventListener('pointermove', (ev) => {
        const p = toDesign(ev);
        if (!drag) { canvas.style.cursor = handleAt(p) >= 0 ? 'grab' : 'default'; return; }
        const i = drag.i;
        const min = i === 0 ? 10 : 5;
        const h = Math.max(min, Math.min(35, Math.round(((GY - (p.y + 14)) / PX) * 2) / 2));
        if (h !== st.h[i]) {
            st.h[i] = h;
            syncHill(i);
            reset();
        }
    });
    const endDrag = () => { drag = null; canvas.style.cursor = 'default'; };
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
            fill: dark ? 'rgba(142, 155, 255, 0.15)' : 'rgba(59, 76, 240, 0.1)',
            energy: dark ? '#FFB86B' : '#E8590C',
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
    function frameAxes(g, c, box, yMax, xLabel, yLabel, xTicks) {
        g.font = '10px Inter, sans-serif';
        g.lineWidth = 1;
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        [0, yMax / 2, yMax].forEach((t) => {
            const y = Math.round(box.y + box.h - (t / yMax) * box.h) + 0.5;
            g.strokeStyle = t === 0 ? c.axis : c.grid;
            g.beginPath(); g.moveTo(box.x, y); g.lineTo(box.x + box.w, y); g.stroke();
            g.fillStyle = c.text;
            g.fillText(String(Math.round(t)), box.x - 4, y);
        });
        g.strokeStyle = c.axis;
        g.beginPath(); g.moveTo(box.x + 0.5, box.y); g.lineTo(box.x + 0.5, box.y + box.h); g.stroke();
        g.textAlign = 'center';
        g.textBaseline = 'alphabetic';
        g.fillStyle = c.text;
        (xTicks || []).forEach(([pos, label]) => g.fillText(label, box.x + pos * box.w, box.y + box.h + 13));
        g.textAlign = 'right';
        g.fillText(xLabel, box.x + box.w, box.y + box.h + 25);
        g.textAlign = 'left';
        g.fillText(yLabel, box.x + 4, box.y + 8);
    }

    function drawGraphs() {
        if (!st.graphs || !tr_x) return;
        const e = energies();
        // U(x) with the mechanical-energy line: the car can only be where U < E.
        {
            const el = $('uGraph');
            const { g, w, h } = prepare(el);
            if (w > 40 && h > 40) {
                const c = palette(el);
                const box = { x: 34, y: 8, w: w - 44, h: h - 34 };
                const Umax = st.m * st.g * END_H / 1000;
                const yMax = Math.ceil(Umax / 50) * 50;
                frameAxes(g, c, box, yMax, 'x (m)', 'U (kJ)', [[(0 - X_MIN) / (X_MAX - X_MIN), '0'], [(40 - X_MIN) / (X_MAX - X_MIN), '40'], [(80 - X_MIN) / (X_MAX - X_MIN), '80']]);
                const px = (x) => box.x + ((x - X_MIN) / (X_MAX - X_MIN)) * box.w;
                const py = (u) => box.y + box.h - (Math.min(u, yMax) / yMax) * box.h;
                const Eme = e.me / 1000;
                // Forbidden regions (U > E)
                g.fillStyle = 'rgba(224, 49, 49, 0.18)';
                for (let i = 0; i < tr_x.length; i += 25) {
                    const U = (st.m * st.g * tr_y[i]) / 1000;
                    if (U > Eme) g.fillRect(px(tr_x[i]), py(U), Math.max(1, (25 * DX * box.w) / (X_MAX - X_MIN)), py(Eme) - py(U));
                }
                g.fillStyle = c.fill;
                g.beginPath();
                g.moveTo(px(X_MIN), py(0));
                for (let i = 0; i < tr_x.length; i += 25) g.lineTo(px(tr_x[i]), py((st.m * st.g * tr_y[i]) / 1000));
                g.lineTo(px(X_MAX), py(0));
                g.closePath();
                g.fill();
                g.strokeStyle = c.line;
                g.lineWidth = 1.6;
                g.beginPath();
                for (let i = 0; i < tr_x.length; i += 25) {
                    const x = px(tr_x[i]), y = py((st.m * st.g * tr_y[i]) / 1000);
                    if (i) g.lineTo(x, y); else g.moveTo(x, y);
                }
                g.stroke();
                g.strokeStyle = c.energy;
                g.setLineDash([5, 4]);
                g.beginPath(); g.moveTo(box.x, py(Eme)); g.lineTo(box.x + box.w, py(Eme)); g.stroke();
                g.setLineDash([]);
                g.fillStyle = c.energy;
                g.font = '600 10px Inter, sans-serif';
                g.textAlign = 'right';
                g.fillText('E = KE + PE', box.x + box.w - 2, py(Eme) - 4);
                g.beginPath();
                g.arc(px(e.p.x), py(e.pe / 1000), 4.5, 0, Math.PI * 2);
                g.fill();
            }
        }
        // Energy against time
        {
            const el = $('eGraph');
            const { g, w, h } = prepare(el);
            if (w > 40 && h > 40) {
                const c = palette(el);
                const box = { x: 34, y: 8, w: w - 44, h: h - 34 };
                const hs = st.hist;
                const yMax = Math.max(10, Math.ceil(((hs.tot[0] || e.tot / 1000) * 1.1) / 50) * 50);
                frameAxes(g, c, box, yMax, 't →', 'E (kJ)');
                const n = 600;
                const lines = [[hs.ke, '#2F9E44', 'KE'], [hs.pe, '#E8590C', 'PE'], [hs.heat, '#E03131', tr('Heat', 'حرارة')], [hs.tot, c.line, tr('Total', 'الكلية')]];
                lines.forEach(([arr, col]) => {
                    if (arr.length < 2) return;
                    g.strokeStyle = col;
                    g.lineWidth = 1.6;
                    g.beginPath();
                    arr.forEach((v, i) => {
                        const x = box.x + (i / (n - 1)) * box.w;
                        const y = box.y + box.h - (Math.min(v, yMax) / yMax) * box.h;
                        if (i) g.lineTo(x, y); else g.moveTo(x, y);
                    });
                    g.stroke();
                });
                g.font = '600 9.5px Inter, sans-serif';
                g.textAlign = 'left';
                let lx = box.x + 60;
                lines.forEach(([, col, label]) => {
                    g.fillStyle = col;
                    g.fillRect(lx, box.y + 4, 8, 3);
                    g.fillText(label, lx + 11, box.y + 9);
                    lx += g.measureText(label).width + 24;
                });
            }
        }
    }

    // ---------------- Main loop ----------------
    let last = 0;
    let tick = 0;
    function frame(now) {
        const dt = last ? Math.min((now - last) / 1000, 0.1) : 0.016;
        last = now;
        if (st.running && !st.stopped) {
            let left = dt * (st.slow ? 0.25 : 1);
            // Advance in graph-sample pieces so the energy graph is smooth at any frame rate.
            while (left > 1e-9 && !st.stopped) {
                const piece = Math.min(left, 0.05 - st.sampleClock);
                step(piece);
                left -= piece;
                st.sampleClock += piece;
                if (st.sampleClock >= 0.05 - 1e-9) { st.sampleClock = 0; sample(); }
            }
        }
        tick += dt;
        if (tick > 0.08) { tick = 0; refresh(); }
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
