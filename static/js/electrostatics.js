/* =========================================================
   VX Simulator — Static electricity lab
   Part 1  Charging by friction: electrons move from one object to the other
           (q_rod + q_cloth = 0), and a charged rod lifts paper pieces.
   Part 2  The electroscope: free electrons in the metal respond to a nearby
           rod (induction), contact (conduction) and grounding.
   Part 3  Coulomb's law: a charged sphere hangs on a thread next to a
           charged sphere on a stand. The thread angle is found by
           integrating the motion; at rest tan φ = F / (mg) exactly.
   One drawn charge sign = 1 nC ≈ 6.24 × 10⁹ electrons.
   ========================================================= */
(function () {
    const K = 8.99e9;
    const ELECTRONS_PER_NC = 6.242e9;
    const G = 9.81;
    const W = 790;
    const H = 520;

    const $ = (id) => document.getElementById(id);
    const canvas = $('canvas');
    const ctx = canvas.getContext('2d');

    window.addEventListener('load', () => {
        setTimeout(() => $('loadingScreen').classList.add('hidden'), 800);
    });

    const isAr = () => window.VXi18n && window.VXi18n.language === 'ar';
    const tr = (en, ar) => (isAr() ? ar : en);
    const nc = (q) => `${q > 0.05 ? '+' : q < -0.05 ? '−' : ''}${Math.abs(q).toFixed(1)} nC`;
    const SUP = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
    function sci(x) {
        if (!(x > 0)) return '0';
        let e = Math.floor(Math.log10(x));
        let m = x / Math.pow(10, e);
        if (m >= 9.995) { m /= 10; e += 1; }
        return `${m.toFixed(2)} × 10${String(e).split('').map((c) => SUP[c]).join('')}`;
    }

    let mode = 'friction';
    let showGraphs = true;
    let particles = [];          // electrons in flight: { path, t, dur }

    // =========================================================
    // Part 1: charging by friction
    // =========================================================
    const ROD_LEN = 300;
    const ROD_H = 20;
    const ROD_REST_Y = 170;
    const TABLE_Y = 384;
    const CLOTH = { x0: 250, x1: 560, top: 330, bottom: 384 };
    const ROD_MIN_Y = CLOTH.top - ROD_H / 2;     // rod resting on the cloth
    const MAX_UNITS = 20;                        // nC that one rubbing pair can separate
    const RUB_PER_UNIT = 32;                     // px of rubbing per 1 nC

    const fr = {
        pair: 'plastic',
        rod: 0,
        cloth: 0,
        pending: 0,
        accum: 0,
        x: 280,
        y: ROD_REST_Y,
        drag: null,
        auto: null,
        hist: [0],
        bits: [],
    };

    function makeBits() {
        fr.bits = [];
        for (let i = 0; i < 8; i++) {
            const hx = 604 + i * 20 + (i % 2) * 4;
            const hy = TABLE_Y - 5 - (i % 3);
            fr.bits.push({ hx, hy, x: hx, y: hy, rot: (i * 37) % 60 - 30, stuck: false, ox: 0, oy: 0 });
        }
    }
    makeBits();

    function resetFriction() {
        fr.rod = 0;
        fr.cloth = 0;
        fr.pending = 0;
        fr.accum = 0;
        fr.x = 280;
        fr.y = ROD_REST_Y;
        fr.auto = null;
        fr.hist = [0];
        makeBits();
    }

    const rodTouchesCloth = (x, y) => y >= ROD_MIN_Y - 0.5 && x + ROD_LEN / 2 > CLOTH.x0 && x - ROD_LEN / 2 < CLOTH.x1;

    function moveRod(nx, ny) {
        nx = Math.max(170, Math.min(640, nx));
        ny = Math.max(70, Math.min(ROD_MIN_Y, ny));
        if (rodTouchesCloth(fr.x, fr.y) && rodTouchesCloth(nx, ny)) {
            fr.accum += Math.abs(nx - fr.x);
            while (fr.accum >= RUB_PER_UNIT) {
                fr.accum -= RUB_PER_UNIT;
                transferElectron();
            }
        }
        fr.x = nx;
        fr.y = ny;
    }

    function transferElectron() {
        if (Math.abs(fr.rod) >= MAX_UNITS) return;
        // Plastic takes electrons from wool; glass gives electrons to silk.
        const clothPt = [Math.max(CLOTH.x0 + 10, Math.min(CLOTH.x1 - 10, fr.x + (Math.random() - 0.5) * 160)), CLOTH.top + 10];
        const rodPt = [fr.x + (Math.random() - 0.5) * (ROD_LEN - 40), fr.y + 4];
        const toRod = fr.pair === 'plastic';
        const from = toRod ? clothPt : rodPt;
        const to = toRod ? rodPt : clothPt;
        const mid = [(from[0] + to[0]) / 2 + (Math.random() - 0.5) * 30, Math.min(from[1], to[1]) - 18];
        // The charge is counted at once; the flying electron only shows where it went.
        if (toRod) { fr.rod -= 1; fr.cloth += 1; } else { fr.rod += 1; fr.cloth -= 1; }
        fr.hist.push(fr.rod);
        particles.push({ path: [from, mid, to], t: 0, dur: 0.45 });
        refresh();
    }

    function updateFriction(dt) {
        // "Rub 5 times": move down onto the cloth, rub back and forth, lift off.
        if (fr.auto) {
            const a = fr.auto;
            a.t += dt;
            const cx = (CLOTH.x0 + CLOTH.x1) / 2;
            if (a.t < 0.45) {
                const k = Math.min(1, dt * 9);
                moveRod(fr.x + (cx - fr.x) * k, fr.y + (ROD_MIN_Y - fr.y) * k);
            } else if (a.t < 0.45 + a.strokes * 0.5) {
                if (fr.y < ROD_MIN_Y) moveRod(fr.x, ROD_MIN_Y);
                moveRod(cx + 85 * Math.sin((2 * Math.PI * (a.t - 0.45)) / 0.5), ROD_MIN_Y);
            } else if (a.t < 0.45 + a.strokes * 0.5 + 0.5) {
                moveRod(fr.x + (cx - fr.x) * Math.min(1, dt * 8), fr.y + (ROD_REST_Y - fr.y) * Math.min(1, dt * 6));
            } else {
                fr.auto = null;
            }
        }
        // Paper pieces: a charged rod attracts them (they are polarised), so they jump up and stick.
        const q = Math.abs(fr.rod);
        fr.bits.forEach((b) => {
            const px = Math.max(fr.x - ROD_LEN / 2 + 6, Math.min(fr.x + ROD_LEN / 2 - 6, b.x));
            const dist = Math.hypot(b.x - px, b.y - (fr.y + ROD_H / 2));
            if (!b.stuck && q >= 1 && dist < 26 + 6 * q) {
                b.stuck = true;
                b.ox = Math.max(-ROD_LEN / 2 + 8, Math.min(ROD_LEN / 2 - 8, b.x - fr.x));
                b.oy = ROD_H / 2 + 3;
            } else if (b.stuck && q < 1) {
                b.stuck = false;
            }
            const tx = b.stuck ? fr.x + b.ox : b.hx;
            const ty = b.stuck ? fr.y + b.oy : b.hy;
            const k = Math.min(1, dt * (b.stuck ? 10 : 7));
            b.x += (tx - b.x) * k;
            b.y += (ty - b.y) * k;
        });
    }

    // =========================================================
    // Part 2: the electroscope
    // =========================================================
    const KNOB = { x: 520, y: 150, r: 26 };
    const PIVOT_Y = 330;          // where the leaves hang from
    const LEAF_LEN = 92;
    const KNOB_SHARE = 0.35;      // part of the net charge that sits on the knob
    const GROUND = { x: 706, y: 470 };

    const es = {
        sign: -1,
        material: 'metal',
        rodQ: -20,
        dist: 20,
        Qe: 0,
        ground: false,
        method: 'neutral',
        knob: 0,
        leaves: 0,
        inContact: false,
        lastD: 0,
        stemAcc: 0,
        groundAcc: 0,
        touch: null,
        hist: [],
        histClock: 0,
    };

    const metal = () => es.material === 'metal';
    const induced = () => (metal() ? -es.rodQ * 0.9 * Math.exp(-es.dist / 6) : 0);
    const leafAngle = () => 52 * (1 - Math.exp(-Math.abs(es.leaves) / 5));     // degrees
    const rodTipX = () => KNOB.x - KNOB.r - es.dist * 7;

    function resetScope() {
        es.rodQ = 20 * es.sign;
        es.dist = 20;
        es.Qe = 0;
        es.ground = false;
        es.method = 'neutral';
        es.knob = 0;
        es.leaves = 0;
        es.inContact = false;
        es.lastD = induced();
        es.stemAcc = 0;
        es.groundAcc = 0;
        es.touch = null;
        es.hist = [];
        syncScopeControls();
    }

    function syncScopeControls() {
        $('rodDist').value = es.dist;
        $('rodDistDisplay').textContent = `${es.dist.toFixed(1)} cm`;
        const g = $('groundBtn');
        g.setAttribute('aria-pressed', String(es.ground));
        g.innerHTML = `<i class="fa-solid fa-plug"></i> ${es.ground ? 'Ground: ON' : 'Ground: OFF'}`;
    }

    function electronPath(path, dur) {
        particles.push({ path, t: 0, dur: dur || 0.6 });
    }

    function conduction() {
        if (Math.abs(es.rodQ) < 0.5) return;
        const dq = 0.4 * es.rodQ;
        es.rodQ -= dq;
        es.Qe += dq;
        es.method = 'conduction';
        const tip = [rodTipX(), KNOB.y];
        const knob = [KNOB.x - KNOB.r * 0.4, KNOB.y];
        const n = Math.min(8, Math.round(Math.abs(dq)));
        for (let i = 0; i < n; i++) {
            const delay = i * 0.06;
            const path = dq < 0 ? [tip, knob] : [knob, tip];       // electrons go to the positive side
            particles.push({ path, t: -delay, dur: 0.35 });
        }
    }

    function updateScope(dt) {
        // Touch animation: move in to the knob, pause, move back.
        if (es.touch) {
            const t = (es.touch.t += dt);
            if (t < 0.5) es.dist = es.touch.from * (1 - t / 0.5);
            else if (t < 0.8) es.dist = 0;
            else if (t < 1.3) es.dist = Math.max(es.touch.from, 4) * ((t - 0.8) / 0.5);
            else { es.dist = Math.max(es.touch.from, 4); es.touch = null; }
            syncScopeControls();
        }
        if (es.dist <= 0.01 && !es.inContact) {
            es.inContact = true;
            conduction();
        } else if (es.dist > 0.5) {
            es.inContact = false;
        }

        const D = induced();
        // Electrons pushed or pulled along the stem by the rod (induction)
        es.stemAcc += D - es.lastD;
        es.lastD = D;
        while (Math.abs(es.stemAcc) >= 1.5) {
            const up = es.stemAcc < 0;   // knob becoming more negative: electrons move up
            electronPath(up ? [[KNOB.x, PIVOT_Y - 6], [KNOB.x, KNOB.y + KNOB.r]] : [[KNOB.x, KNOB.y + KNOB.r], [KNOB.x, PIVOT_Y - 6]], 0.5);
            es.stemAcc += up ? 1.5 : -1.5;
        }

        // Grounding: electrons flow to or from the Earth until the leaves are neutral.
        if (es.ground && metal()) {
            const target = D / (1 - KNOB_SHARE);
            const step = (target - es.Qe) * Math.min(1, dt * 4);
            es.Qe += step;
            es.groundAcc += step;
            while (Math.abs(es.groundAcc) >= 1) {
                const out = es.groundAcc > 0;   // net charge rising: electrons leave to the Earth
                const path = [[KNOB.x + KNOB.r, KNOB.y], [GROUND.x, KNOB.y], [GROUND.x, GROUND.y - 8]];
                electronPath(out ? path : path.slice().reverse(), 0.7);
                es.groundAcc += out ? -1 : 1;
            }
            if (Math.abs(es.Qe) < 0.2 && Math.abs(D) < 0.3) es.method = 'neutral';
        }

        const knobT = metal() ? KNOB_SHARE * es.Qe + D : es.Qe;
        const leavesT = metal() ? (1 - KNOB_SHARE) * es.Qe - D : 0;
        const k = Math.min(1, dt * 6);
        es.knob += (knobT - es.knob) * k;
        es.leaves += (leavesT - es.leaves) * k;

        es.histClock += dt;
        while (es.histClock >= 1 / 20) {
            es.histClock -= 1 / 20;
            es.hist.push(leafAngle());
            if (es.hist.length > 300) es.hist.shift();
        }
    }

    function scopeStage() {
        if (!metal()) return Math.abs(es.Qe) < 0.3 ? 'Insulator: charges cannot move' : 'Insulator: charge stays where it touched';
        if (es.ground) return 'Grounded: electrons flow to or from the Earth';
        if (Math.abs(es.Qe) < 0.3) return Math.abs(induced()) > 0.5 ? 'Charges separated by induction' : 'Neutral';
        if (es.method === 'conduction') return 'Charged by conduction (same sign as the rod)';
        if (es.method === 'induction') return 'Charged by induction (opposite sign to the rod)';
        return 'Charged';
    }

    // =========================================================
    // Part 3: Coulomb's law with a hanging sphere
    // =========================================================
    const L_THREAD = 0.30;        // m
    const R_BALL = 0.012;         // m
    const S = 12;                 // px per cm
    const PIVB = { x: 480, y: 40 };

    const cl = {
        q1: 50,
        q2: 50,
        hiddenQ2: 40,
        unknown: false,
        m: 1.0,                   // g
        d: 6,                     // cm, stand to the thread's vertical line
        th: 0,
        om: 0,
        restT: 0,
        recorded: false,
        points: [],               // [r (m), F (N)] at rest
        touched: 0,
        guess: null,
        showField: true,
    };

    const q2 = () => (cl.unknown ? cl.hiddenQ2 : cl.q2);
    const sepOf = (th) => cl.d / 100 + L_THREAD * Math.sin(th);                   // m
    const forceAt = (th) => (K * cl.q1 * q2() * 1e-18) / Math.max(sepOf(th), 1e-3) ** 2;  // + repels

    function accelC(th, om) {
        return (forceAt(th) * Math.cos(th)) / ((cl.m / 1000) * L_THREAD) - (G / L_THREAD) * Math.sin(th) - 4 * om;
    }

    function stepCoulomb(dt) {
        const h = 0.001;
        let left = dt;
        while (left > 1e-9) {
            const s = Math.min(h, left);
            left -= s;
            const { th, om } = cl;
            const k1t = om, k1w = accelC(th, om);
            const k2t = om + 0.5 * s * k1w, k2w = accelC(th + 0.5 * s * k1t, k2t);
            const k3t = om + 0.5 * s * k2w, k3w = accelC(th + 0.5 * s * k2t, k3t);
            const k4t = om + s * k3w, k4w = accelC(th + s * k3t, k4t);
            cl.th = th + (s / 6) * (k1t + 2 * k2t + 2 * k3t + k4t);
            cl.om = om + (s / 6) * (k1w + 2 * k2w + 2 * k3w + k4w);
            cl.th = Math.max(-1.3, Math.min(1.3, cl.th));
            // The spheres touch: being conductors, they share their charge equally.
            if (sepOf(cl.th) <= 2 * R_BALL) {
                const avg = (cl.q1 + q2()) / 2;
                cl.q1 = avg;
                if (cl.unknown) cl.hiddenQ2 = avg; else cl.q2 = avg;
                cl.th = Math.asin(Math.max(-1, (2 * R_BALL + 0.002 - cl.d / 100) / L_THREAD));
                cl.om = 0;
                cl.touched = 4;
                cl.points = [];
                syncCoulombControls();
                refresh();
            }
        }
        // At rest? Record one point for the graphs.
        if (Math.abs(cl.om) < 0.003 && Math.abs(accelC(cl.th, 0)) < 0.02) {
            cl.restT += dt;
            if (cl.restT > 0.4 && !cl.recorded) {
                cl.recorded = true;
                const r = sepOf(cl.th);
                const F = Math.abs(forceAt(cl.th));
                if (F > 0) {
                    cl.points = cl.points.filter((p) => Math.abs(p[0] - r) > 0.002);
                    cl.points.push([r, F]);
                    if (cl.points.length > 12) cl.points.shift();
                }
                refresh();
            }
        } else {
            cl.restT = 0;
        }
    }

    function coulombChanged(clearPoints) {
        cl.recorded = false;
        cl.restT = 0;
        if (clearPoints) cl.points = [];
        refresh();
    }

    function syncCoulombControls() {
        $('q1').value = Math.round(cl.q1 / 5) * 5;
        $('q1Display').textContent = nc(cl.q1).replace('.0 nC', ' nC');
        $('q2').value = Math.round(cl.q2 / 5) * 5;
        $('q2Display').textContent = nc(cl.q2).replace('.0 nC', ' nC');
    }

    function resetCoulomb() {
        cl.th = 0;
        cl.om = 0;
        cl.touched = 0;
        coulombChanged(true);
    }

    // =========================================================
    // Controls
    // =========================================================
    const GRAPH_TITLES = {
        friction: ['Charge on Each Object', 'q (nC)', 'Rod Charge While Rubbing', 'q(n)'],
        scope: ['Charge Distribution', 'q (nC)', 'Leaf Angle', 'α(t)'],
        coulomb: ['Force vs Distance', 'F(r)', 'Force vs 1/r²', 'F ∝ 1/r²'],
    };

    function setMode(m) {
        mode = m;
        document.querySelectorAll('.btn-mode').forEach((b) => b.classList.toggle('active', b.dataset.mode === m));
        document.querySelectorAll('[data-part]').forEach((el) => { el.hidden = el.dataset.part !== m; });
        particles = [];
        const t = GRAPH_TITLES[m];
        $('g1Title').textContent = t[0];
        $('g1Formula').textContent = t[1];
        $('g2Title').textContent = t[2];
        $('g2Formula').textContent = t[3];
        refresh();
    }
    document.querySelectorAll('.btn-mode').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

    // Part 1
    $('pairSelect').addEventListener('change', (e) => {
        fr.pair = e.target.value;
        particles = [];
        resetFriction();
        refresh();
    });
    $('rubBtn').addEventListener('click', () => { if (!fr.auto) fr.auto = { t: 0, strokes: 5 }; });

    // Part 2
    $('rodSign').addEventListener('change', (e) => {
        es.sign = parseInt(e.target.value, 10);
        es.rodQ = 20 * es.sign;
        refresh();
    });
    $('scopeMaterial').addEventListener('change', (e) => {
        es.material = e.target.value;
        es.Qe = 0;
        es.method = 'neutral';
        es.lastD = induced();
        refresh();
    });
    $('rodDist').addEventListener('input', (e) => {
        es.touch = null;
        es.dist = parseFloat(e.target.value);
        $('rodDistDisplay').textContent = `${es.dist.toFixed(1)} cm`;
    });
    $('touchBtn').addEventListener('click', () => { if (!es.touch) es.touch = { t: 0, from: es.dist }; });
    $('groundBtn').addEventListener('click', () => {
        const wasOn = es.ground;
        es.ground = !es.ground;
        if (wasOn && metal() && Math.abs(es.Qe) > 0.5 && Math.abs(induced()) > 0.5) es.method = 'induction';
        es.groundAcc = 0;
        syncScopeControls();
        refresh();
    });
    $('rechargeBtn').addEventListener('click', () => { es.rodQ = 20 * es.sign; refresh(); });

    // Part 3
    function bindC(id, key, fmt, clear) {
        $(id).addEventListener('input', (e) => {
            cl[key] = parseFloat(e.target.value);
            $(id + 'Display').textContent = fmt(cl[key]);
            coulombChanged(clear);
        });
    }
    const fmtQ = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)} nC`;
    bindC('q1', 'q1', fmtQ, true);
    bindC('q2', 'q2', fmtQ, true);
    bindC('ballMass', 'm', (v) => `${v.toFixed(1)} g`, false);
    bindC('ballDist', 'd', (v) => `${v.toFixed(1)} cm`, false);

    $('unknownQ').addEventListener('change', (e) => {
        cl.unknown = e.target.checked;
        if (cl.unknown) {
            if (Math.abs(cl.q1) < 5) { cl.q1 = 50; syncCoulombControls(); }
            // Same sign as q₁, so the spheres repel and stay apart.
            let q;
            do { q = Math.sign(cl.q1) * (20 + 5 * Math.floor(Math.random() * 9)); } while (q === cl.q2);
            cl.hiddenQ2 = q;
            $('q2Group').hidden = true;
            $('guessGroup').hidden = false;
            $('guessInput').value = '';
            cl.guess = null;
        } else {
            cl.q2 = cl.hiddenQ2;
            syncCoulombControls();
            $('q2Group').hidden = false;
            $('guessGroup').hidden = true;
        }
        showGuess();
        coulombChanged(true);
    });
    $('showField').addEventListener('change', (e) => { cl.showField = e.target.checked; });

    $('checkBtn').addEventListener('click', () => {
        const v = parseFloat($('guessInput').value);
        if (!cl.recorded) cl.guess = { key: 'wait' };
        else if (!Number.isFinite(v)) cl.guess = { key: 'empty' };
        else {
            const err = Math.abs(v - cl.hiddenQ2) / Math.abs(cl.hiddenQ2);
            const signErr = Math.abs(-v - cl.hiddenQ2) / Math.abs(cl.hiddenQ2) <= 0.03;
            cl.guess = { key: err <= 0.03 ? 'good' : signErr ? 'sign' : err <= 0.12 ? 'close' : 'bad' };
        }
        showGuess();
    });
    $('guessInput').addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') $('checkBtn').click();
    });

    function showGuess() {
        const el = $('guessResult');
        const g = cl.guess;
        el.className = 'guess-result';
        el.setAttribute('data-i18n-skip', '');
        let text;
        if (!g) text = tr('Wait until the sphere is at rest, read φ and r, then calculate q₂.', 'انتظر حتى تسكن الكرة، واقرأ φ و r، ثم احسب q₂.');
        else if (g.key === 'wait') text = tr('Wait until the sphere is at rest first.', 'انتظر حتى تسكن الكرة أولًا.');
        else if (g.key === 'empty') text = tr('Type your answer in nC.', 'اكتب إجابتك بوحدة nC.');
        else if (g.key === 'good') { el.classList.add('is-good'); text = tr(`Correct! q₂ = ${nc(cl.hiddenQ2)}.`, `إجابة صحيحة! q₂ = ${nc(cl.hiddenQ2)}.`); }
        else if (g.key === 'sign') { el.classList.add('is-close'); text = tr('Right size, wrong sign. Do the spheres attract or repel?', 'المقدار صحيح والإشارة خاطئة. هل تتجاذب الكرتان أم تتنافران؟'); }
        else if (g.key === 'close') { el.classList.add('is-close'); text = tr('Close. Use r in metres and q₁ in coulombs (1 nC = 10⁻⁹ C).', 'قريبة. استخدم r بالمتر و q₁ بالكولوم (1 nC = 10⁻⁹ C).'); }
        else { el.classList.add('is-bad'); text = tr('Not quite. F = mg tanφ, then q₂ = F r² / (k q₁).', 'ليست صحيحة. F = mg tanφ، ثم q₂ = F r² / (k q₁).'); }
        el.textContent = text;
    }

    $('showGraphs').addEventListener('change', (e) => {
        showGraphs = e.target.checked;
        $('telemetryStrip').classList.toggle('is-hidden', !showGraphs);
        drawGraphs();
    });

    $('resetBtn').addEventListener('click', () => {
        particles = [];
        if (mode === 'friction') resetFriction();
        else if (mode === 'scope') resetScope();
        else resetCoulomb();
        refresh();
    });

    // ---------------- Dragging on the canvas ----------------
    let fit = 1;
    let offX = 0;
    let offY = 0;
    let dpr = 1;
    let drag = null;

    function toDesign(e) {
        const rect = canvas.getBoundingClientRect();
        return { x: (e.clientX - rect.left - offX) / fit, y: (e.clientY - rect.top - offY) / fit };
    }

    function hit(p) {
        if (mode === 'friction') {
            return Math.abs(p.x - fr.x) <= ROD_LEN / 2 + 8 && Math.abs(p.y - fr.y) <= ROD_H + 14 ? 'rod' : null;
        }
        if (mode === 'scope') {
            const tip = rodTipX();
            return p.x >= tip - 240 && p.x <= tip + 8 && Math.abs(p.y - KNOB.y) <= ROD_H + 14 ? 'rod' : null;
        }
        const a = sphereA();
        return Math.hypot(p.x - a.x, p.y - a.y) <= 26 ? 'sphere' : null;
    }

    canvas.addEventListener('pointerdown', (e) => {
        const p = toDesign(e);
        const what = hit(p);
        if (!what) return;
        drag = { what, sx: p.x, sy: p.y, ox: fr.x, oy: fr.y, od: mode === 'scope' ? es.dist : cl.d };
        if (mode === 'friction') fr.auto = null;
        if (mode === 'scope') es.touch = null;
        canvas.setPointerCapture(e.pointerId);
        canvas.style.cursor = 'grabbing';
    });
    canvas.addEventListener('pointermove', (e) => {
        const p = toDesign(e);
        if (!drag) {
            canvas.style.cursor = hit(p) ? 'grab' : 'default';
            return;
        }
        if (mode === 'friction') {
            moveRod(drag.ox + (p.x - drag.sx), drag.oy + (p.y - drag.sy));
        } else if (mode === 'scope') {
            es.dist = Math.max(0, Math.min(30, drag.od - (p.x - drag.sx) / 7));
            syncScopeControls();
        } else {
            const d = Math.max(3, Math.min(15, Math.round((drag.od - (p.x - drag.sx) / S) * 2) / 2));
            if (d !== cl.d) {
                cl.d = d;
                $('ballDist').value = d;
                $('ballDistDisplay').textContent = `${d.toFixed(1)} cm`;
                coulombChanged(false);
            }
        }
    });
    const endDrag = () => { drag = null; canvas.style.cursor = 'default'; };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    // =========================================================
    // Readouts
    // =========================================================
    function setText(id, text) {
        const el = $(id);
        if (el.dataset.en !== text) {
            el.dataset.en = text;
            el.textContent = text;
        }
    }

    function refresh() {
        // Part 1
        setText('rodQStat', nc(fr.rod));
        setText('clothQStat', nc(fr.cloth));
        setText('totalQStat', nc(fr.rod + fr.cloth));
        setText('electronsStat', sci(Math.abs(fr.rod) * ELECTRONS_PER_NC));
        setText('frStageStat', fr.rod === 0 ? 'Neutral' : Math.abs(fr.rod) >= MAX_UNITS ? 'Maximum charge reached' : 'Charged by friction');

        // Part 2
        setText('knobStat', nc(es.knob));
        setText('leavesStat', nc(es.leaves));
        setText('scopeNetStat', nc(es.Qe));
        setText('leafAngleStat', `${leafAngle().toFixed(1)}°`);
        setText('rodQ2Stat', nc(es.rodQ));
        setText('methodStat', scopeStage());

        // Part 3
        const r = sepOf(cl.th);
        const F = forceAt(cl.th);
        const mg = (cl.m / 1000) * G;
        setText('rStat', `${(r * 100).toFixed(2)} cm`);
        setText('angleStat', `${Math.abs((cl.th * 180) / Math.PI).toFixed(1)}°`);
        setText('forceStat', cl.unknown ? 'Hidden' : `${(Math.abs(F) * 1000).toFixed(2)} mN`);
        setText('weightStat', `${(mg * 1000).toFixed(2)} mN`);
        setText('fr2Stat', cl.unknown ? 'Hidden' : `${(Math.abs(F) * r * r * 1e6).toFixed(2)} × 10⁻⁶ N·m²`);
        setText('typeStat', Math.abs(F) < 1e-9 ? 'No force (a sphere is neutral)' : F > 0 ? 'Repulsion (like charges)' : 'Attraction (unlike charges)');

        drawGraphs();
    }

    // =========================================================
    // Drawing helpers
    // =========================================================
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

    const POS = '#FF6B6B';
    const NEG = '#6CB4FF';

    function sign(x, y, positive, size) {
        const s = size || 4;
        ctx.strokeStyle = positive ? POS : NEG;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - s, y);
        ctx.lineTo(x + s, y);
        if (positive) {
            ctx.moveTo(x, y - s);
            ctx.lineTo(x, y + s);
        }
        ctx.stroke();
    }

    function text(str, x, y, opts) {
        const o = opts || {};
        ctx.font = o.font || '500 11px Inter, sans-serif';
        ctx.fillStyle = o.color || 'rgba(220, 226, 255, 0.8)';
        ctx.textAlign = o.align || 'left';
        ctx.textBaseline = o.base || 'alphabetic';
        ctx.fillText(str, x, y);
    }

    function wrapText(str, x, y, maxW, lineH, font, color) {
        ctx.font = font;
        ctx.fillStyle = color;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        const words = str.split(' ');
        let line = '';
        const lines = [];
        words.forEach((wd) => {
            const test = line ? `${line} ${wd}` : wd;
            if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = wd; } else line = test;
        });
        lines.push(line);
        lines.slice(0, 2).forEach((l, i) => ctx.fillText(l, x, y + i * lineH));
    }

    function pointOnPath(path, t) {
        const segs = [];
        let total = 0;
        for (let i = 1; i < path.length; i++) {
            const len = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
            segs.push(len);
            total += len;
        }
        let dist = Math.max(0, Math.min(1, t)) * total;
        for (let i = 0; i < segs.length; i++) {
            if (dist <= segs[i] || i === segs.length - 1) {
                const k = segs[i] ? dist / segs[i] : 0;
                return [path[i][0] + (path[i + 1][0] - path[i][0]) * k, path[i][1] + (path[i + 1][1] - path[i][1]) * k];
            }
            dist -= segs[i];
        }
        return path[path.length - 1];
    }

    function drawParticles() {
        particles.forEach((p) => {
            if (p.t < 0) return;
            const [x, y] = pointOnPath(p.path, p.t / p.dur);
            const g = ctx.createRadialGradient(x, y, 0, x, y, 9);
            g.addColorStop(0, 'rgba(108, 180, 255, 0.9)');
            g.addColorStop(1, 'rgba(108, 180, 255, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(x, y, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#DCEBFF';
            ctx.beginPath();
            ctx.arc(x, y, 2.6, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    function statusLine(str, colour) {
        wrapText(str, 24, 494, 740, 16, '600 12px Inter, sans-serif', colour || '#FFFFFF');
    }

    // ---------------- Part 1 drawing ----------------
    function drawFriction() {
        // Table
        ctx.fillStyle = '#1B2363';
        ctx.fillRect(40, TABLE_Y, 720, 12);
        // Cloth
        const wool = fr.pair === 'plastic';
        ctx.fillStyle = wool ? '#CDB78F' : '#E6D6EE';
        roundRect(CLOTH.x0, CLOTH.top, CLOTH.x1 - CLOTH.x0, CLOTH.bottom - CLOTH.top, 6);
        ctx.fill();
        ctx.strokeStyle = wool ? 'rgba(120, 95, 60, 0.35)' : 'rgba(160, 130, 180, 0.35)';
        ctx.lineWidth = 1;
        for (let x = CLOTH.x0 + 8; x < CLOTH.x1; x += 10) {
            ctx.beginPath();
            ctx.moveTo(x, CLOTH.top + 3);
            ctx.lineTo(x - 4, CLOTH.bottom - 3);
            ctx.stroke();
        }
        text(tr(wool ? 'Wool cloth' : 'Silk cloth', wool ? 'قطعة صوف' : 'قطعة حرير'), CLOTH.x0, TABLE_Y + 32, { color: 'rgba(220, 226, 255, 0.6)' });
        // Cloth charges
        const nCloth = Math.min(MAX_UNITS, Math.abs(fr.cloth));
        for (let i = 0; i < nCloth; i++) {
            const cx = CLOTH.x0 + 14 + ((i % 10) * (CLOTH.x1 - CLOTH.x0 - 28)) / 9;
            const cy = CLOTH.top + 16 + Math.floor(i / 10) * 20;
            sign(cx, cy, fr.cloth > 0, 5);
        }

        // Paper pieces
        fr.bits.forEach((b) => {
            ctx.save();
            ctx.translate(b.x, b.y);
            ctx.rotate((b.rot * Math.PI) / 180);
            ctx.fillStyle = '#F4F5FF';
            ctx.fillRect(-6, -3.5, 12, 7);
            ctx.restore();
        });
        text(tr('Paper pieces', 'قصاصات ورق'), 604, TABLE_Y + 32, { color: 'rgba(220, 226, 255, 0.6)' });

        // Rod (held at its left end)
        const x0 = fr.x - ROD_LEN / 2;
        const y0 = fr.y - ROD_H / 2;
        const plastic = fr.pair === 'plastic';
        const grad = ctx.createLinearGradient(0, y0, 0, y0 + ROD_H);
        if (plastic) {
            grad.addColorStop(0, '#7A8094');
            grad.addColorStop(1, '#3F4456');
        } else {
            grad.addColorStop(0, 'rgba(210, 240, 255, 0.55)');
            grad.addColorStop(1, 'rgba(140, 200, 230, 0.35)');
        }
        ctx.fillStyle = grad;
        roundRect(x0, y0, ROD_LEN, ROD_H, ROD_H / 2);
        ctx.fill();
        ctx.strokeStyle = plastic ? 'rgba(255, 255, 255, 0.2)' : 'rgba(220, 245, 255, 0.7)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#2B3380';
        roundRect(x0 - 6, y0 - 3, 46, ROD_H + 6, 6);
        ctx.fill();
        text(tr(plastic ? 'Plastic rod' : 'Glass rod', plastic ? 'ساق بلاستيكية' : 'ساق زجاجية'), x0, y0 - 10, { color: 'rgba(220, 226, 255, 0.7)' });
        const nRod = Math.min(MAX_UNITS, Math.abs(fr.rod));
        for (let i = 0; i < nRod; i++) {
            const cx = x0 + 56 + (i * (ROD_LEN - 70)) / Math.max(1, MAX_UNITS - 1);
            sign(cx, fr.y, fr.rod > 0, 4.5);
        }

        drawParticles();

        // Charge counter
        roundRect(560, 30, 206, 112, 12);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        ctx.stroke();
        text(tr('CHARGE COUNTER', 'عدّاد الشحنة'), 574, 52, { font: '500 9.5px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.6)' });
        const row = (y, label, q, col) => {
            text(label, 574, y, { font: '500 11px Inter, sans-serif' });
            text(nc(q), 752, y, { font: '600 12px "Geist Mono", monospace', color: col, align: 'right' });
        };
        row(76, tr('Rod', 'الساق'), fr.rod, fr.rod > 0 ? POS : fr.rod < 0 ? NEG : '#FFFFFF');
        row(98, tr('Cloth', 'القماش'), fr.cloth, fr.cloth > 0 ? POS : fr.cloth < 0 ? NEG : '#FFFFFF');
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        ctx.beginPath();
        ctx.moveTo(574, 108);
        ctx.lineTo(752, 108);
        ctx.stroke();
        row(128, tr('Total', 'المجموع'), fr.rod + fr.cloth, '#8CE99A');

        text(tr('Each sign = 1 nC ≈ 6.2 × 10⁹ electrons', 'كل إشارة = 1 nC ≈ 6.2 × 10⁹ إلكترون'), 24, 40, { font: '500 10px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.55)' });

        let msg;
        if (fr.rod === 0) msg = tr('Drag the rod onto the cloth and rub it left and right (or press "Rub 5 Times").', 'اسحب الساق إلى القماش وافركها يمينًا ويسارًا (أو اضغط «افرك 5 مرات»).');
        else if (fr.bits.some((b) => b.stuck)) msg = tr('The charged rod attracts the neutral paper: its charges are pulled apart (polarised).', 'تجذب الساق المشحونة الورق المتعادل لأن شحناته تنفصل (استقطاب).');
        else if (Math.abs(fr.rod) >= MAX_UNITS) msg = tr('Maximum charge reached. Now hold the rod just above the paper pieces.', 'وصلت الشحنة إلى أقصى قيمة. قرّب الساق الآن فوق قصاصات الورق.');
        else msg = plastic
            ? tr('Electrons move from the wool to the plastic: the rod becomes negative, the wool positive.', 'تنتقل الإلكترونات من الصوف إلى البلاستيك: تصبح الساق سالبة والصوف موجبًا.')
            : tr('Electrons move from the glass to the silk: the rod becomes positive, the silk negative.', 'تنتقل الإلكترونات من الزجاج إلى الحرير: تصبح الساق موجبة والحرير سالبًا.');
        statusLine(msg);
    }

    // ---------------- Part 2 drawing ----------------
    function signsOnCircle(cx, cy, r, n, positive, side) {
        for (let i = 0; i < n; i++) {
            // Spread over the half facing the rod for the induced part, otherwise all round.
            const a = side ? Math.PI + (i / Math.max(1, n - 1) - 0.5) * 2.2 : (i / n) * Math.PI * 2;
            sign(cx + Math.cos(a) * r, cy + Math.sin(a) * r, positive, 3.2);
        }
    }

    function drawScope() {
        // Table
        ctx.fillStyle = '#1B2363';
        ctx.fillRect(40, 470, 720, 10);
        // Glass jar
        ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.strokeStyle = 'rgba(220, 226, 255, 0.45)';
        ctx.lineWidth = 1.5;
        roundRect(KNOB.x - 95, 236, 190, 234, 14);
        ctx.fill();
        ctx.stroke();
        // Insulating stopper
        ctx.fillStyle = '#3A3F55';
        roundRect(KNOB.x - 22, 226, 44, 18, 4);
        ctx.fill();
        // Metal stem
        ctx.fillStyle = '#B8BED8';
        ctx.fillRect(KNOB.x - 3, KNOB.y + KNOB.r - 2, 6, PIVOT_Y - KNOB.y - KNOB.r + 4);
        // Leaves
        const a = (leafAngle() * Math.PI) / 180;
        [-1, 1].forEach((sd) => {
            const ex = KNOB.x + sd * Math.sin(a) * LEAF_LEN;
            const ey = PIVOT_Y + Math.cos(a) * LEAF_LEN;
            ctx.fillStyle = '#F0C060';
            ctx.beginPath();
            ctx.moveTo(KNOB.x + sd * 2, PIVOT_Y);
            ctx.lineTo(ex + sd * 2 * Math.cos(a), ey - 2 * Math.sin(a));
            ctx.lineTo(ex - sd * 3 * Math.cos(a), ey + 3 * Math.sin(a));
            ctx.lineTo(KNOB.x - sd * 1, PIVOT_Y + 2);
            ctx.closePath();
            ctx.fill();
            const n = Math.min(6, Math.round(Math.abs(es.leaves) / 2 / 1.3));
            for (let i = 0; i < n; i++) {
                const t = 0.3 + (0.6 * i) / Math.max(1, n - 1);
                sign(KNOB.x + sd * Math.sin(a) * LEAF_LEN * t + sd * 9 * Math.cos(a), PIVOT_Y + Math.cos(a) * LEAF_LEN * t - sd * 9 * Math.sin(a) * sd, es.leaves > 0, 3);
            }
        });
        // Knob
        const kg = ctx.createRadialGradient(KNOB.x - 8, KNOB.y - 9, 3, KNOB.x, KNOB.y, KNOB.r);
        kg.addColorStop(0, '#FFFFFF');
        kg.addColorStop(0.5, '#C9CEE6');
        kg.addColorStop(1, '#7E86A8');
        ctx.fillStyle = kg;
        ctx.beginPath();
        ctx.arc(KNOB.x, KNOB.y, KNOB.r, 0, Math.PI * 2);
        ctx.fill();
        const nK = Math.min(14, Math.round(Math.abs(es.knob) / 1.3));
        signsOnCircle(KNOB.x, KNOB.y, KNOB.r * 0.62, nK, es.knob > 0, metal() && Math.abs(induced()) > Math.abs(KNOB_SHARE * es.Qe));

        // Ground
        if (es.ground) {
            ctx.strokeStyle = '#8CE99A';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(KNOB.x + KNOB.r - 2, KNOB.y);
            ctx.lineTo(GROUND.x, KNOB.y);
            ctx.lineTo(GROUND.x, GROUND.y - 8);
            ctx.stroke();
        } else {
            ctx.strokeStyle = 'rgba(140, 233, 154, 0.3)';
            ctx.setLineDash([4, 5]);
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(GROUND.x, KNOB.y + 30);
            ctx.lineTo(GROUND.x, GROUND.y - 8);
            ctx.stroke();
            ctx.setLineDash([]);
        }
        ctx.strokeStyle = es.ground ? '#8CE99A' : 'rgba(140, 233, 154, 0.4)';
        ctx.lineWidth = 2;
        [[18, -8], [12, -2], [6, 4]].forEach(([w, dy]) => {
            ctx.beginPath();
            ctx.moveTo(GROUND.x - w / 2, GROUND.y + dy);
            ctx.lineTo(GROUND.x + w / 2, GROUND.y + dy);
            ctx.stroke();
        });
        text(tr('Earth', 'الأرض'), GROUND.x + 16, GROUND.y + 2, { color: es.ground ? '#8CE99A' : 'rgba(220, 226, 255, 0.5)' });

        // Rod
        const tip = rodTipX();
        const x0 = tip - 240;
        const neg = es.sign < 0;
        const grad = ctx.createLinearGradient(0, KNOB.y - ROD_H / 2, 0, KNOB.y + ROD_H / 2);
        if (neg) { grad.addColorStop(0, '#7A8094'); grad.addColorStop(1, '#3F4456'); }
        else { grad.addColorStop(0, 'rgba(210, 240, 255, 0.55)'); grad.addColorStop(1, 'rgba(140, 200, 230, 0.35)'); }
        ctx.fillStyle = grad;
        roundRect(x0, KNOB.y - ROD_H / 2, 240, ROD_H, ROD_H / 2);
        ctx.fill();
        const nR = Math.min(14, Math.round(Math.abs(es.rodQ) / 1.4));
        for (let i = 0; i < nR; i++) sign(tip - 14 - i * 14, KNOB.y, es.rodQ > 0, 3.5);
        text(tr(neg ? 'Charged plastic rod' : 'Charged glass rod', neg ? 'ساق بلاستيكية مشحونة' : 'ساق زجاجية مشحونة'), x0, KNOB.y - 18, { color: 'rgba(220, 226, 255, 0.7)' });
        // Distance marker
        if (es.dist > 0.5) {
            ctx.strokeStyle = 'rgba(220, 226, 255, 0.4)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(tip, KNOB.y + 26);
            ctx.lineTo(KNOB.x - KNOB.r, KNOB.y + 26);
            ctx.stroke();
            text(`d = ${es.dist.toFixed(1)} cm`, (tip + KNOB.x - KNOB.r) / 2, KNOB.y + 40, { align: 'center', font: '500 10px "Geist Mono", monospace' });
        }

        drawParticles();

        // Info panel
        roundRect(24, 236, 250, 150, 12);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        ctx.stroke();
        text(tr('ELECTROSCOPE', 'الكشّاف الكهربائي'), 38, 258, { font: '500 9.5px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.6)' });
        const row = (y, label, val, col) => {
            text(label, 38, y);
            text(val, 260, y, { font: '600 12px "Geist Mono", monospace', color: col, align: 'right' });
        };
        const c = (q) => (q > 0.3 ? POS : q < -0.3 ? NEG : '#FFFFFF');
        row(282, tr('Knob', 'القرص'), nc(es.knob), c(es.knob));
        row(304, tr('Leaves', 'الورقتان'), nc(es.leaves), c(es.leaves));
        row(326, tr('Net charge', 'الشحنة الكلية'), nc(es.Qe), c(es.Qe));
        row(348, tr('Leaf angle', 'زاوية الورقتين'), `${leafAngle().toFixed(1)}°`, '#F0C060');
        row(370, tr('Material', 'المادة'), tr(metal() ? 'Conductor' : 'Insulator', metal() ? 'موصل' : 'عازل'), '#FFFFFF');

        const stage = scopeStage();
        const AR = {
            'Neutral': 'متعادل: الورقتان منطبقتان.',
            'Charges separated by induction': 'انفصلت الشحنات بالحث: الشحنة الكلية ما زالت صفرًا.',
            'Charged by conduction (same sign as the rod)': 'شُحن بالتوصيل (بنفس إشارة الساق).',
            'Charged by induction (opposite sign to the rod)': 'شُحن بالحث (بإشارة معاكسة للساق).',
            'Insulator: charges cannot move': 'عازل: لا تستطيع الشحنات الحركة، فلا تنفرج الورقتان.',
            'Insulator: charge stays where it touched': 'عازل: تبقى الشحنة في مكان التلامس فقط.',
            'Charged': 'مشحون.',
            'Grounded: electrons flow to or from the Earth': 'مؤرَّض: تتدفق الإلكترونات من الأرض أو إليها حتى تنطبق الورقتان. أزل التأريض قبل إبعاد الساق.',
        };
        const EN = {
            'Neutral': 'Neutral: the leaves hang together. Bring the rod closer.',
            'Charges separated by induction': 'Induction: electrons moved inside the metal, but the net charge is still zero.',
            'Charged by conduction (same sign as the rod)': 'Charged by conduction: same sign as the rod.',
            'Charged by induction (opposite sign to the rod)': 'Charged by induction: opposite sign to the rod.',
            'Insulator: charges cannot move': 'Insulator: the charges cannot move, so the leaves stay closed.',
            'Insulator: charge stays where it touched': 'Insulator: the charge stays where the rod touched.',
            'Charged': 'Charged.',
            'Grounded: electrons flow to or from the Earth': 'Grounded: electrons flow to or from the Earth until the leaves close. Remove the ground before moving the rod away.',
        };
        statusLine(tr(EN[stage], AR[stage]), stage.startsWith('Charged by') ? '#8CE99A' : '#FFFFFF');
    }

    // ---------------- Part 3 drawing ----------------
    function sphereB() {
        const l = L_THREAD * 100 * S;
        return { x: PIVB.x + l * Math.sin(cl.th), y: PIVB.y + l * Math.cos(cl.th) };
    }
    function sphereA() {
        const b = sphereB();
        return { x: PIVB.x - cl.d * S, y: b.y };
    }

    function drawSphere(p, q, label, side) {
        const rad = R_BALL * 100 * S;
        const col = q > 0.5 ? ['#FFC9C9', '#E03131'] : q < -0.5 ? ['#CFE6FF', '#1C64D8'] : ['#F1F3F5', '#868E96'];
        const g = ctx.createRadialGradient(p.x - rad * 0.35, p.y - rad * 0.4, 1, p.x, p.y, rad);
        g.addColorStop(0, col[0]);
        g.addColorStop(1, col[1]);
        if (Math.abs(q) > 0.5) {
            const glow = ctx.createRadialGradient(p.x, p.y, rad, p.x, p.y, rad * 2.6);
            glow.addColorStop(0, q > 0 ? 'rgba(255, 107, 107, 0.35)' : 'rgba(108, 180, 255, 0.35)');
            glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(p.x, p.y, rad * 2.6, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x - 4, p.y);
        ctx.lineTo(p.x + 4, p.y);
        if (q > 0.5) { ctx.moveTo(p.x, p.y - 4); ctx.lineTo(p.x, p.y + 4); }
        if (Math.abs(q) > 0.5) ctx.stroke();
        // Labels sit outward (q₁ to the left, q₂ to the right) so they never overlap.
        text(label, p.x + side * (rad + 4), p.y + rad + 16, { align: side < 0 ? 'right' : 'left', font: '600 12px "Geist Mono", monospace', color: '#FFFFFF' });
    }

    function arrow(x, y, dx, dy, colour, label) {
        const len = Math.hypot(dx, dy);
        if (len < 4) return;
        const ux = dx / len;
        const uy = dy / len;
        ctx.strokeStyle = colour;
        ctx.fillStyle = colour;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + dx - ux * 7, y + dy - uy * 7);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + dx, y + dy);
        ctx.lineTo(x + dx - ux * 9 - uy * 5, y + dy - uy * 9 + ux * 5);
        ctx.lineTo(x + dx - ux * 9 + uy * 5, y + dy - uy * 9 - ux * 5);
        ctx.closePath();
        ctx.fill();
        if (label) text(label, x + dx + ux * 10, y + dy + uy * 10 + 4, { align: 'center', font: '600 11px "Geist Mono", monospace', color: colour });
    }

    function drawFieldLines(a, b, qa, qb) {
        const charges = [{ x: a.x, y: a.y, q: qa }, { x: b.x, y: b.y, q: qb }].filter((c) => Math.abs(c.q) > 0.5);
        if (!charges.length) return;
        const anyPos = charges.some((c) => c.q > 0);
        const rad = R_BALL * 100 * S;
        ctx.strokeStyle = 'rgba(142, 155, 255, 0.28)';
        ctx.lineWidth = 1;
        charges.forEach((c) => {
            const forward = c.q > 0;
            if (!forward && anyPos) return;    // lines start on + and end on −
            const n = Math.max(8, Math.min(18, Math.round((Math.abs(c.q) / 60) * 18)));
            for (let i = 0; i < n; i++) {
                const ang = (i / n) * Math.PI * 2;
                let x = c.x + Math.cos(ang) * (rad + 2);
                let y = c.y + Math.sin(ang) * (rad + 2);
                ctx.beginPath();
                ctx.moveTo(x, y);
                for (let s = 0; s < 140; s++) {
                    let ex = 0;
                    let ey = 0;
                    charges.forEach((o) => {
                        const dx = x - o.x;
                        const dy = y - o.y;
                        const r3 = Math.pow(dx * dx + dy * dy, 1.5) + 1e-6;
                        ex += (o.q * dx) / r3;
                        ey += (o.q * dy) / r3;
                    });
                    const e = Math.hypot(ex, ey) || 1;
                    const dir = forward ? 1 : -1;
                    x += (dir * 4 * ex) / e;
                    y += (dir * 4 * ey) / e;
                    ctx.lineTo(x, y);
                    if (x < 0 || x > W || y < 0 || y > H) break;
                    if (charges.some((o) => o !== c && Math.hypot(x - o.x, y - o.y) < rad)) break;
                }
                ctx.stroke();
            }
        });
    }

    function drawCoulomb() {
        const a = sphereA();
        const b = sphereB();
        const rad = R_BALL * 100 * S;
        const qa = cl.q1;
        const qb = q2();

        if (cl.showField) drawFieldLines(a, b, qa, qb);

        // Support and thread
        ctx.fillStyle = '#1B2363';
        roundRect(PIVB.x - 60, PIVB.y - 16, 120, 12, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.setLineDash([3, 5]);
        ctx.beginPath();
        ctx.moveTo(PIVB.x, PIVB.y);
        ctx.lineTo(PIVB.x, PIVB.y + L_THREAD * 100 * S + 20);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(230, 234, 255, 0.85)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(PIVB.x, PIVB.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        // Angle arc
        if (Math.abs(cl.th) > 0.01) {
            ctx.strokeStyle = '#FFB86B';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            const r = 54;
            const start = Math.PI / 2;
            const end = Math.PI / 2 - cl.th;
            ctx.arc(PIVB.x, PIVB.y, r, Math.min(start, end), Math.max(start, end));
            ctx.stroke();
            const mid = Math.PI / 2 - cl.th / 2;
            text(`φ = ${Math.abs((cl.th * 180) / Math.PI).toFixed(1)}°`, PIVB.x + Math.cos(mid) * 72, PIVB.y + Math.sin(mid) * 72 + 4, { align: 'center', font: '600 11px "Geist Mono", monospace', color: '#FFB86B' });
        }

        // Stand of sphere A (kept level with sphere B)
        ctx.fillStyle = '#3A3F55';
        ctx.fillRect(a.x - 3, a.y + rad, 6, 466 - a.y - rad);
        roundRect(a.x - 26, 462, 52, 8, 3);
        ctx.fill();
        ctx.fillStyle = '#1B2363';
        ctx.fillRect(40, 470, 720, 8);

        // Distance between centres
        const r = sepOf(cl.th);
        ctx.strokeStyle = 'rgba(220, 226, 255, 0.55)';
        ctx.lineWidth = 1;
        const ly = a.y - rad - 26;
        ctx.beginPath();
        ctx.moveTo(a.x, ly - 5); ctx.lineTo(a.x, ly + 5);
        ctx.moveTo(b.x, ly - 5); ctx.lineTo(b.x, ly + 5);
        ctx.moveTo(a.x, ly); ctx.lineTo(b.x, ly);
        ctx.stroke();
        text(`r = ${(r * 100).toFixed(2)} cm`, (a.x + b.x) / 2, ly - 8, { align: 'center', font: '600 11px "Geist Mono", monospace', color: '#FFFFFF' });

        drawSphere(a, qa, `q₁ = ${nc(qa)}`, -1);
        drawSphere(b, qb, cl.unknown ? 'q₂ = ?' : `q₂ = ${nc(qb)}`, 1);

        // Forces on B (and the equal, opposite force on A)
        const F = forceAt(cl.th);
        const mg = (cl.m / 1000) * G;
        const scale = 46 / mg;
        const fx = Math.max(-150, Math.min(150, F * scale));
        if (Math.abs(F) > 1e-7) {
            arrow(b.x + Math.sign(fx) * rad, b.y, fx, 0, '#FFB86B', 'F');
            arrow(a.x - Math.sign(fx) * rad, a.y, -fx, 0, 'rgba(255, 184, 107, 0.55)', '');
        }
        arrow(b.x, b.y + rad, 0, 46, '#FF8A8A', 'mg');
        const tLen = Math.min(150, Math.hypot(fx, 46));
        arrow(b.x, b.y - rad, ((PIVB.x - b.x) / Math.hypot(PIVB.x - b.x, PIVB.y - b.y)) * tLen, ((PIVB.y - b.y) / Math.hypot(PIVB.x - b.x, PIVB.y - b.y)) * tLen, '#8CE99A', 'T');

        // Info panel
        roundRect(560, 24, 206, 132, 12);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        ctx.stroke();
        text(tr("COULOMB'S LAW", 'قانون كولوم'), 574, 46, { font: '500 9.5px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.6)' });
        const row = (y, label, val, col) => {
            text(label, 574, y);
            text(val, 752, y, { font: '600 12px "Geist Mono", monospace', color: col || '#FFFFFF', align: 'right' });
        };
        row(70, 'r', `${(r * 100).toFixed(2)} cm`);
        row(92, 'φ', `${Math.abs((cl.th * 180) / Math.PI).toFixed(1)}°`, '#FFB86B');
        row(114, 'F', cl.unknown ? '?' : `${(Math.abs(F) * 1000).toFixed(2)} mN`, '#FFB86B');
        row(136, 'mg', `${(mg * 1000).toFixed(2)} mN`, '#FF8A8A');

        let msg;
        let colour = '#FFFFFF';
        if (cl.touched > 0) {
            msg = tr('The spheres touched and shared their charge equally, so now they repel (or are both neutral).', 'تلامست الكرتان وتقاسمتا الشحنة بالتساوي، لذلك تتنافران الآن (أو أصبحتا متعادلتين).');
            colour = '#FFD43B';
        } else if (Math.abs(F) < 1e-9) msg = tr('One sphere is neutral, so there is no electric force.', 'إحدى الكرتين متعادلة، لذلك لا توجد قوة كهربائية.');
        else if (F > 0) msg = tr('Like charges repel. At rest the forces balance: tan φ = F / mg.', 'الشحنات المتشابهة تتنافر. عند السكون تتزن القوى: tan φ = F / mg.');
        else msg = tr('Unlike charges attract. Move the stand closer and watch what happens when they touch.', 'الشحنات المختلفة تتجاذب. قرّب الحامل ولاحظ ما يحدث عندما تتلامسان.');
        statusLine(msg, colour);
        text(tr('Drag sphere q₁ to change the distance.', 'اسحب الكرة q₁ لتغيير المسافة.'), 24, 40, { font: '500 10px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.55)' });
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
        if (mode === 'friction') drawFriction();
        else if (mode === 'scope') drawScope();
        else drawCoulomb();
        ctx.restore();
    }

    // =========================================================
    // Graphs
    // =========================================================
    function palette(el) {
        const dark = document.documentElement.getAttribute('data-mode') === 'dark' || !(el && el.closest('.on-light'));
        return {
            axis: dark ? 'rgba(163, 169, 214, 0.45)' : 'rgba(84, 90, 140, 0.35)',
            grid: dark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(34, 40, 110, 0.07)',
            text: dark ? '#A3A9D6' : '#6B7099',
            line: dark ? '#8E9BFF' : '#3B4CF0',
            faint: dark ? 'rgba(142, 155, 255, 0.4)' : 'rgba(59, 76, 240, 0.35)',
            pos: '#E03131',
            neg: '#1C7ED6',
            point: dark ? '#FFB86B' : '#E8590C',
        };
    }

    function prepare(el) {
        const r = window.devicePixelRatio || 1;
        const w = el.clientWidth;
        const h = el.clientHeight;
        if (el.width !== Math.round(w * r) || el.height !== Math.round(h * r)) {
            el.width = Math.round(w * r);
            el.height = Math.round(h * r);
        }
        const g = el.getContext('2d');
        g.setTransform(r, 0, 0, r, 0, 0);
        g.clearRect(0, 0, w, h);
        return { g, w, h };
    }

    function frame2(g, c, box, xMax, yMin, yMax, yTicks, xTicks, xLabel, yFmt) {
        g.font = '10px Inter, sans-serif';
        g.lineWidth = 1;
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        yTicks.forEach((t) => {
            const y = Math.round(box.y + box.h - ((t - yMin) / (yMax - yMin)) * box.h) + 0.5;
            g.strokeStyle = t === 0 ? c.axis : c.grid;
            g.beginPath(); g.moveTo(box.x, y); g.lineTo(box.x + box.w, y); g.stroke();
            g.fillStyle = c.text;
            g.fillText(yFmt ? yFmt(t) : String(t), box.x - 4, y);
        });
        g.strokeStyle = c.axis;
        g.beginPath();
        g.moveTo(box.x + 0.5, box.y);
        g.lineTo(box.x + 0.5, box.y + box.h);
        g.stroke();
        g.textAlign = 'center';
        g.textBaseline = 'alphabetic';
        g.fillStyle = c.text;
        (xTicks || []).forEach((t) => g.fillText(String(t), box.x + (t / xMax) * box.w, box.y + box.h + 13));
        g.textAlign = 'right';
        if (xLabel) g.fillText(xLabel, box.x + box.w, box.y + box.h + 25);
    }

    function bars(el, items, maxAbs) {
        const { g, w, h } = prepare(el);
        if (w < 40 || h < 40) return;
        const c = palette(el);
        const box = { x: 30, y: 8, w: w - 40, h: h - 30 };
        const m = Math.max(maxAbs, 1);
        frame2(g, c, box, 1, -m, m, [-m, 0, m], null, '', (t) => (t > 0 ? `+${Math.round(t)}` : String(Math.round(t))));
        const slot = box.w / items.length;
        const zero = box.y + box.h / 2;
        items.forEach((it, i) => {
            const bw = Math.min(46, slot * 0.5);
            const x = box.x + slot * i + (slot - bw) / 2;
            const hgt = (Math.max(-m, Math.min(m, it.v)) / m) * (box.h / 2);
            g.fillStyle = it.v > 0.05 ? c.pos : it.v < -0.05 ? c.neg : c.axis;
            g.fillRect(x, hgt > 0 ? zero - hgt : zero, bw, Math.max(1.5, Math.abs(hgt)));
            g.fillStyle = c.text;
            g.font = '10px Inter, sans-serif';
            g.textAlign = 'center';
            g.textBaseline = 'alphabetic';
            g.fillText(it.label, x + bw / 2, box.y + box.h + 14);
            g.font = '600 10px "Geist Mono", monospace';
            const long = Math.abs(hgt) > 18;
            g.fillStyle = long ? '#FFFFFF' : c.text;
            const ty = hgt >= 0 ? (long ? zero - hgt + 12 : zero - hgt - 4) : (long ? zero - hgt - 5 : zero - hgt + 12);
            g.fillText(it.v.toFixed(1), x + bw / 2, ty);
        });
    }

    function line(el, data, yMin, yMax, opts) {
        const { g, w, h } = prepare(el);
        if (w < 40 || h < 40) return;
        const c = palette(el);
        const box = { x: 30, y: 8, w: w - 40, h: h - 34 };
        frame2(g, c, box, 1, yMin, yMax, opts.yTicks, null, opts.xLabel);
        if (data.length < 2) return;
        const n = Math.max(opts.capacity || data.length, 2);
        g.strokeStyle = c.line;
        g.lineWidth = 1.8;
        g.lineJoin = 'round';
        g.beginPath();
        data.forEach((v, i) => {
            const x = box.x + (i / (n - 1)) * box.w;
            const y = box.y + box.h - ((Math.max(yMin, Math.min(yMax, v)) - yMin) / (yMax - yMin)) * box.h;
            if (opts.step && i) g.lineTo(x, box.y + box.h - ((data[i - 1] - yMin) / (yMax - yMin)) * box.h);
            if (i) g.lineTo(x, y); else g.moveTo(x, y);
        });
        g.stroke();
    }

    function scatter(el, pts, xOf, curve, xLabel, xFmtMax) {
        const { g, w, h } = prepare(el);
        if (w < 40 || h < 40) return;
        const c = palette(el);
        const box = { x: 34, y: 8, w: w - 44, h: h - 34 };
        const r = sepOf(cl.th);
        const Fnow = Math.abs(forceAt(cl.th));
        const all = pts.concat([[r, Fnow]]);
        const xMax = xFmtMax(all);
        const yMax = Math.max(...all.map((p) => p[1] * 1000), 0.05) * 1.25;
        const yT = [0, +(yMax / 2).toFixed(2), +yMax.toFixed(2)];
        frame2(g, c, box, xMax, 0, yMax, yT, null, xLabel, (t) => t.toFixed(t < 1 ? 2 : 1));
        g.fillStyle = c.text;
        g.textAlign = 'left';
        g.fillText('F (mN)', box.x + 4, box.y + 8);
        g.textAlign = 'center';
        [0.5, 1].forEach((f) => g.fillText(xFmtMax.label(xMax * f), box.x + box.w * f - (f === 1 ? 14 : 0), box.y + box.h + 13));
        const px = (x) => box.x + (x / xMax) * box.w;
        const py = (y) => box.y + box.h - (Math.min(y, yMax) / yMax) * box.h;
        if (curve && !cl.unknown && Math.abs(cl.q1 * q2()) > 0) {
            g.strokeStyle = c.faint;
            g.setLineDash([3, 4]);
            g.lineWidth = 1.4;
            g.beginPath();
            curve(xMax, 120).forEach(([x, y], i) => (i ? g.lineTo(px(x), py(y)) : g.moveTo(px(x), py(y))));
            g.stroke();
            g.setLineDash([]);
        }
        pts.forEach((p) => {
            g.fillStyle = c.point;
            g.beginPath();
            g.arc(px(xOf(p)), py(p[1] * 1000), 4, 0, Math.PI * 2);
            g.fill();
        });
        g.strokeStyle = c.line;
        g.lineWidth = 2;
        g.beginPath();
        g.arc(px(xOf([r, Fnow])), py(Fnow * 1000), 5, 0, Math.PI * 2);
        g.stroke();
    }

    function drawGraphs() {
        if (!showGraphs) return;
        const g1 = $('graph1');
        const g2 = $('graph2');
        const L = (en, ar) => tr(en, ar);
        if (mode === 'friction') {
            bars(g1, [
                { label: L('Rod', 'الساق'), v: fr.rod },
                { label: L('Cloth', 'القماش'), v: fr.cloth },
                { label: L('Total', 'المجموع'), v: fr.rod + fr.cloth },
            ], 20);
            line(g2, fr.hist, -20, 20, { yTicks: [-20, 0, 20], capacity: Math.max(fr.hist.length, 21), xLabel: L('electrons moved →', 'الإلكترونات المنقولة ←'), step: true });
        } else if (mode === 'scope') {
            bars(g1, [
                { label: L('Rod', 'الساق'), v: es.rodQ },
                { label: L('Knob', 'القرص'), v: es.knob },
                { label: L('Leaves', 'الورقتان'), v: es.leaves },
                { label: L('Net', 'الكلية'), v: es.Qe },
            ], 20);
            line(g2, es.hist, 0, 60, { yTicks: [0, 30, 60], capacity: 300, xLabel: 't' });
        } else {
            const kq = Math.abs(K * cl.q1 * q2() * 1e-18);
            // F against r
            const fx = (all) => Math.max(0.12, ...all.map((p) => p[0] * 1.2));
            fx.label = (x) => `${(x * 100).toFixed(0)} cm`;
            scatter(g1, cl.points, (p) => p[0], (xMax, n) => {
                const out = [];
                for (let i = 0; i <= n; i++) {
                    const r = 2 * R_BALL + ((xMax - 2 * R_BALL) * i) / n;
                    out.push([r, (kq / (r * r)) * 1000]);
                }
                return out;
            }, 'r', fx);
            // F against 1/r²: a straight line through the origin
            const fx2 = (all) => Math.max(...all.map((p) => (1 / (p[0] * p[0])) * 1.2), 50);
            fx2.label = (x) => `${Math.round(x)} m⁻²`;
            scatter(g2, cl.points, (p) => 1 / (p[0] * p[0]), (xMax) => [[0, 0], [xMax, kq * xMax * 1000]], '1/r²', fx2);
        }
    }

    // =========================================================
    // Main loop
    // =========================================================
    let last = 0;
    let refreshClock = 0;
    function frame(now) {
        const dt = last ? Math.min((now - last) / 1000, 0.1) : 0.016;
        last = now;

        particles.forEach((p) => { p.t += dt; });
        particles = particles.filter((p) => {
            if (p.t < p.dur) return true;
            if (p.done) p.done();
            return false;
        });

        if (mode === 'friction') updateFriction(dt);
        else if (mode === 'scope') updateScope(dt);
        else {
            stepCoulomb(dt);
            cl.touched = Math.max(0, cl.touched - dt);
        }

        refreshClock += dt;
        if (refreshClock > 0.1) {
            refreshClock = 0;
            refresh();
        }
        draw();
        requestAnimationFrame(frame);
    }

    window.addEventListener('resize', resize);
    if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas.parentElement);
    const langBtn = $('langToggle');
    if (langBtn) langBtn.addEventListener('click', () => setTimeout(() => { showGuess(); drawGraphs(); }, 0));
    const modeBtn = $('modeToggle');
    if (modeBtn) modeBtn.addEventListener('click', () => setTimeout(drawGraphs, 0));

    resetScope();
    resize();
    showGuess();
    setMode('friction');
    requestAnimationFrame(frame);
})();
