/* =========================================================
   VX Simulator — Work, energy and power
   Part 1  A person pulls a crate with a rope at angle θ over a distance d,
           then lets go and the crate slides to a stop.
   Part 2  A compressed spring pushes the crate, which then slides to a stop.
   The motion is solved exactly (constant acceleration while pulling, and
   x(t) = s_eq(1 − cos ωt) while the spring pushes against constant
   friction), so W_F + W_f = ½mv² holds at every instant and frame rate.
   ========================================================= */
(function () {
    const G = 9.81;
    const FLOORS = {
        ice: { mu: 0.05, en: 'Ice', ar: 'جليد' },
        wood: { mu: 0.2, en: 'Wooden floor', ar: 'أرضية خشبية' },
        concrete: { mu: 0.4, en: 'Concrete', ar: 'خرسانة' },
        carpet: { mu: 0.6, en: 'Carpet', ar: 'سجّاد' },
    };
    const STATIC_EXTRA = 0.1;      // μs = μk + 0.1
    const SPRING_L0 = 1.0;         // natural length of the spring, m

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
        mode: 'pull',
        F: 100,
        angle: 30,
        d: 5,
        k: 800,
        x0: 0.3,
        m: 20,
        floor: 'wood',
        arrows: true,
        slow: false,
        graphs: true,
        t: 0,
        running: false,
        guess: null,
        checked: false,
    };
    let plan = null;

    // ---------------- The motion, solved exactly ----------------
    function makePlan() {
        const mu = FLOORS[st.floor].mu;
        const muS = mu + STATIC_EXTRA;
        const m = st.m;
        const slideB = mu * G;                          // deceleration once the force stops
        const p = { mu, muS, slideB, lifted: false };
        if (st.mode === 'pull') {
            const th = (st.angle * Math.PI) / 180;
            p.Fx = st.F * Math.cos(th);
            p.Fy = st.F * Math.sin(th);
            p.N = Math.max(0, m * G - p.Fy);
            p.lifted = p.Fy >= m * G;
            p.f = mu * p.N;                             // kinetic friction while pulling
            p.stuck = p.Fx <= muS * p.N;
            p.a = (p.Fx - p.f) / m;
            p.t1 = p.stuck ? 0 : Math.sqrt((2 * st.d) / p.a);
            p.v1 = p.stuck ? 0 : p.a * p.t1;
            p.s1 = p.stuck ? 0 : st.d;
        } else {
            p.f = mu * m * G;
            p.N = m * G;
            p.stuck = st.k * st.x0 <= muS * m * G;
            p.w = Math.sqrt(st.k / m);
            p.seq = st.x0 - p.f / st.k;                 // where spring force = friction
            if (p.stuck) {
                p.t1 = 0; p.v1 = 0; p.s1 = 0; p.leaves = false;
            } else if (st.x0 <= 2 * p.seq) {
                p.leaves = true;
                p.t1 = Math.acos(1 - st.x0 / p.seq) / p.w;
                p.v1 = p.seq * p.w * Math.sin(p.w * p.t1);
                p.s1 = st.x0;
            } else {                                    // stops while still touching the spring
                p.leaves = false;
                p.t1 = Math.PI / p.w;
                p.v1 = 0;
                p.s1 = 2 * p.seq;
            }
        }
        p.t2 = p.v1 > 0 && slideB > 0 ? p.v1 / slideB : 0;
        p.s2 = p.v1 > 0 && slideB > 0 ? (p.v1 * p.v1) / (2 * slideB) : 0;
        p.T = p.t1 + p.t2;
        p.S = p.s1 + p.s2;
        return p;
    }

    // State at time t: position s, speed v, applied force along the motion, friction force.
    function at(t) {
        const p = plan;
        if (p.stuck) return { s: 0, v: 0, Fapp: st.mode === 'pull' ? p.Fx : st.k * st.x0, fr: 0, applying: true };
        if (t <= p.t1) {
            if (st.mode === 'pull') return { s: 0.5 * p.a * t * t, v: p.a * t, Fapp: p.Fx, fr: p.f, applying: true };
            const s = p.seq * (1 - Math.cos(p.w * t));
            return { s, v: p.seq * p.w * Math.sin(p.w * t), Fapp: st.k * Math.max(0, st.x0 - s), fr: p.f, applying: true };
        }
        const tau = Math.min(t - p.t1, p.t2);
        return { s: p.s1 + p.v1 * tau - 0.5 * p.slideB * tau * tau, v: Math.max(0, p.v1 - p.slideB * tau), Fapp: 0, fr: st.m * G * p.mu, applying: false };
    }

    // Work done by each force after moving a distance s.
    function works(s) {
        const p = plan;
        if (st.mode === 'pull') {
            const inPull = Math.min(s, p.s1);
            return { WF: p.Fx * inPull, Wf: -(p.f * inPull + st.m * G * p.mu * Math.max(0, s - p.s1)) };
        }
        const c = Math.min(s, st.x0);
        return { WF: st.k * (st.x0 * c - (c * c) / 2), Wf: -p.f * s };
    }

    // ---------------- Controls ----------------
    function reset() {
        st.t = 0;
        st.running = false;
        st.checked = false;
        plan = makePlan();
        setStartLabel();
        refresh();
    }

    function setStartLabel() {
        startBtn.innerHTML = st.running ? '<i class="fa-solid fa-pause"></i> Pause' : '<i class="fa-solid fa-play"></i> Start';
    }

    function bind(id, key, fmt) {
        $(id).addEventListener('input', (e) => {
            st[key] = parseFloat(e.target.value);
            $(id + 'Display').textContent = fmt(st[key]);
            reset();
        });
    }
    bind('force', 'F', (v) => `${v} N`);
    bind('angle', 'angle', (v) => `${v}°`);
    bind('distance', 'd', (v) => `${v.toFixed(1)} m`);
    bind('springK', 'k', (v) => `${v} N/m`);
    bind('compression', 'x0', (v) => `${v.toFixed(2)} m`);
    bind('mass', 'm', (v) => `${v} kg`);
    $('floor').addEventListener('change', (e) => { st.floor = e.target.value; reset(); });
    $('showArrows').addEventListener('change', (e) => { st.arrows = e.target.checked; });
    $('slowMotion').addEventListener('change', (e) => { st.slow = e.target.checked; });
    $('showGraphs').addEventListener('change', (e) => {
        st.graphs = e.target.checked;
        $('telemetryStrip').classList.toggle('is-hidden', !st.graphs);
        drawGraphs();
    });

    document.querySelectorAll('.btn-mode').forEach((b) => b.addEventListener('click', () => {
        st.mode = b.dataset.mode;
        document.querySelectorAll('.btn-mode').forEach((x) => x.classList.toggle('active', x === b));
        document.querySelectorAll('[data-part]').forEach((el) => { el.hidden = el.dataset.part !== st.mode; });
        $('guessLabel').textContent = st.mode === 'pull'
            ? 'Your predicted speed at the end of the pull (m/s)'
            : 'Your predicted speed when the crate leaves the spring (m/s)';
        st.guess = null;
        showGuess();
        reset();
    }));

    startBtn.addEventListener('click', () => {
        if (!st.running && st.t >= plan.T && !plan.stuck) st.t = 0;       // finished: run again
        if (!st.running && plan.stuck) st.t = 0;
        st.running = !st.running;
        setStartLabel();
        refresh();
    });
    $('resetBtn').addEventListener('click', reset);

    // ---------------- Prediction check ----------------
    const reached = () => plan.stuck || st.t >= plan.t1;
    function check() {
        const v = parseFloat($('guessInput').value);
        if (!Number.isFinite(v)) st.guess = { key: 'empty' };
        else if (!reached()) st.guess = { key: 'wait' };
        else {
            const target = plan.v1;
            const err = target > 0 ? Math.abs(v - target) / target : Math.abs(v);
            st.guess = { key: target === 0 ? (Math.abs(v) < 0.01 ? 'good' : 'bad') : err <= 0.03 ? 'good' : err <= 0.1 ? 'close' : 'bad' };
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
        const pull = st.mode === 'pull';
        let text;
        if (!g) text = tr('Use the work–energy theorem, type your answer, then press Start.', 'استخدم مبرهنة الشغل والطاقة، واكتب إجابتك، ثم اضغط «تشغيل».');
        else if (g.key === 'empty') text = tr('Type your answer in m/s.', 'اكتب إجابتك بوحدة m/s.');
        else if (g.key === 'wait') text = tr('Press Start: your answer is checked when the crate gets there.', 'اضغط «تشغيل»: ستُصحَّح إجابتك عندما يصل الصندوق إلى تلك النقطة.');
        else if (g.key === 'good') {
            el.classList.add('is-good');
            text = plan.stuck ? tr('Correct! Static friction holds the crate, so v = 0.', 'إجابة صحيحة! الاحتكاك السكوني يمسك الصندوق، لذا v = 0.')
                : tr(`Correct! v = ${plan.v1.toFixed(2)} m/s.`, `إجابة صحيحة! v = ${plan.v1.toFixed(2)} m/s.`);
        } else if (g.key === 'close') {
            el.classList.add('is-close');
            text = tr('Close. Check the friction force and your rounding.', 'قريبة. راجع قوة الاحتكاك والتقريب.');
        } else {
            el.classList.add('is-bad');
            text = pull
                ? tr('Not quite. (F cosθ − μN)·d = ½mv², with N = mg − F sinθ.', 'ليست صحيحة. (F cosθ − μN)·d = ½mv²، حيث N = mg − F sinθ.')
                : tr('Not quite. ½kx² − μmg·x = ½mv².', 'ليست صحيحة. ½kx² − μmg·x = ½mv².');
        }
        el.textContent = text;
    }

    // ---------------- Readouts ----------------
    function setText(id, text) {
        const el = $(id);
        if (el.dataset.en !== text) {
            el.dataset.en = text;
            el.textContent = text;
        }
    }
    const J = (x) => `${Math.abs(x) < 0.05 ? '0.0' : x.toFixed(1).replace('-', '−')} J`;

    function stage() {
        if (plan.stuck) return 'Static friction holds the crate';
        if (st.t <= 0 && !st.running) return 'Ready';
        if (st.t >= plan.T) return 'Stopped';
        if (!st.running) return 'Paused';
        if (st.t <= plan.t1) return st.mode === 'pull' ? 'Pulling' : 'Pushed by the spring';
        return 'Sliding to a stop';
    }

    function refresh() {
        const now = at(st.t);
        const w = works(now.s);
        const ke = 0.5 * st.m * now.v * now.v;
        setText('wfStat', J(w.WF));
        setText('wfrStat', J(w.Wf));
        setText('wnetStat', J(w.WF + w.Wf));
        setText('speedStat', `${now.v.toFixed(2)} m/s`);
        setText('keStat', J(ke));
        setText('powerStat', `${(now.applying && !plan.stuck ? now.Fapp * now.v : 0).toFixed(1)} W`);
        const tApp = Math.min(st.t, plan.t1);
        setText('avgPowerStat', tApp > 0.01 && !plan.stuck ? `${(w.WF / tApp).toFixed(1)} W` : '—');
        setText('stageStat', stage());
        drawGraphs();
    }

    // ---------------- Drawing ----------------
    const W = 790;
    const H = 520;
    const PX = 70;              // px per metre
    const FLOOR_Y = 404;
    const X0 = 150;             // screen x of the crate's back at s = 0 (before the camera moves)
    let fit = 1, offX = 0, offY = 0, dpr = 1;
    let cam = 0;

    function resize() {
        const wrap = canvas.parentElement;
        dpr = window.devicePixelRatio || 1;
        const w = wrap.clientWidth;
        const h = wrap.clientHeight;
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
    function arrow(x, y, dx, dy, colour, label, dashed) {
        const len = Math.hypot(dx, dy);
        if (len < 5) return;
        const ux = dx / len, uy = dy / len;
        ctx.strokeStyle = colour;
        ctx.fillStyle = colour;
        ctx.lineWidth = 2.2;
        if (dashed) ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + dx - ux * 7, y + dy - uy * 7);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(x + dx, y + dy);
        ctx.lineTo(x + dx - ux * 10 - uy * 5, y + dy - uy * 10 + ux * 5);
        ctx.lineTo(x + dx - ux * 10 + uy * 5, y + dy - uy * 10 - ux * 5);
        ctx.closePath();
        ctx.fill();
        if (label) text(label, x + dx + ux * 14, y + dy + uy * 14 + 4, { align: 'center', font: '600 11px "Geist Mono", monospace', color: colour });
    }

    const sx = (s) => X0 + s * PX - cam;             // world metres → screen x
    const crateSize = () => ({ w: 72 + st.m * 1.1, h: 56 + st.m * 0.6 });

    function drawFloor() {
        const fl = st.floor;
        const colours = { ice: ['#BFE6FF', '#8CC8EE'], wood: ['#A8743F', '#7A5128'], concrete: ['#8D93A6', '#6B7186'], carpet: ['#8E3B5E', '#6B2846'] };
        const g = ctx.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y + 70);
        g.addColorStop(0, colours[fl][0]);
        g.addColorStop(1, colours[fl][1]);
        ctx.fillStyle = g;
        ctx.fillRect(0, FLOOR_Y, W, 70);
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.15)';
        ctx.lineWidth = 1;
        if (fl === 'wood') {
            for (let x = -(cam % 90); x < W; x += 90) { ctx.beginPath(); ctx.moveTo(x, FLOOR_Y); ctx.lineTo(x, FLOOR_Y + 70); ctx.stroke(); }
            [FLOOR_Y + 23, FLOOR_Y + 46].forEach((y) => { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); });
        } else if (fl === 'ice') {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
            for (let x = -(cam % 120); x < W; x += 120) { ctx.beginPath(); ctx.moveTo(x + 20, FLOOR_Y + 12); ctx.lineTo(x + 50, FLOOR_Y + 8); ctx.stroke(); }
        } else {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
            for (let x = -(cam % 14); x < W; x += 14) for (let y = FLOOR_Y + 6; y < FLOOR_Y + 70; y += 12) ctx.fillRect(x + ((y / 12) % 2) * 6, y, 2, 2);
        }
        // Metre ruler on the floor
        const first = Math.floor(cam / PX) - 3;
        for (let mtr = first; mtr < first + 16; mtr++) {
            const x = sx(mtr);
            if (x < -10 || x > W + 10) continue;
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
            ctx.beginPath();
            ctx.moveTo(x, FLOOR_Y);
            ctx.lineTo(x, FLOOR_Y + 9);
            ctx.stroke();
            text(`${mtr} m`, x, FLOOR_Y + 24, { align: 'center', font: '600 10px "Geist Mono", monospace', color: 'rgba(255, 255, 255, 0.9)' });
        }
        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.fillRect(0, FLOOR_Y, W, 2);
    }

    function drawSpring(x1, x2, y) {
        const coils = 12;
        const len = x2 - x1;
        ctx.strokeStyle = '#C7CDFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x1, y);
        for (let i = 0; i <= coils * 2; i++) ctx.lineTo(x1 + (len * i) / (coils * 2), y + (i === 0 || i === coils * 2 ? 0 : i % 2 ? -12 : 12));
        ctx.stroke();
    }

    function drawPerson(handX, handY, walking, phase, strain) {
        const feetX = handX + 26 + strain * 10;
        const hipY = FLOOR_Y - 48;
        const hipX = feetX - 2 - strain * 4;
        const shX = hipX - 6 - strain * 6;
        const shY = FLOOR_Y - 94;
        ctx.strokeStyle = '#D7DCFF';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        const swing = walking ? Math.sin(phase) * 13 : 0;
        ctx.beginPath();
        ctx.moveTo(hipX, hipY); ctx.lineTo(feetX + swing, FLOOR_Y - 2);
        ctx.moveTo(hipX, hipY); ctx.lineTo(feetX - swing + 6, FLOOR_Y - 2);
        ctx.moveTo(hipX, hipY); ctx.lineTo(shX, shY);
        ctx.moveTo(shX, shY + 4); ctx.lineTo(handX, handY);
        ctx.stroke();
        ctx.lineCap = 'butt';
        ctx.fillStyle = '#D7DCFF';
        ctx.beginPath();
        ctx.arc(shX - 3, shY - 16, 11, 0, Math.PI * 2);
        ctx.fill();
    }

    function drawScene() {
        const now = at(st.t);
        const { w, h } = crateSize();
        cam = Math.max(0, now.s * PX - 300);
        drawFloor();

        // Start line and (pull) finish line with the distance d
        const yMark = FLOOR_Y - h - 26;
        const startX = sx(0);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(startX, FLOOR_Y); ctx.lineTo(startX, yMark - 6); ctx.stroke();
        if (st.mode === 'pull') {
            const endX = sx(st.d);
            ctx.beginPath(); ctx.moveTo(endX, FLOOR_Y); ctx.lineTo(endX, yMark - 6); ctx.stroke();
            ctx.setLineDash([]);
            ctx.strokeStyle = 'rgba(255, 184, 107, 0.8)';
            ctx.beginPath(); ctx.moveTo(startX, yMark); ctx.lineTo(endX, yMark); ctx.stroke();
            text(`d = ${st.d.toFixed(1)} m`, (startX + endX) / 2, yMark - 6, { align: 'center', font: '600 11px "Geist Mono", monospace', color: '#FFB86B' });
        }
        ctx.setLineDash([]);

        // Spring and wall
        const cx0 = sx(now.s);                 // crate back
        const cy = FLOOR_Y - h / 2;
        if (st.mode === 'spring') {
            const wallX = sx(-(SPRING_L0 - st.x0));
            ctx.fillStyle = '#3A4596';
            ctx.fillRect(wallX - 14, FLOOR_Y - 120, 14, 120);
            const end = now.s < st.x0 ? cx0 : sx(st.x0);
            drawSpring(wallX, end, FLOOR_Y - 22);
            ctx.fillStyle = '#C7CDFF';
            ctx.fillRect(end - 3, FLOOR_Y - 36, 4, 28);
        }

        // Crate
        const grad = ctx.createLinearGradient(0, FLOOR_Y - h, 0, FLOOR_Y);
        grad.addColorStop(0, '#C98E55');
        grad.addColorStop(1, '#8F5D30');
        ctx.fillStyle = grad;
        ctx.fillRect(cx0, FLOOR_Y - h, w, h);
        ctx.strokeStyle = 'rgba(255, 226, 190, 0.55)';
        ctx.lineWidth = 2;
        ctx.strokeRect(cx0 + 1, FLOOR_Y - h + 1, w - 2, h - 2);
        ctx.beginPath();
        ctx.moveTo(cx0 + 3, FLOOR_Y - h + 3); ctx.lineTo(cx0 + w - 3, FLOOR_Y - 3);
        ctx.moveTo(cx0 + w - 3, FLOOR_Y - h + 3); ctx.lineTo(cx0 + 3, FLOOR_Y - 3);
        ctx.stroke();
        text(`${st.m} kg`, cx0 + w / 2, FLOOR_Y - 10, { align: 'center', font: '700 12px "Geist Mono", monospace', color: '#FFFFFF' });

        // Rope and person (pull)
        if (st.mode === 'pull') {
            const th = (st.angle * Math.PI) / 180;
            const ax = cx0 + w;
            const ay = FLOOR_Y - h + 8;
            const pulling = now.applying;
            if (pulling) {
                const hx = ax + 92 * Math.cos(th);
                const hy = ay - 92 * Math.sin(th);
                ctx.strokeStyle = '#E8D7B0';
                ctx.lineWidth = 2;
                ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(hx, hy); ctx.stroke();
                drawPerson(hx, hy, st.running && !plan.stuck, st.t * 9, plan.stuck ? 1 : 0.3);
            } else {
                // Let go: the person stays where the pull ended and the rope drops.
                const px = sx(st.d) + w + 92 * Math.cos(th);
                drawPerson(px, FLOOR_Y - 55, false, 0, 0);
                ctx.strokeStyle = '#E8D7B0';
                ctx.lineWidth = 2;
                ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(ax + 20, FLOOR_Y - 4, ax + 40, FLOOR_Y - 1); ctx.stroke();
            }
        }

        // Force arrows (from the crate's centre)
        if (st.arrows) {
            const ccx = cx0 + w / 2;
            const mg = st.m * G;
            const big = Math.max(mg, st.mode === 'pull' ? st.F : st.k * st.x0, 1);
            const sc = 110 / big;
            arrow(ccx + 12, cy, 0, mg * sc, '#FF8A8A', 'mg');
            const N = st.mode === 'pull' ? plan.N : mg;
            if (N > 0.5) arrow(ccx - 12, FLOOR_Y - h, 0, -N * sc, '#C7CDFF', 'N');
            const moving = now.v > 1e-4;
            let fr = 0;
            if (moving) fr = now.fr;
            else if (plan.stuck) fr = st.mode === 'pull' ? plan.Fx : st.k * st.x0;    // static friction balances the push
            if (fr > 0.5) arrow(cx0 + w / 2, FLOOR_Y - 4, -fr * sc, 0, '#FF6B6B', 'f');
            if (now.applying) {
                if (st.mode === 'pull') {
                    const th = (st.angle * Math.PI) / 180;
                    arrow(ccx, cy, st.F * sc * Math.cos(th), -st.F * sc * Math.sin(th), '#FFB86B', 'F');
                    if (st.angle > 0) {
                        arrow(ccx, cy, st.F * sc * Math.cos(th), 0, '#51CF66', 'F cosθ', true);
                        arrow(ccx + st.F * sc * Math.cos(th), cy, 0, -st.F * sc * Math.sin(th), 'rgba(220, 226, 255, 0.6)', 'F sinθ', true);
                    }
                } else if (now.Fapp > 0.5) {
                    arrow(cx0 - 2, cy - 14, now.Fapp * sc, 0, '#51CF66', 'kx');
                }
            }
        }
    }

    function drawPanels() {
        const now = at(st.t);
        const wk = works(now.s);
        const ke = 0.5 * st.m * now.v * now.v;
        const scale = Math.max(works(plan.S).WF, 1);

        // Work bars
        roundRect(20, 16, 350, 136, 12);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        ctx.lineWidth = 1;
        ctx.stroke();
        text(tr('WORK AND ENERGY (J)', 'الشغل والطاقة (J)'), 34, 37, { font: '500 9.5px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.6)' });
        const zero = 200;
        const half = 88;
        const row = (y, label, val, col) => {
            text(label, 34, y + 4, { font: '600 11px "Geist Mono", monospace' });
            ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
            ctx.fillRect(zero - half, y - 5, half * 2, 10);
            const len = (Math.max(-scale, Math.min(scale, val)) / scale) * half;
            ctx.fillStyle = col;
            ctx.fillRect(len >= 0 ? zero : zero + len, y - 5, Math.abs(len), 10);
            text(`${val.toFixed(1)}`, 358, y + 4, { align: 'right', font: '600 11px "Geist Mono", monospace', color: '#FFFFFF' });
        };
        row(58, st.mode === 'pull' ? 'W_F' : 'W_spring', wk.WF, '#51CF66');
        row(80, 'W_f', wk.Wf, '#FF6B6B');
        row(102, 'W_net', wk.WF + wk.Wf, '#8E9BFF');
        row(124, '½mv²', ke, '#FFB86B');
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.beginPath(); ctx.moveTo(zero + 0.5, 48); ctx.lineTo(zero + 0.5, 134); ctx.stroke();
        text(tr('W_net = ½mv²  ✓', 'W_net = ½mv²  ✓'), 34, 146, { font: '500 9.5px "Geist Mono", monospace', color: '#8CE99A' });

        // Speedometer
        const gx = 690, gy = 116, gr = 58;
        roundRect(600, 16, 170, 148, 12);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        ctx.stroke();
        const steps = [2, 5, 10, 20, 30, 40];
        const vMax = steps.find((s) => s >= plan.v1 * 1.1) || 40;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
        ctx.lineWidth = 8;
        ctx.beginPath(); ctx.arc(gx, gy, gr, Math.PI, 2 * Math.PI); ctx.stroke();
        ctx.strokeStyle = '#8E9BFF';
        ctx.beginPath(); ctx.arc(gx, gy, gr, Math.PI, Math.PI + Math.PI * Math.min(1, now.v / vMax)); ctx.stroke();
        ctx.lineWidth = 1;
        for (let i = 0; i <= 4; i++) {
            const a = Math.PI + (Math.PI * i) / 4;
            text(String(+(vMax * i / 4).toFixed(1)), gx + Math.cos(a) * (gr - 18), gy + Math.sin(a) * (gr - 18) + 4, { align: 'center', font: '500 9px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.6)' });
        }
        const na = Math.PI + Math.PI * Math.min(1, now.v / vMax);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + Math.cos(na) * (gr - 6), gy + Math.sin(na) * (gr - 6)); ctx.stroke();
        text(`${now.v.toFixed(2)} m/s`, gx, gy + 22, { align: 'center', font: '700 14px "Geist Mono", monospace', color: '#FFFFFF' });
        const P = now.applying && !plan.stuck ? now.Fapp * now.v : 0;
        text(`P = ${P.toFixed(1)} W`, gx, gy + 40, { align: 'center', font: '500 11px "Geist Mono", monospace', color: '#51CF66' });

        // Status line
        let msg;
        let col = '#FFFFFF';
        const sg = stage();
        if (plan.stuck) {
            msg = st.mode === 'pull'
                ? tr('The crate does not move: F cosθ is not larger than the maximum static friction μsN.', 'لا يتحرك الصندوق: F cosθ ليست أكبر من أقصى احتكاك سكوني μsN.')
                : tr('The spring is too weak to overcome static friction. Compress it more or use a stiffer spring.', 'النابض أضعف من الاحتكاك السكوني. اضغطه أكثر أو استخدم نابضًا أكثر صلابة.');
            col = '#FFB3B3';
        } else if (sg === 'Ready') {
            msg = st.mode === 'pull'
                ? tr('Only F cosθ (green) does work. The weight and the normal force are at 90° to the motion, so they do no work.', 'المركّبة F cosθ (الخضراء) فقط تبذل شغلًا. الوزن والقوة العمودية عموديان على الحركة فلا يبذلان شغلًا.')
                : tr('The compressed spring stores ½kx² of energy. Press Start to release it.', 'يخزّن النابض المضغوط طاقة مقدارها ½kx². اضغط «تشغيل» لإطلاقه.');
        } else if (sg === 'Sliding to a stop') {
            msg = tr('The pushing force has stopped. Friction does negative work and takes away the kinetic energy.', 'توقفت القوة الدافعة. يبذل الاحتكاك شغلًا سالبًا ويستهلك الطاقة الحركية.');
        } else if (sg === 'Stopped') {
            msg = tr('All the work done by the force has been turned into heat by friction: W_F + W_f = 0.', 'تحوّل كل الشغل الذي بذلته القوة إلى حرارة بفعل الاحتكاك: W_F + W_f = 0.');
            col = '#8CE99A';
        } else {
            msg = tr('Net work = change in kinetic energy. Watch the blue and orange bars stay equal.', 'الشغل الكلي = التغيّر في الطاقة الحركية. لاحظ أن الشريطين الأزرق والبرتقالي متساويان دائمًا.');
        }
        if (plan.lifted && st.mode === 'pull' && !plan.stuck) msg = tr('F sinθ is larger than the weight, so the normal force is zero and there is no friction while pulling.', 'المركّبة F sinθ أكبر من الوزن، لذلك تنعدم القوة العمودية ولا يوجد احتكاك أثناء السحب.');
        ctx.font = '600 12px Inter, sans-serif';
        ctx.fillStyle = col;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        const words = msg.split(' ');
        let line = '';
        const lines = [];
        words.forEach((wd) => {
            const test = line ? `${line} ${wd}` : wd;
            if (ctx.measureText(test).width > 740 && line) { lines.push(line); line = wd; } else line = test;
        });
        lines.push(line);
        lines.slice(0, 2).forEach((l, i) => ctx.fillText(l, 24, 494 + i * 16));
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
        ctx.beginPath();
        ctx.rect(0, 0, W, H);
        ctx.clip();
        drawScene();
        // The floor ends above the status line
        ctx.fillStyle = '#0B1038';
        ctx.fillRect(0, FLOOR_Y + 70, W, H - FLOOR_Y - 70);
        drawPanels();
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
            pos: 'rgba(47, 158, 68, ', neg: 'rgba(224, 49, 49, ',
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

    function axes(g, c, box, xMax, yMin, yMax, xUnit, yUnit) {
        g.font = '10px Inter, sans-serif';
        g.lineWidth = 1;
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        [yMin, 0, yMax].forEach((t) => {
            if (t === yMin && yMin === 0 && t !== 0) return;
            const y = Math.round(box.y + box.h - ((t - yMin) / (yMax - yMin)) * box.h) + 0.5;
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
        [0.5, 1].forEach((f) => g.fillText(`${+(xMax * f).toFixed(2)}`, box.x + box.w * f - (f === 1 ? 10 : 0), box.y + box.h + 13));
        g.textAlign = 'right';
        g.fillText(xUnit, box.x + box.w, box.y + box.h + 25);
        g.textAlign = 'left';
        g.fillText(yUnit, box.x + 4, box.y + 8);
    }

    function drawGraphs() {
        if (!st.graphs || !plan) return;
        const now = at(st.t);

        // Force against distance: the shaded areas are the work done.
        {
            const el = $('forceGraph');
            const { g, w, h } = prepare(el);
            if (w > 40 && h > 40) {
                const c = palette(el);
                const box = { x: 34, y: 8, w: w - 44, h: h - 34 };
                const xMax = nice(Math.max(plan.S, st.mode === 'pull' ? st.d : st.x0, 0.1) * 1.05);
                const Fmax = Math.max(st.mode === 'pull' ? plan.Fx : st.k * st.x0, plan.f, st.m * G * plan.mu, 1);
                const yMax = nice(Fmax * 1.1);
                axes(g, c, box, xMax, -yMax, yMax, 'x (m)', 'F (N)');
                const px = (x) => box.x + (x / xMax) * box.w;
                const py = (y) => box.y + box.h - ((y + yMax) / (2 * yMax)) * box.h;
                const appF = (s) => (st.mode === 'pull' ? (s <= plan.s1 ? plan.Fx : 0) : st.k * Math.max(0, st.x0 - s));
                const frF = (s) => (st.mode === 'pull' ? (s <= plan.s1 ? plan.f : st.m * G * plan.mu) : plan.f);
                const n = 160;
                const area = (fn, upto, sgn, colour, alpha) => {
                    g.fillStyle = colour + alpha + ')';
                    g.beginPath();
                    g.moveTo(px(0), py(0));
                    for (let i = 0; i <= n; i++) { const s = (upto * i) / n; g.lineTo(px(s), py(sgn * fn(s))); }
                    g.lineTo(px(upto), py(0));
                    g.closePath();
                    g.fill();
                };
                if (!plan.stuck) {
                    // Whole run, faint
                    area(appF, plan.S, 1, c.pos, 0.12);
                    area(frF, plan.S, -1, c.neg, 0.12);
                    // Done so far, strong
                    if (now.s > 0) {
                        area(appF, now.s, 1, c.pos, 0.55);
                        area(frF, now.s, -1, c.neg, 0.55);
                    }
                    g.fillStyle = '#2F9E44';
                    g.font = '600 10px Inter, sans-serif';
                    g.textAlign = 'left';
                    g.fillText(st.mode === 'pull' ? 'W_F = F cosθ · d' : 'W = ½kx²', px(0) + 6, py(Fmax * 0.5));
                    g.fillStyle = '#E03131';
                    g.fillText('W_f = −f · x', px(0) + 6, py(-plan.f * 0.5) + 4);
                    g.strokeStyle = c.line;
                    g.lineWidth = 1.5;
                    g.beginPath(); g.moveTo(px(now.s), box.y); g.lineTo(px(now.s), box.y + box.h); g.stroke();
                }
            }
        }

        // Power against time
        {
            const el = $('powerGraph');
            const { g, w, h } = prepare(el);
            if (w > 40 && h > 40) {
                const c = palette(el);
                const box = { x: 34, y: 8, w: w - 44, h: h - 34 };
                const T = Math.max(plan.T, 0.5);
                const n = 200;
                let Pmax = 1;
                const P = (t) => { const a = at(t); return a.applying ? a.Fapp * a.v : 0; };
                for (let i = 0; i <= n; i++) Pmax = Math.max(Pmax, P((plan.t1 * i) / n));
                const yMax = nice(Pmax * 1.1);
                axes(g, c, box, nice(T), 0, yMax, 't (s)', 'P (W)');
                const xMax = nice(T);
                if (!plan.stuck && st.t > 0) {
                    g.strokeStyle = c.line;
                    g.lineWidth = 2;
                    g.beginPath();
                    for (let i = 0; i <= n; i++) {
                        const t = (Math.min(st.t, T) * i) / n;
                        const x = box.x + (t / xMax) * box.w;
                        const y = box.y + box.h - (P(t) / yMax) * box.h;
                        if (i) g.lineTo(x, y); else g.moveTo(x, y);
                    }
                    g.stroke();
                }
            }
        }
    }

    // ---------------- Main loop ----------------
    let last = 0;
    let tick = 0;
    function frame(now) {
        const dt = last ? Math.min((now - last) / 1000, 0.25) : 0.016;
        last = now;
        if (st.running && !plan.stuck) {
            const before = st.t;
            st.t = Math.min(plan.T, st.t + dt * (st.slow ? 0.25 : 1));
            // Check a typed prediction as soon as the crate reaches that point.
            if (!st.checked && before < plan.t1 && st.t >= plan.t1) {
                st.checked = true;
                if ($('guessInput').value !== '') check();
            }
            if (st.t >= plan.T) {
                st.running = false;
                setStartLabel();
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

    plan = makePlan();
    resize();
    showGuess();
    refresh();
    requestAnimationFrame(frame);
})();
