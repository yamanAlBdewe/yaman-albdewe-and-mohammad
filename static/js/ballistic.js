/* =========================================================
   VX Simulator — Ballistic pendulum (McGraw Hill, section 7-6)
   A bullet of mass m and speed v sticks in a hanging block of mass M.
     1. Collision (momentum conserved):  m·v = (m + M)·V
     2. Swing (energy conserved):        ½(m + M)V² = (m + M)·g·h
   The swing is integrated with RK4 (θ'' = −(g/L) sin θ), so the height
   the block reaches is measured from the motion, not copied from the formula.
   ========================================================= */
(function () {
    const FLIGHT_TIME = 0.75;     // s on screen for the bullet's flight (really a few ms)
    const SAMPLE_DT = 1 / 60;     // s of simulated time between graph samples
    const MAX_SAMPLES = 300;
    const STOP = (75 * Math.PI) / 180;   // padded safety stop: the swing can never pass 75°

    const state = {
        mg: 10,          // bullet mass, g
        M: 2.0,          // block mass, kg
        v: 300,          // bullet speed, m/s
        L: 1.0,          // string length, m
        g: 9.81,
        mystery: false,
        hiddenV: 300,
        slow: false,
        showGraphs: true,
        phase: 'ready',  // ready | flying | swinging
        flightT: 0,
        theta: 0,
        omega: 0,
        swingT: 0,
        maxTheta: 0,     // the max pointer: pushed up by the swing, stays at the highest angle
        peak: null,      // { theta, h } once the first highest point is reached
        stopped: false,  // the swing was too strong and hit the safety stop
        guess: null,     // last answer check: { key, value }
    };
    let angleHist = [];
    let heightHist = [];
    let sampleClock = 0;
    let chips = [];
    let flash = 0;
    let muzzle = 0;
    let lastFrame = 0;

    const $ = (id) => document.getElementById(id);
    const canvas = $('canvas');
    const ctx = canvas.getContext('2d');
    const startBtn = $('startBtn');

    window.addEventListener('load', () => {
        setTimeout(() => $('loadingScreen').classList.add('hidden'), 800);
    });

    const isAr = () => window.VXi18n && window.VXi18n.language === 'ar';
    const tr = (en, ar) => (isAr() ? ar : en);

    // ---------------- Physics ----------------
    const m = () => state.mg / 1000;                                  // kg
    const bulletV = () => (state.mystery ? state.hiddenV : state.v);
    const speedAfter = () => (m() * bulletV()) / (m() + state.M);     // V
    const heightOf = (th) => state.L * (1 - Math.cos(th));            // m
    const theoryH = () => (speedAfter() ** 2) / (2 * state.g);

    function accel(th, om) {
        // Air resistance is left out until the first highest point, so h matches the book's model.
        const damp = state.stopped ? 1.2 : state.peak ? 0.08 : 0;
        return -(state.g / state.L) * Math.sin(th) - damp * om;
    }

    function rk4(dt) {
        const { theta: t0, omega: w0 } = state;
        const k1t = w0;
        const k1w = accel(t0, w0);
        const k2t = w0 + 0.5 * dt * k1w;
        const k2w = accel(t0 + 0.5 * dt * k1t, k2t);
        const k3t = w0 + 0.5 * dt * k2w;
        const k3w = accel(t0 + 0.5 * dt * k2t, k3t);
        const k4t = w0 + dt * k3w;
        const k4w = accel(t0 + dt * k3t, k4t);
        state.theta = t0 + (dt / 6) * (k1t + 2 * k2t + 2 * k3t + k4t);
        state.omega = w0 + (dt / 6) * (k1w + 2 * k2w + 2 * k3w + k4w);
    }

    function stepSwing(simDt) {
        const h = 0.0005;
        let left = simDt;
        while (left > 1e-9) {
            const dt = Math.min(h, left);
            const before = state.omega;
            rk4(dt);
            left -= dt;
            state.swingT += dt;
            if (state.theta >= STOP && state.omega > 0) {
                // Too fast: the block hits the padded stop, which absorbs almost all its energy.
                state.theta = STOP;
                state.omega = 0;
                if (!state.stopped) { state.stopped = true; flash = 0.6; refresh(); }
            }
            if (!state.peak && state.theta > state.maxTheta) state.maxTheta = state.theta;
            // First highest point: angular velocity changes sign from + to −.
            if (!state.peak && !state.stopped && before > 0 && state.omega <= 0) {
                // The 0.5 ms step puts this within ~10⁻⁶ rad of the true turning point.
                const th = state.theta;
                state.peak = { theta: th, h: heightOf(th) };
                state.maxTheta = th;
                refresh();
            }
        }
    }

    function fire() {
        resetRun();
        state.phase = 'flying';
        muzzle = 1;
        refresh();
    }

    function impact() {
        state.phase = 'swinging';
        state.theta = 0;
        state.omega = speedAfter() / state.L;
        state.swingT = 0;
        flash = 1;
        const hit = blockCentre(0);
        const bw = blockSize().w;
        for (let i = 0; i < 16; i++) {
            const a = Math.PI + (Math.random() - 0.5) * 1.6;
            const s = 60 + Math.random() * 160;
            chips.push({ x: hit.x - bw / 2, y: hit.y + (Math.random() - 0.5) * 12, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: 1 });
        }
        refresh();
    }

    function resetRun() {
        state.phase = 'ready';
        state.flightT = 0;
        state.theta = 0;
        state.omega = 0;
        state.swingT = 0;
        state.maxTheta = 0;
        state.peak = null;
        state.stopped = false;
        angleHist = [];
        heightHist = [];
        sampleClock = 0;
        chips = [];
        flash = 0;
        muzzle = 0;
        startBtn.innerHTML = '<i class="fa-solid fa-crosshairs"></i> Fire';
    }

    // ---------------- Controls ----------------
    function bindSlider(id, key, format) {
        const input = $(id);
        const display = $(id + 'Display');
        input.addEventListener('input', () => {
            state[key] = parseFloat(input.value);
            display.textContent = format(state[key]);
            resetRun();
            refresh();
        });
    }
    bindSlider('bulletMass', 'mg', (v) => `${v} g`);
    bindSlider('blockMass', 'M', (v) => `${v.toFixed(1)} kg`);
    bindSlider('bulletSpeed', 'v', (v) => `${v} m/s`);
    bindSlider('stringLength', 'L', (v) => `${v.toFixed(1)} m`);

    $('gravity').addEventListener('change', (e) => {
        state.g = parseFloat(e.target.value);
        resetRun();
        refresh();
    });

    $('mysteryMode').addEventListener('change', (e) => {
        state.mystery = e.target.checked;
        if (state.mystery) {
            let v;
            do { v = 100 + 10 * Math.floor(Math.random() * 31); } while (v === state.v);
            state.hiddenV = v;
            $('speedGroup').hidden = true;
            $('guessGroup').hidden = false;
            $('guessInput').value = '';
            state.guess = null;
            resetRun();
        } else {
            // Reveal the answer on the slider.
            state.v = state.hiddenV;
            $('bulletSpeed').value = state.v;
            $('bulletSpeedDisplay').textContent = `${state.v} m/s`;
            $('speedGroup').hidden = false;
            $('guessGroup').hidden = true;
        }
        showGuess();
        refresh();
    });

    $('slowMotion').addEventListener('change', (e) => { state.slow = e.target.checked; });
    $('showGraphs').addEventListener('change', (e) => {
        state.showGraphs = e.target.checked;
        $('telemetryStrip').classList.toggle('is-hidden', !state.showGraphs);
        drawGraphs();
    });

    startBtn.addEventListener('click', fire);
    $('resetBtn').addEventListener('click', () => { resetRun(); refresh(); });

    // Mystery mode: check the student's calculated speed.
    $('checkBtn').addEventListener('click', () => {
        const value = parseFloat($('guessInput').value);
        if (!state.peak) state.guess = { key: 'wait' };
        else if (!(value > 0)) state.guess = { key: 'empty' };
        else {
            const err = Math.abs(value - state.hiddenV) / state.hiddenV;
            state.guess = { key: err <= 0.02 ? 'good' : err <= 0.1 ? 'close' : 'bad', value };
        }
        showGuess();
    });
    $('guessInput').addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') $('checkBtn').click();
    });

    function showGuess() {
        const el = $('guessResult');
        const g = state.guess;
        el.className = 'guess-result';
        let text;
        if (!g) {
            text = tr('Fire, read h, then calculate v.', 'أطلق، واقرأ h، ثم احسب v.');
        } else if (g.key === 'wait') {
            text = tr('Fire first and wait for the highest point.', 'أطلق أولًا وانتظر حتى أعلى نقطة.');
        } else if (g.key === 'empty') {
            text = tr('Type your answer in m/s.', 'اكتب إجابتك بوحدة m/s.');
        } else if (g.key === 'good') {
            el.classList.add('is-good');
            text = tr(`Correct! The bullet speed is ${state.hiddenV} m/s.`, `إجابة صحيحة! سرعة الرصاصة ${state.hiddenV} m/s.`);
        } else if (g.key === 'close') {
            el.classList.add('is-close');
            text = tr('Close. Check your reading of h and your units.', 'قريبة. راجع قراءتك لـ h والوحدات.');
        } else {
            el.classList.add('is-bad');
            text = tr('Not quite. Use v = (m + M)√(2gh) / m with m in kg and h in m.', 'ليست صحيحة. استخدم v = (m + M)√(2gh) / m مع m بالكيلوغرام و h بالمتر.');
        }
        el.setAttribute('data-i18n-skip', '');
        el.textContent = text;
    }

    // ---------------- Readouts ----------------
    const energy = (j) => `${j >= 100 ? j.toFixed(1) : j >= 1 ? j.toFixed(2) : j.toFixed(3)} J`;

    function setText(id, text) {
        const el = $(id);
        if (el.dataset.en !== text) {
            el.dataset.en = text;
            el.textContent = text;
        }
    }

    function stageText() {
        if (state.phase === 'ready') return 'Ready to fire';
        if (state.phase === 'flying') return 'Bullet in flight';
        if (state.stopped) return 'Hit the safety stop';
        if (!state.peak) return 'Swinging up';
        return 'Highest point reached';
    }

    function refresh() {
        const hit = state.phase === 'swinging';
        const hide = state.mystery;
        const mm = m();
        const V = speedAfter();
        const keB = 0.5 * mm * bulletV() ** 2;
        const keA = 0.5 * (mm + state.M) * V * V;

        setText('pBeforeStat', hide ? 'Hidden' : `${(mm * bulletV()).toFixed(3)} kg·m/s`);
        setText('pAfterStat', !hit ? '—' : hide ? 'Hidden' : `${((mm + state.M) * V).toFixed(3)} kg·m/s`);
        setText('keBeforeStat', hide ? 'Hidden' : energy(keB));
        setText('keAfterStat', !hit ? '—' : hide ? 'Hidden' : energy(keA));
        setText('lostStat', !hit ? '—' : `${((100 * state.M) / (mm + state.M)).toFixed(1)} %`);
        setText('vAfterStat', !hit ? '—' : hide ? 'Hidden' : `${V.toFixed(3)} m/s`);
        if (state.peak) {
            setText('heightStat', `${(state.peak.h * 100).toFixed(2)} cm`);
            setText('angleStat', `${(state.peak.theta * 180 / Math.PI).toFixed(1)}°`);
            const vCalc = ((mm + state.M) / mm) * Math.sqrt(2 * state.g * state.peak.h);
            setText('calcStat', hide ? 'Hidden' : `${vCalc.toFixed(1)} m/s`);
        } else {
            setText('heightStat', '—');
            setText('angleStat', '—');
            setText('calcStat', '—');
        }
        setText('stageStat', stageText());
        drawGraphs();
    }

    // ---------------- Drawing ----------------
    // Two layouts: wide (energy panels on the left) and narrow/phone (panels under the apparatus).
    const LAYOUTS = {
        wide:   { W: 790, H: 520, pivX: 505, a: [0, 0], b: [0, 0], status: [336, 470, 430] },
        narrow: { W: 640, H: 632, pivX: 380, a: [0, 404], b: [310, 36], status: [20, 592, 600] },
    };
    let layout = LAYOUTS.wide;
    let W = layout.W;
    let H = layout.H;
    const PIV = { x: layout.pivX, y: 58 };
    const ROD_GAP = 24;
    let dpr = 1;
    let fit = 1;
    let offX = 0;
    let offY = 0;

    const lengthPx = () => 150 + ((state.L - 0.5) / 1.5) * 85;
    const blockSize = () => ({ w: 66 + 10 * state.M, h: 40 + 4 * state.M });
    function blockCentre(th) {
        const l = lengthPx();
        return { x: PIV.x + l * Math.sin(th), y: PIV.y + l * Math.cos(th) };
    }
    const GUN_MUZZLE_X = 178;

    function resize() {
        const wrap = canvas.parentElement;
        dpr = window.devicePixelRatio || 1;
        const w = wrap.clientWidth;
        const h = wrap.clientHeight;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        const wide = Math.min(w / LAYOUTS.wide.W, h / LAYOUTS.wide.H);
        const narrow = Math.min(w / LAYOUTS.narrow.W, h / LAYOUTS.narrow.H);
        layout = narrow > wide * 1.05 ? LAYOUTS.narrow : LAYOUTS.wide;
        W = layout.W;
        H = layout.H;
        PIV.x = layout.pivX;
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

    function drawSupport() {
        ctx.fillStyle = '#1B2363';
        roundRect(PIV.x - 110, PIV.y - 22, 220, 14, 4);
        ctx.fill();
        ctx.fillStyle = '#3A4596';
        ctx.fillRect(PIV.x - 110, PIV.y - 10, 220, 4);
        [-ROD_GAP, ROD_GAP].forEach((dx) => {
            ctx.fillStyle = '#C7CDFF';
            ctx.beginPath();
            ctx.arc(PIV.x + dx, PIV.y, 4, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    function drawProtractor() {
        const r = 70;
        ctx.strokeStyle = 'rgba(199, 205, 255, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(PIV.x, PIV.y, r, Math.PI / 2 - Math.PI / 2, Math.PI / 2, false);
        ctx.stroke();
        ctx.font = '500 9px "Geist Mono", monospace';
        ctx.fillStyle = 'rgba(199, 205, 255, 0.6)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let d = 0; d <= 90; d += 10) {
            const a = (d * Math.PI) / 180;
            const sx = Math.sin(a);
            const cy = Math.cos(a);
            const inner = d % 30 === 0 ? r - 8 : r - 4;
            ctx.beginPath();
            ctx.moveTo(PIV.x + inner * sx, PIV.y + inner * cy);
            ctx.lineTo(PIV.x + r * sx, PIV.y + r * cy);
            ctx.stroke();
            if (d % 30 === 0 && d > 0) ctx.fillText(`${d}°`, PIV.x + (r + 13) * sx, PIV.y + (r + 11) * cy);
        }
        // Safety stop
        ctx.strokeStyle = '#FF8A8A';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(PIV.x, PIV.y, r, Math.PI / 2 - STOP - 0.03, Math.PI / 2 - STOP + 0.03);
        ctx.stroke();
        ctx.lineCap = 'butt';
        ctx.lineWidth = 1;
        // Max pointer (pushed by the swing, stays at the highest angle)
        if (state.maxTheta > 0.002) {
            const a = state.maxTheta;
            ctx.strokeStyle = '#FFB86B';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(PIV.x + (r - 12) * Math.sin(a), PIV.y + (r - 12) * Math.cos(a));
            ctx.lineTo(PIV.x + (r + 4) * Math.sin(a), PIV.y + (r + 4) * Math.cos(a));
            ctx.stroke();
        }
    }

    function drawBlock(c, ghost) {
        const { w, h } = blockSize();
        const x = c.x - w / 2;
        const y = c.y - h / 2;
        if (ghost) {
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
            ctx.lineWidth = 1;
            ctx.strokeRect(x, y, w, h);
            ctx.setLineDash([]);
            return;
        }
        // Strings (parallel, so the block stays level)
        ctx.strokeStyle = 'rgba(220, 226, 255, 0.85)';
        ctx.lineWidth = 1.4;
        [-ROD_GAP, ROD_GAP].forEach((dx) => {
            ctx.beginPath();
            ctx.moveTo(PIV.x + dx, PIV.y);
            ctx.lineTo(c.x + dx, y);
            ctx.stroke();
        });
        // Wood
        const grad = ctx.createLinearGradient(x, y, x, y + h);
        grad.addColorStop(0, '#C98E55');
        grad.addColorStop(1, '#8F5D30');
        ctx.fillStyle = grad;
        roundRect(x, y, w, h, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 220, 170, 0.35)';
        ctx.lineWidth = 1;
        for (let i = 1; i < 4; i++) {
            const gy = y + (h * i) / 4;
            ctx.beginPath();
            ctx.moveTo(x + 6, gy);
            ctx.bezierCurveTo(x + w * 0.35, gy - 3, x + w * 0.65, gy + 3, x + w - 6, gy);
            ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(255, 226, 190, 0.6)';
        roundRect(x, y, w, h, 4);
        ctx.stroke();
        // Embedded bullet
        if (state.phase === 'swinging') {
            ctx.fillStyle = '#3B2414';
            ctx.beginPath();
            ctx.arc(x + 4, c.y, 3.5, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.font = '600 11px "Geist Mono", monospace';
        ctx.fillStyle = 'rgba(255, 250, 240, 0.95)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${state.M.toFixed(1)} kg`, c.x, c.y);
        // Impact flash
        if (flash > 0) {
            const g = ctx.createRadialGradient(x, c.y, 1, x, c.y, 34);
            g.addColorStop(0, `rgba(255, 236, 180, ${flash})`);
            g.addColorStop(1, 'rgba(255, 180, 90, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(x, c.y, 34, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function drawHeightMarker() {
        if (!state.peak) return;
        const rest = blockCentre(0);
        const top = blockCentre(state.peak.theta);
        const x = Math.max(rest.x, top.x) + blockSize().w / 2 + 26;
        ctx.strokeStyle = 'rgba(255, 184, 107, 0.7)';
        ctx.setLineDash([3, 4]);
        ctx.lineWidth = 1;
        [rest.y, top.y].forEach((y) => {
            ctx.beginPath();
            ctx.moveTo(Math.min(rest.x, top.x) - 10, y);
            ctx.lineTo(x + 6, y);
            ctx.stroke();
        });
        ctx.setLineDash([]);
        ctx.strokeStyle = '#FFB86B';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x, rest.y);
        ctx.lineTo(x, top.y);
        ctx.stroke();
        [rest.y, top.y].forEach((y) => {
            ctx.beginPath();
            ctx.moveTo(x - 5, y);
            ctx.lineTo(x + 5, y);
            ctx.stroke();
        });
        ctx.font = '600 12px "Geist Mono", monospace';
        ctx.fillStyle = '#FFB86B';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`h = ${(state.peak.h * 100).toFixed(2)} cm`, x + 9, (rest.y + top.y) / 2);
    }

    function drawGun() {
        const y = blockCentre(0).y;
        // Stand
        ctx.fillStyle = '#1B2363';
        ctx.fillRect(84, y + 14, 8, 360 - y - 14);
        roundRect(54, 360, 68, 8, 3);
        ctx.fill();
        // Body and barrel
        ctx.fillStyle = '#4A55A8';
        roundRect(40, y - 14, 70, 28, 6);
        ctx.fill();
        ctx.fillStyle = '#6E7BFF';
        roundRect(106, y - 6, GUN_MUZZLE_X - 106, 12, 3);
        ctx.fill();
        ctx.fillStyle = '#2B3380';
        ctx.fillRect(GUN_MUZZLE_X - 6, y - 7, 6, 14);
        ctx.font = '600 10px Inter, sans-serif';
        ctx.fillStyle = 'rgba(220, 226, 255, 0.75)';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(`m = ${state.mg} g`, 44, y - 22);
        if (muzzle > 0) {
            const g = ctx.createRadialGradient(GUN_MUZZLE_X + 6, y, 1, GUN_MUZZLE_X + 6, y, 26);
            g.addColorStop(0, `rgba(255, 240, 200, ${muzzle})`);
            g.addColorStop(1, 'rgba(255, 170, 80, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(GUN_MUZZLE_X + 6, y, 26, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function drawBullet() {
        const y = blockCentre(0).y;
        const endX = blockCentre(0).x - blockSize().w / 2;
        let x = null;
        if (state.phase === 'ready') x = GUN_MUZZLE_X - 16;
        else if (state.phase === 'flying') x = GUN_MUZZLE_X + (endX - GUN_MUZZLE_X - 4) * (state.flightT / FLIGHT_TIME);
        if (x === null) return;
        if (state.phase === 'flying') {
            const trail = ctx.createLinearGradient(x - 70, y, x, y);
            trail.addColorStop(0, 'rgba(255, 220, 160, 0)');
            trail.addColorStop(1, 'rgba(255, 220, 160, 0.7)');
            ctx.strokeStyle = trail;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(Math.max(GUN_MUZZLE_X, x - 70), y);
            ctx.lineTo(x, y);
            ctx.stroke();
            ctx.font = '600 11px "Geist Mono", monospace';
            ctx.fillStyle = '#FFFFFF';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'alphabetic';
            ctx.fillText(state.mystery ? 'v = ?' : `v = ${bulletV()} m/s`, x, y - 12);
        }
        ctx.fillStyle = '#E8C27A';
        roundRect(x - 7, y - 2.5, 12, 5, 2.5);
        ctx.fill();
        ctx.fillStyle = '#FFE3A8';
        ctx.beginPath();
        ctx.arc(x + 5, y, 2.5, -Math.PI / 2, Math.PI / 2);
        ctx.fill();
    }

    function drawChips(dt) {
        chips.forEach((c) => {
            ctx.fillStyle = `rgba(214, 160, 105, ${c.life})`;
            ctx.fillRect(c.x, c.y, 3, 2);
        });
    }

    function panel(x, y, w, h, title) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        ctx.lineWidth = 1;
        roundRect(x, y, w, h, 12);
        ctx.fill();
        ctx.stroke();
        ctx.font = '500 9.5px "Geist Mono", monospace';
        ctx.fillStyle = 'rgba(220, 226, 255, 0.6)';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(title, x + 12, y + 18);
    }

    function bar(x, y, w, label, value, max, colour, hidden) {
        ctx.font = '500 10.5px Inter, sans-serif';
        ctx.fillStyle = 'rgba(220, 226, 255, 0.85)';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x, y);
        const bx = x + 78;
        const bw = w - 78 - 62;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        roundRect(bx, y - 5, bw, 10, 5);
        ctx.fill();
        if (value !== null && max > 0) {
            ctx.fillStyle = colour;
            roundRect(bx, y - 5, Math.max(4, (bw * Math.min(value, max)) / max), 10, 5);
            ctx.fill();
        }
        ctx.font = '600 10.5px "Geist Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(value === null ? '—' : hidden ? '?' : energy(value), x + w, y);
    }

    function drawPanels() {
        const mm = m();
        const V = speedAfter();
        const keB = 0.5 * mm * bulletV() ** 2;
        const keA = 0.5 * (mm + state.M) * V * V;
        const hit = state.phase === 'swinging';
        const hide = state.mystery;

        // 1. Energy in the collision
        ctx.save();
        ctx.translate(layout.a[0], layout.a[1]);
        panel(20, 16, 290, 128, tr('ENERGY IN THE COLLISION', 'الطاقة في التصادم'));
        bar(32, 52, 266, tr('Before', 'قبل'), keB, keB, '#8E9BFF', hide);
        bar(32, 76, 266, tr('After', 'بعد'), hit ? keA : null, keB, '#51CF66', hide);
        bar(32, 100, 266, tr('Lost as heat', 'تحوّل إلى حرارة'), hit ? keB - keA : null, keB, '#FF8A8A', hide);
        ctx.font = '500 10px "Geist Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(220, 226, 255, 0.6)';
        const pB = mm * bulletV();
        const pA = (mm + state.M) * V;
        const pText = hide ? 'p = mv = (m + M)V' : `p: ${pB.toFixed(2)} → ${hit ? pA.toFixed(2) : '—'} kg·m/s`;
        ctx.fillText(pText, 32, 128);
        ctx.restore();

        // 2. Energy during the swing (live)
        const hNow = heightOf(state.theta);
        const pe = (mm + state.M) * state.g * Math.min(hNow, 2 * state.L);
        const ke = hit ? Math.max(0, keA - pe) : null;
        ctx.save();
        ctx.translate(layout.b[0], layout.b[1]);
        panel(20, 384, 290, 124, tr('ENERGY IN THE SWING', 'الطاقة أثناء التأرجح'));
        bar(32, 420, 266, tr('Kinetic', 'حركية'), ke, keA, '#51CF66', hide);
        bar(32, 444, 266, tr('Potential', 'وضع'), hit ? pe : null, keA, '#FFB86B', hide);
        bar(32, 468, 266, tr('Total', 'الكلية'), hit ? keA : null, keA, '#8E9BFF', hide);
        ctx.font = '500 10px "Geist Mono", monospace';
        ctx.fillStyle = 'rgba(220, 226, 255, 0.6)';
        ctx.textAlign = 'left';
        ctx.fillText('KE + mgh = const', 32, 494);
        ctx.restore();

        // 3. Status line
        let title;
        let colour = '#FFFFFF';
        if (state.phase === 'ready') title = tr('Press Fire to shoot the bullet into the block.', 'اضغط «إطلاق» لإطلاق الرصاصة نحو القطعة الخشبية.');
        else if (state.phase === 'flying') title = tr('Bullet in flight (slowed down: it really takes milliseconds)', 'الرصاصة في الهواء (بالحركة البطيئة: تستغرق فعليًا أجزاء من الثانية)');
        else if (state.stopped) { title = tr('Too fast: the block hit the safety stop at 75°, so h cannot be measured. Use a heavier block or a slower bullet.', 'سريعة جدًا: اصطدمت القطعة بالمصدّ عند 75° فلا يمكن قياس h. استخدم قطعة أثقل أو رصاصة أبطأ.'); colour = '#FFB3B3'; }
        else if (!state.peak) title = tr('The block and bullet swing up together…', 'تتأرجح القطعة والرصاصة معًا إلى الأعلى…');
        else {
            title = tr(`Highest point: h = ${(state.peak.h * 100).toFixed(2)} cm, θ = ${(state.peak.theta * 180 / Math.PI).toFixed(1)}°`,
                `أعلى نقطة: h = ${(state.peak.h * 100).toFixed(2)} cm، θ = ${(state.peak.theta * 180 / Math.PI).toFixed(1)}°`);
            colour = '#FFB86B';
        }
        ctx.font = '600 12px Inter, sans-serif';
        ctx.fillStyle = colour;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        const [sx, sy, sw] = layout.status;
        wrapText(title, sx, sy, sw, 16);
        if (state.slow && state.phase === 'swinging') {
            ctx.font = '500 10px "Geist Mono", monospace';
            ctx.fillStyle = 'rgba(220, 226, 255, 0.6)';
            ctx.fillText(tr('SLOW MOTION ×0.25', 'حركة بطيئة ×0.25'), sx, sy + 30);
        }
    }

    function wrapText(text, x, y, maxW, lineH) {
        const words = text.split(' ');
        let line = '';
        const lines = [];
        words.forEach((w) => {
            const test = line ? `${line} ${w}` : w;
            if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
        });
        lines.push(line);
        lines.slice(0, 2).forEach((l, i) => ctx.fillText(l, x, y + i * lineH));
    }

    function draw() {
        const w = canvas.width / dpr;
        const h = canvas.height / dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#0B1038';
        ctx.fillRect(0, 0, w, h);
        ctx.save();
        ctx.translate(offX, offY);
        ctx.scale(fit, fit);

        drawSupport();
        drawProtractor();
        if (state.phase === 'swinging') drawBlock(blockCentre(0), true);
        if (state.peak) drawBlock(blockCentre(state.peak.theta), true);
        drawHeightMarker();
        drawGun();
        drawBullet();
        drawBlock(blockCentre(state.theta), false);
        drawChips();
        drawPanels();
        ctx.restore();
    }

    // ---------------- Graphs ----------------
    function drawGraphs() {
        if (!state.showGraphs || !window.Telemetry) return;
        const thMax = Math.max(5, Math.min(Math.acos(Math.max(-1, 1 - theoryH() / state.L)), STOP) * 180 / Math.PI * 1.15);
        Telemetry.plot($('angleGraph'), angleHist, { color: '#3B4CF0', min: -thMax, max: thMax, capacity: MAX_SAMPLES });
        const hMax = Math.max(1, Math.min(theoryH(), heightOf(STOP)) * 100 * 1.15);
        Telemetry.plot($('heightGraph'), heightHist, { color: '#E8590C', min: 0, max: hMax, capacity: MAX_SAMPLES });
    }

    // ---------------- Main loop ----------------
    function frame(now) {
        const realDt = lastFrame ? Math.min((now - lastFrame) / 1000, 0.1) : 0.016;
        lastFrame = now;

        if (state.phase === 'flying') {
            state.flightT += realDt;
            if (state.flightT >= FLIGHT_TIME) impact();
        } else if (state.phase === 'swinging') {
            // Advance in graph-sample-sized pieces so the curves stay smooth at any frame rate.
            let simLeft = realDt * (state.slow ? 0.25 : 1);
            while (simLeft > 1e-9) {
                const piece = Math.min(simLeft, SAMPLE_DT - sampleClock);
                stepSwing(piece);
                simLeft -= piece;
                sampleClock += piece;
                if (sampleClock < SAMPLE_DT - 1e-9) break;
                sampleClock = 0;
                angleHist.push((state.theta * 180) / Math.PI);
                heightHist.push(heightOf(state.theta) * 100);
                if (angleHist.length > MAX_SAMPLES) { angleHist.shift(); heightHist.shift(); }
            }
            drawGraphs();
        }

        chips.forEach((c) => {
            c.vy += 500 * realDt;
            c.x += c.vx * realDt;
            c.y += c.vy * realDt;
            c.life -= realDt * 1.2;
        });
        chips = chips.filter((c) => c.life > 0);
        flash = Math.max(0, flash - realDt * 3);
        muzzle = Math.max(0, muzzle - realDt * 4);

        draw();
        requestAnimationFrame(frame);
    }

    window.addEventListener('resize', resize);
    if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas.parentElement);
    const langBtn = $('langToggle');
    if (langBtn) langBtn.addEventListener('click', () => setTimeout(showGuess, 0));
    const modeBtn = $('modeToggle');
    if (modeBtn) modeBtn.addEventListener('click', () => setTimeout(drawGraphs, 0));

    resize();
    showGuess();
    refresh();
    requestAnimationFrame(frame);
})();
