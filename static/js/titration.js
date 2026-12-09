/* =========================================================
   VX Simulator — Acid–base titration
   A burette of NaOH drips into a conical flask of acid (HCl or
   CH₃COOH) with an indicator. The pH is solved exactly from the
   charge balance at every step, so the curve, the end point and the
   indicator colour all follow from the chemistry, not an animation.
   ========================================================= */
(function () {
    const KW = 1.0e-14;           // water at 25 °C
    const KA_WEAK = 1.8e-5;       // ethanoic acid
    const DROP_ML = 0.05;         // one burette drop
    const BURETTE_ML = 50;
    const STEP_ML = 0.01;         // integration step while the tap is open

    // Indicator colour stops (r, g, b, alpha): acid form → transition → base form.
    const INDICATORS = {
        phenolphthalein: {
            en: 'Phenolphthalein', ar: 'الفينولفثالين', low: 8.2, high: 10.0,
            stops: [[255, 255, 255, 0], [240, 120, 190, 0.45], [225, 40, 143, 0.85]],
            names: ['Colourless', 'Pale pink', 'Pink'],
        },
        methylorange: {
            en: 'Methyl Orange', ar: 'الميثيل البرتقالي', low: 3.1, high: 4.4,
            stops: [[225, 45, 45, 0.85], [240, 125, 35, 0.85], [245, 205, 50, 0.85]],
            names: ['Red', 'Orange', 'Yellow'],
        },
        bromothymol: {
            en: 'Bromothymol Blue', ar: 'أزرق البروموثيمول', low: 6.0, high: 7.6,
            stops: [[235, 205, 45, 0.85], [60, 165, 90, 0.85], [45, 95, 225, 0.85]],
            names: ['Yellow', 'Green', 'Blue'],
        },
    };
    const COLOUR_AR = {
        'Colourless': 'عديم اللون', 'Pale pink': 'وردي فاتح', 'Pink': 'وردي',
        'Red': 'أحمر', 'Orange': 'برتقالي', 'Yellow': 'أصفر',
        'Green': 'أخضر', 'Blue': 'أزرق',
    };

    // ---------------- State ----------------
    const state = {
        acid: 'strong',
        indicator: 'phenolphthalein',
        ca: 0.10,            // acid concentration, mol/L
        va: 25,              // acid volume, mL
        cb: 0.10,            // NaOH concentration, mol/L
        rate: 0.30,          // mL/s while the tap is open
        unknown: false,
        hiddenCa: 0.10,
        autoStop: true,
        showTheory: true,
        showGraphs: true,
        added: 0,            // total NaOH added, mL
        refillOffset: 0,     // NaOH added before the last refill
        tapOpen: false,
        endPoint: null,      // volume at the first colour change, mL
        empty: false,
        full: false,
    };
    let drops = [];
    let flashes = [];
    let swirl = 0;
    let dropTimer = 0;
    let curveCache = null;
    let lastFrame = 0;

    // ---------------- Elements ----------------
    const $ = (id) => document.getElementById(id);
    const canvas = $('canvas');
    const ctx = canvas.getContext('2d');
    const curveCanvas = $('curveGraph');
    const slopeCanvas = $('slopeGraph');
    const startBtn = $('startBtn');
    const resetBtn = $('resetBtn');
    const dropBtn = $('dropBtn');
    const mlBtn = $('mlBtn');
    const refillBtn = $('refillBtn');

    window.addEventListener('load', () => {
        setTimeout(() => $('loadingScreen').classList.add('hidden'), 800);
    });

    const isAr = () => window.VXi18n && window.VXi18n.language === 'ar';
    const tr = (en, ar) => (isAr() ? ar : en);

    // ---------------- Chemistry ----------------
    const acidConc = () => (state.unknown ? state.hiddenCa : state.ca);
    const eqVolume = () => (acidConc() * state.va) / state.cb;            // mL
    const maxAdded = () => Math.max(2.2 * eqVolume(), 50);

    /**
     * pH of the flask after vb mL of NaOH, from the charge balance
     *   [H₃O⁺] + [Na⁺] = [A⁻] + [OH⁻]
     * with [A⁻] = C for HCl and C·Ka / (Ka + [H₃O⁺]) for ethanoic acid.
     * The left side minus the right side rises with [H₃O⁺], so bisection on
     * log[H₃O⁺] always converges to the single root.
     */
    function solvePH(vb) {
        const vTot = state.va + vb;
        const cAcid = (acidConc() * state.va) / vTot;
        const cNa = (state.cb * vb) / vTot;
        const weak = state.acid === 'weak';
        let lo = -15;     // log10[H₃O⁺]
        let hi = 1;
        for (let i = 0; i < 70; i++) {
            const mid = (lo + hi) / 2;
            const h = Math.pow(10, mid);
            const anion = weak ? (cAcid * KA_WEAK) / (KA_WEAK + h) : cAcid;
            const f = h + cNa - anion - KW / h;
            if (f > 0) hi = mid; else lo = mid;
        }
        return -(lo + hi) / 2;
    }

    const smooth = (a, b, x) => {
        const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
        return t * t * (3 - 2 * t);
    };
    const indicatorFraction = (ph) => {
        const ind = INDICATORS[state.indicator];
        return smooth(ind.low, ind.high, ph);
    };

    function indicatorColour(ph) {
        const s = INDICATORS[state.indicator].stops;
        const f = indicatorFraction(ph);
        const [a, b, t] = f < 0.5 ? [s[0], s[1], f * 2] : [s[1], s[2], (f - 0.5) * 2];
        return a.map((v, i) => v + (b[i] - v) * t);
    }

    function colourName(ph) {
        const f = indicatorFraction(ph);
        const names = INDICATORS[state.indicator].names;
        return names[f < 0.15 ? 0 : f < 0.85 ? 1 : 2];
    }

    // Theoretical curve, sampled once per set of conditions.
    function curve() {
        const key = [state.acid, acidConc(), state.va, state.cb].join('|');
        if (curveCache && curveCache.key === key) return curveCache;
        const xMax = Math.ceil(maxAdded() / 5) * 5;
        const n = 400;
        const pts = [];
        for (let i = 0; i <= n; i++) {
            const v = (xMax * i) / n;
            pts.push([v, solvePH(v)]);
        }
        curveCache = { key, xMax, pts };
        return curveCache;
    }

    // ---------------- Formatting ----------------
    const SUP = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
    function sci(x) {
        if (!(x > 0)) return '0';
        let e = Math.floor(Math.log10(x));
        let m = x / Math.pow(10, e);
        if (m >= 9.995) { m /= 10; e += 1; }
        return `${m.toFixed(2)} × 10${String(e).split('').map((c) => SUP[c]).join('')}`;
    }
    const mL = (v) => `${v.toFixed(2)} mL`;

    // ---------------- Controls ----------------
    function bindSlider(id, key, format, resets) {
        const input = $(id);
        const display = $(id + 'Display');
        input.addEventListener('input', () => {
            state[key] = parseFloat(input.value);
            display.textContent = format(state[key]);
            if (resets) restart();
            refresh();
        });
    }
    bindSlider('acidConc', 'ca', (v) => `${v.toFixed(2)} M`, true);
    bindSlider('acidVol', 'va', (v) => `${v} mL`, true);
    bindSlider('baseConc', 'cb', (v) => `${v.toFixed(2)} M`, true);
    bindSlider('dripRate', 'rate', (v) => `${v.toFixed(2)} mL/s`, false);

    $('acidType').addEventListener('change', (e) => {
        state.acid = e.target.value;
        restart();
        refresh();
    });

    document.querySelectorAll('.btn-ind').forEach((btn) => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.btn-ind').forEach((b) => b.classList.toggle('active', b === btn));
            state.indicator = btn.dataset.ind;
            // A new indicator gives a new end point: find it again from the current volume.
            state.endPoint = indicatorFraction(solvePH(state.added)) >= 0.5 ? state.added : null;
            refresh();
        });
    });

    $('unknownMode').addEventListener('change', (e) => {
        state.unknown = e.target.checked;
        const group = $('acidConcGroup');
        if (state.unknown) {
            // A fresh "unknown" sample (a whole number of 0.01 M, never the visible value).
            let c;
            do { c = (6 + Math.floor(Math.random() * 19)) / 100; } while (Math.abs(c - state.ca) < 0.005);
            state.hiddenCa = c;
            group.hidden = true;
            restart();
        } else {
            // Reveal: the slider now shows the sample's true concentration.
            state.ca = state.hiddenCa;
            $('acidConc').value = state.ca.toFixed(2);
            $('acidConcDisplay').textContent = `${state.ca.toFixed(2)} M`;
            group.hidden = false;
        }
        curveCache = null;
        refresh();
    });

    $('autoStop').addEventListener('change', (e) => { state.autoStop = e.target.checked; });
    $('showTheory').addEventListener('change', (e) => { state.showTheory = e.target.checked; drawGraphs(); });
    $('showGraphs').addEventListener('change', (e) => {
        state.showGraphs = e.target.checked;
        $('telemetryStrip').classList.toggle('is-hidden', !state.showGraphs);
        drawGraphs();
    });

    function setTap(open) {
        if (open && (state.empty || state.full)) return;
        state.tapOpen = open;
        startBtn.innerHTML = open
            ? '<i class="fa-solid fa-pause"></i> Close Tap'
            : '<i class="fa-solid fa-play"></i> Open Tap';
        refresh();
    }
    startBtn.addEventListener('click', () => setTap(!state.tapOpen));

    dropBtn.addEventListener('click', () => {
        setTap(false);
        addBase(DROP_ML);
        spawnDrop();
    });
    mlBtn.addEventListener('click', () => {
        setTap(false);
        addBase(1);
        for (let i = 0; i < 4; i++) setTimeout(spawnDrop, i * 70);
    });
    refillBtn.addEventListener('click', () => {
        setTap(false);
        state.refillOffset = state.added;
        state.empty = false;
        refresh();
    });

    // New flask contents (or a new base solution): start the titration again.
    function restart() {
        state.tapOpen = false;
        startBtn.innerHTML = '<i class="fa-solid fa-play"></i> Open Tap';
        state.added = 0;
        state.refillOffset = 0;
        state.endPoint = null;
        state.empty = false;
        state.full = false;
        drops = [];
        flashes = [];
        curveCache = null;
    }

    resetBtn.addEventListener('click', () => {
        restart();
        refresh();
    });

    // ---------------- Adding base ----------------
    const reading = () => state.added - state.refillOffset;

    /** Add up to `amount` mL. Returns false if it had to stop (end point, empty or full). */
    function addBase(amount) {
        let left = amount;
        while (left > 1e-9) {
            const room = Math.min(BURETTE_ML - reading(), maxAdded() - state.added);
            if (room <= 1e-9) {
                if (BURETTE_ML - reading() <= 1e-9) state.empty = true;
                else state.full = true;
                if (state.tapOpen) setTap(false);
                refresh();
                return false;
            }
            const step = Math.min(STEP_ML, left, room);
            const before = indicatorFraction(solvePH(state.added));
            state.added += step;
            left -= step;
            const after = indicatorFraction(solvePH(state.added));
            if (state.endPoint === null && before < 0.5 && after >= 0.5) {
                state.endPoint = state.added;
                if (state.autoStop && state.tapOpen) {
                    setTap(false);
                    refresh();
                    return false;
                }
            }
        }
        refresh();
        return true;
    }

    // ---------------- Readouts ----------------
    function stage(ph) {
        const veq = eqVolume();
        const v = state.added;
        if (Math.abs(v - veq) <= 0.02) return 'At equivalence';
        if (v > veq) return 'After equivalence';
        if (state.acid === 'weak' && v > 0) {
            if (Math.abs(v - veq / 2) <= 0.25) return 'Half-equivalence (pH = pKₐ)';
            return 'Buffer region';
        }
        return 'Before equivalence';
    }

    function setText(id, text) {
        const el = $(id);
        // While Arabic is on, i18n.js replaces the text node; only write when the English differs.
        if (el.dataset.en !== text) {
            el.dataset.en = text;
            el.textContent = text;
        }
    }

    function refresh() {
        const ph = solvePH(state.added);
        const nAcid = acidConc() * state.va;              // mmol
        const nBase = state.cb * state.added;             // mmol
        const vForCalc = state.endPoint !== null ? state.endPoint : state.added;

        setText('phStat', ph.toFixed(2));
        setText('h3oStat', `${sci(Math.pow(10, -ph))} M`);
        setText('addedStat', mL(state.added));
        setText('readingStat', mL(reading()));
        setText('colourStat', colourName(ph));
        setText('endStat', state.endPoint !== null ? mL(state.endPoint) : 'Not yet');
        setText('veqStat', state.unknown ? 'Hidden' : mL(eqVolume()));
        setText('nAcidStat', state.unknown ? 'Hidden' : `${nAcid.toFixed(3)} mmol`);
        setText('nBaseStat', `${nBase.toFixed(3)} mmol`);
        setText('calcStat', `${((state.cb * vForCalc) / state.va).toFixed(3)} M`);
        setText('stageStat', stage(ph));

        refillBtn.disabled = reading() <= 0;
        dropBtn.disabled = mlBtn.disabled = state.empty || state.full;
        startBtn.disabled = (state.empty || state.full) && !state.tapOpen;
        drawGraphs();
    }

    // ---------------- Drops and swirl ----------------
    function spawnDrop() {
        drops.push({ y: 0, vy: 40 });
    }

    function onDropLanded() {
        swirl = Math.min(1, swirl + 0.35);
        // A drop of base lands as a small region of high pH: near the end point the
        // indicator flashes its base colour there and fades as the flask is swirled.
        const bulk = indicatorFraction(solvePH(state.added));
        const local = indicatorFraction(solvePH(state.added + 0.6));
        if (local - bulk > 0.2) flashes.push({ life: 1, x: (Math.random() - 0.5) * 40, colour: indicatorColour(solvePH(state.added + 0.6)) });
    }

    // ---------------- Drawing: the apparatus ----------------
    const W = 760;
    const H = 520;
    const BUR = { x: 250, top: 40, zero: 58, perML: 5, w: 22 };     // 50 mL → 250 px
    const BUR_BOTTOM = BUR.zero + BURETTE_ML * BUR.perML;          // y of the 50 mL mark
    const TAP_Y = BUR_BOTTOM + 30;
    const TIP_Y = TAP_Y + 34;
    const FLASK = { x: 250, neckTop: 400, neckBot: 418, bottom: 496, neckHalf: 16, baseHalf: 82 };

    // Narrow (portrait) canvases stack the pH meter panel under the apparatus.
    const PW = 480;
    const PH = 950;
    let portrait = false;
    let dpr = 1;
    let fit = 1;
    let offX = 0;
    let offY = 0;

    function resize() {
        const wrap = canvas.parentElement;
        dpr = window.devicePixelRatio || 1;
        const w = wrap.clientWidth;
        const h = wrap.clientHeight;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        portrait = Math.min(w / PW, h / PH) > Math.min(w / W, h / H) * 1.05;
        const dw = portrait ? PW : W;
        const dh = portrait ? PH : H;
        fit = Math.min(w / dw, h / dh);
        offX = (w - dw * fit) / 2;
        offY = (h - dh * fit) / 2;
        draw();
        drawGraphs();
    }

    const rgba = (c, aMul = 1) => `rgba(${c[0] | 0}, ${c[1] | 0}, ${c[2] | 0}, ${c[3] * aMul})`;

    function roundRect(x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }

    // Half-width of the conical flask at height y.
    function flaskHalf(y) {
        if (y <= FLASK.neckBot) return FLASK.neckHalf;
        const t = (y - FLASK.neckBot) / (FLASK.bottom - FLASK.neckBot);
        return FLASK.neckHalf + (FLASK.baseHalf - FLASK.neckHalf) * t;
    }

    // Liquid surface height for the total volume in the flask (250 mL conical flask).
    function liquidTop() {
        const vol = state.va + state.added;
        const h = Math.min(74, 8 + 58 * Math.sqrt(vol / 120));
        return FLASK.bottom - h;
    }

    function drawStand() {
        ctx.fillStyle = '#1B2363';
        roundRect(90, 500, 330, 14, 4);
        ctx.fill();
        // White tile under the flask (it makes the colour change easy to see)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        roundRect(FLASK.x - 105, 494, 210, 8, 2);
        ctx.fill();
        // Rod and clamp
        ctx.fillStyle = '#3A4596';
        ctx.fillRect(116, 24, 8, 478);
        ctx.fillRect(120, 130, BUR.x - 120 - BUR.w / 2 - 2, 7);
        ctx.fillStyle = '#6E7BFF';
        roundRect(BUR.x - BUR.w / 2 - 8, 122, BUR.w + 16, 22, 5);
        ctx.fill();
    }

    function drawBurette() {
        const x0 = BUR.x - BUR.w / 2;
        const level = BUR.zero + reading() * BUR.perML;
        const liquid = [175, 195, 255, 0.3];

        // NaOH inside the tube
        if (reading() < BURETTE_ML) {
            ctx.fillStyle = rgba(liquid);
            ctx.fillRect(x0 + 2, level, BUR.w - 4, BUR_BOTTOM - level + 16);
            // Meniscus (curved, read at its bottom)
            ctx.strokeStyle = 'rgba(210, 220, 255, 0.9)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(x0 + 2, level - 2);
            ctx.quadraticCurveTo(BUR.x, level + 4, x0 + BUR.w - 2, level - 2);
            ctx.stroke();
        }
        // Liquid in the narrow part down to the tap
        if (!state.empty) {
            ctx.fillStyle = rgba(liquid);
            ctx.fillRect(BUR.x - 3, BUR_BOTTOM + 16, 6, TAP_Y - BUR_BOTTOM - 16);
        }

        // Glass
        ctx.strokeStyle = 'rgba(220, 226, 255, 0.75)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x0, BUR.top);
        ctx.lineTo(x0, BUR_BOTTOM + 10);
        ctx.lineTo(BUR.x - 4, BUR_BOTTOM + 22);
        ctx.lineTo(BUR.x - 4, TAP_Y - 6);
        ctx.moveTo(x0 + BUR.w, BUR.top);
        ctx.lineTo(x0 + BUR.w, BUR_BOTTOM + 10);
        ctx.lineTo(BUR.x + 4, BUR_BOTTOM + 22);
        ctx.lineTo(BUR.x + 4, TAP_Y - 6);
        ctx.stroke();
        // Tip below the tap
        ctx.beginPath();
        ctx.moveTo(BUR.x - 3.5, TAP_Y + 6);
        ctx.lineTo(BUR.x - 1.5, TIP_Y);
        ctx.moveTo(BUR.x + 3.5, TAP_Y + 6);
        ctx.lineTo(BUR.x + 1.5, TIP_Y);
        ctx.stroke();

        // Graduations: 0 at the top, 50 at the bottom (as on a real burette)
        ctx.font = '600 9px "Geist Mono", monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        for (let m = 0; m <= BURETTE_ML; m++) {
            const y = BUR.zero + m * BUR.perML;
            const major = m % 5 === 0;
            ctx.strokeStyle = major ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 255, 255, 0.4)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x0 + BUR.w, y + 0.5);
            ctx.lineTo(x0 + BUR.w - (major ? 9 : 5), y + 0.5);
            ctx.stroke();
            if (major) {
                ctx.fillStyle = 'rgba(220, 226, 255, 0.85)';
                ctx.fillText(String(m), x0 + BUR.w + 5, y);
            }
        }

        // Reading pointer
        if (reading() < BURETTE_ML) {
            ctx.fillStyle = '#8E9BFF';
            ctx.beginPath();
            ctx.moveTo(x0 - 4, level + 1);
            ctx.lineTo(x0 - 12, level - 4);
            ctx.lineTo(x0 - 12, level + 6);
            ctx.closePath();
            ctx.fill();
            ctx.font = '600 11px "Geist Mono", monospace';
            ctx.textAlign = 'right';
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(reading().toFixed(2), x0 - 15, level + 1);
        }
        ctx.textAlign = 'center';
        ctx.font = '600 10px Inter, sans-serif';
        ctx.fillStyle = 'rgba(220, 226, 255, 0.7)';
        ctx.fillText(`NaOH  ${state.cb.toFixed(2)} M`, BUR.x, BUR.top - 10);
        ctx.textAlign = 'left';

        // Tap (stopcock): handle across the tube when closed, along it when open
        ctx.fillStyle = '#C7CDFF';
        roundRect(BUR.x - 7, TAP_Y - 7, 14, 14, 4);
        ctx.fill();
        ctx.fillStyle = state.tapOpen ? '#51CF66' : '#FF8A8A';
        if (state.tapOpen) roundRect(BUR.x - 3, TAP_Y - 16, 6, 32, 3);
        else roundRect(BUR.x - 18, TAP_Y - 3, 36, 6, 3);
        ctx.fill();
    }

    function drawFlask(ph) {
        const top = liquidTop();
        const wave = Math.sin(performance.now() / 120) * 2.2 * swirl;
        const ind = indicatorColour(ph);

        // Liquid body following the flask walls
        ctx.save();
        ctx.beginPath();
        const steps = 12;
        for (let i = 0; i <= steps; i++) {
            const y = top + ((FLASK.bottom - top) * i) / steps;
            ctx.lineTo(FLASK.x - flaskHalf(y) + 2, y + (i === 0 ? wave : 0));
        }
        for (let i = steps; i >= 0; i--) {
            const y = top + ((FLASK.bottom - top) * i) / steps;
            ctx.lineTo(FLASK.x + flaskHalf(y) - 2, y - (i === 0 ? wave : 0));
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(190, 205, 255, 0.2)';
        ctx.fill();
        ctx.fillStyle = rgba(ind);
        ctx.fill();
        ctx.clip();

        // Local colour flashes where a drop landed
        flashes.forEach((f) => {
            const g = ctx.createRadialGradient(FLASK.x + f.x, top + 10, 2, FLASK.x + f.x, top + 10, 46);
            g.addColorStop(0, rgba(f.colour, f.life));
            g.addColorStop(1, rgba(f.colour, 0));
            ctx.fillStyle = g;
            ctx.fillRect(FLASK.x - 90, top - 10, 180, 80);
        });
        ctx.restore();

        // Surface line
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(FLASK.x - flaskHalf(top) + 2, top + wave);
        ctx.lineTo(FLASK.x + flaskHalf(top) - 2, top - wave);
        ctx.stroke();

        // Glass outline
        ctx.strokeStyle = 'rgba(220, 226, 255, 0.8)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(FLASK.x - FLASK.neckHalf - 3, FLASK.neckTop);
        ctx.lineTo(FLASK.x - FLASK.neckHalf, FLASK.neckTop + 3);
        ctx.lineTo(FLASK.x - FLASK.neckHalf, FLASK.neckBot);
        ctx.lineTo(FLASK.x - FLASK.baseHalf, FLASK.bottom - 4);
        ctx.quadraticCurveTo(FLASK.x - FLASK.baseHalf - 1, FLASK.bottom, FLASK.x - FLASK.baseHalf + 6, FLASK.bottom);
        ctx.lineTo(FLASK.x + FLASK.baseHalf - 6, FLASK.bottom);
        ctx.quadraticCurveTo(FLASK.x + FLASK.baseHalf + 1, FLASK.bottom, FLASK.x + FLASK.baseHalf, FLASK.bottom - 4);
        ctx.lineTo(FLASK.x + FLASK.neckHalf, FLASK.neckBot);
        ctx.lineTo(FLASK.x + FLASK.neckHalf, FLASK.neckTop + 3);
        ctx.lineTo(FLASK.x + FLASK.neckHalf + 3, FLASK.neckTop);
        ctx.stroke();
        // Highlight
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(FLASK.x - FLASK.neckHalf - 8, FLASK.neckBot + 14);
        ctx.lineTo(FLASK.x - FLASK.baseHalf + 14, FLASK.bottom - 14);
        ctx.stroke();

        // Label
        const acidLabel = state.acid === 'weak' ? 'CH₃COOH' : 'HCl';
        const conc = state.unknown ? '? M' : `${acidConc().toFixed(2)} M`;
        ctx.font = '600 10px Inter, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(220, 226, 255, 0.75)';
        ctx.fillText(`${acidLabel}  ${conc} · ${state.va} mL`, FLASK.x + FLASK.baseHalf + 10, FLASK.bottom - 30);
    }

    function drawDrops() {
        const top = liquidTop();
        ctx.fillStyle = 'rgba(200, 214, 255, 0.9)';
        drops.forEach((d) => {
            const y = TIP_Y + 4 + d.y;
            ctx.beginPath();
            ctx.moveTo(BUR.x, y - 5);
            ctx.quadraticCurveTo(BUR.x + 3.5, y + 1, BUR.x, y + 3.5);
            ctx.quadraticCurveTo(BUR.x - 3.5, y + 1, BUR.x, y - 5);
            ctx.fill();
        });
        // A fast flow is a thin stream rather than separate drops
        if (state.tapOpen && state.rate >= 0.6) {
            ctx.strokeStyle = 'rgba(200, 214, 255, 0.55)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(BUR.x, TIP_Y);
            ctx.lineTo(BUR.x, top);
            ctx.stroke();
        }
    }

    // ---------------- Drawing: pH meter, indicator scale, status ----------------
    function drawPanel(ph) {
        const px = 448;
        const pw = 290;
        const ind = INDICATORS[state.indicator];

        // pH meter
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        ctx.lineWidth = 1;
        roundRect(px, 34, pw, 128, 14);
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.font = '500 10px "Geist Mono", monospace';
        ctx.fillStyle = 'rgba(220, 226, 255, 0.6)';
        ctx.fillText(tr('pH METER', 'جهاز قياس pH'), px + 16, 58);
        ctx.font = '600 52px "Geist Mono", monospace';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(ph.toFixed(2), px + 16, 118);
        // Colour swatch of the flask
        const c = indicatorColour(ph);
        ctx.fillStyle = 'rgba(190, 205, 255, 0.2)';
        roundRect(px + pw - 66, 72, 48, 48, 12);
        ctx.fill();
        ctx.fillStyle = rgba(c);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.stroke();
        ctx.font = '500 11px Inter, sans-serif';
        ctx.fillStyle = 'rgba(220, 226, 255, 0.75)';
        const cname = colourName(ph);
        ctx.fillText(`${tr(ind.en, ind.ar)} · ${tr(cname, COLOUR_AR[cname])}`, px + 16, 146);

        // Indicator colour across the pH scale
        const sy = 196;
        const sx = px + 8;
        const sw = pw - 16;
        ctx.font = '500 10px "Geist Mono", monospace';
        ctx.fillStyle = 'rgba(220, 226, 255, 0.6)';
        ctx.fillText(tr('INDICATOR COLOUR vs pH', 'لون الكاشف مقابل pH'), px + 8, sy - 10);
        for (let i = 0; i < sw; i++) {
            const p = (14 * i) / sw;
            ctx.fillStyle = 'rgba(190, 205, 255, 0.2)';
            ctx.fillRect(sx + i, sy, 1.5, 18);
            ctx.fillStyle = rgba(indicatorColour(p));
            ctx.fillRect(sx + i, sy, 1.5, 18);
        }
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.strokeRect(sx + 0.5, sy + 0.5, sw, 18);
        ctx.fillStyle = 'rgba(220, 226, 255, 0.7)';
        ctx.textAlign = 'center';
        for (let p = 0; p <= 14; p += 2) ctx.fillText(String(p), sx + (sw * p) / 14, sy + 32);
        // Transition range bracket
        const rx0 = sx + (sw * ind.low) / 14;
        const rx1 = sx + (sw * ind.high) / 14;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.beginPath();
        ctx.moveTo(rx0, sy - 3); ctx.lineTo(rx0, sy - 6); ctx.lineTo(rx1, sy - 6); ctx.lineTo(rx1, sy - 3);
        ctx.stroke();
        // Current pH marker
        const mx = sx + (sw * Math.max(0, Math.min(14, ph))) / 14;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(mx, sy + 19);
        ctx.lineTo(mx - 6, sy + 27);
        ctx.lineTo(mx + 6, sy + 27);
        ctx.closePath();
        ctx.fill();

        // Status
        ctx.textAlign = 'left';
        let title;
        let detail;
        let colour = '#FFFFFF';
        if (state.empty) {
            title = tr('Burette empty', 'السحاحة فارغة');
            detail = tr('Press "Refill Burette" to continue.', 'اضغط «إعادة ملء السحاحة» للمتابعة.');
            colour = '#FFB3B3';
        } else if (state.full) {
            title = tr('Titration complete', 'اكتملت المعايرة');
            detail = tr('Far past the end point. Press Reset.', 'تجاوزت نقطة النهاية كثيرًا. اضغط إعادة الضبط.');
        } else if (state.endPoint !== null) {
            title = tr('End point reached', 'تم الوصول إلى نقطة النهاية');
            detail = tr(`Colour changed at ${state.endPoint.toFixed(2)} mL of NaOH.`, `تغيّر اللون عند ${state.endPoint.toFixed(2)} mL من NaOH.`);
            colour = '#8CE99A';
        } else if (state.tapOpen) {
            title = tr('Titrating…', 'جارٍ التنقيط…');
            detail = tr('Watch the flask for a permanent colour change.', 'راقب الدورق حتى يتغيّر اللون تغيّرًا دائمًا.');
        } else {
            title = tr('Ready', 'جاهز');
            detail = tr('Open the tap or add the base drop by drop.', 'افتح الصنبور أو أضف القاعدة قطرة قطرة.');
        }
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        roundRect(px, 262, pw, 74, 14);
        ctx.fill();
        ctx.stroke();
        ctx.font = '600 15px Inter, sans-serif';
        ctx.fillStyle = colour;
        ctx.fillText(title, px + 16, 292);
        ctx.font = '400 11.5px Inter, sans-serif';
        ctx.fillStyle = 'rgba(220, 226, 255, 0.75)';
        ctx.fillText(detail, px + 16, 316);

        // Live mole balance
        const nA = acidConc() * state.va;
        const nB = state.cb * state.added;
        ctx.font = '500 10px "Geist Mono", monospace';
        ctx.fillStyle = 'rgba(220, 226, 255, 0.6)';
        ctx.fillText(tr('MOLE BALANCE (mmol)', 'موازنة المولات (mmol)'), px + 8, 368);
        const bar = (y, label, value, max, col) => {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
            roundRect(px + 70, y - 9, pw - 140, 12, 6);
            ctx.fill();
            ctx.fillStyle = col;
            roundRect(px + 70, y - 9, Math.max(6, ((pw - 140) * Math.min(value, max)) / max), 12, 6);
            ctx.fill();
            ctx.fillStyle = 'rgba(220, 226, 255, 0.85)';
            ctx.font = '600 11px "Geist Mono", monospace';
            ctx.textAlign = 'left';
            ctx.fillText(label, px + 8, y + 1);
            ctx.textAlign = 'right';
            ctx.fillText(value === null ? '?' : value.toFixed(3), px + pw - 4, y + 1);
            ctx.textAlign = 'left';
        };
        const scale = Math.max(nA, nB, 0.001) * 1.05;
        bar(392, 'H₃O⁺', state.unknown ? null : nA, scale, '#FF8A8A');
        if (state.unknown) {
            ctx.fillStyle = 'rgba(255, 138, 138, 0.25)';
            roundRect(px + 70, 383, pw - 140, 12, 6);
            ctx.fill();
        }
        bar(416, 'OH⁻', nB, scale, '#8E9BFF');
    }

    function draw() {
        const w = canvas.width / dpr;
        const h = canvas.height / dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = '#0B1038';
        ctx.fillRect(0, 0, w, h);

        ctx.save();
        ctx.translate(offX, offY);
        ctx.scale(fit, fit);
        const ph = solvePH(state.added);
        if (portrait) ctx.translate(-12, 0);
        drawStand();
        drawFlask(ph);
        drawDrops();
        drawBurette();
        if (portrait) ctx.translate(12 - 448 + 95, 500);
        drawPanel(ph);
        ctx.restore();
    }

    // ---------------- Graphs (below the canvas) ----------------
    function palette(el) {
        const pageDark = document.documentElement.getAttribute('data-mode') === 'dark';
        const dark = pageDark || !(el && el.closest('.on-light'));
        return {
            axis: dark ? 'rgba(163, 169, 214, 0.45)' : 'rgba(84, 90, 140, 0.35)',
            grid: dark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(34, 40, 110, 0.07)',
            text: dark ? '#A3A9D6' : '#6B7099',
            line: dark ? '#8E9BFF' : '#3B4CF0',
            faint: dark ? 'rgba(142, 155, 255, 0.35)' : 'rgba(59, 76, 240, 0.3)',
            mark: dark ? 'rgba(255, 255, 255, 0.5)' : 'rgba(13, 15, 31, 0.45)',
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

    function axes(g, c, box, xMax, yMax, yTicks, xLabel) {
        g.strokeStyle = c.grid;
        g.lineWidth = 1;
        g.font = '10px Inter, sans-serif';
        g.fillStyle = c.text;
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        yTicks.forEach((t) => {
            const y = Math.round(box.y + box.h - (t / yMax) * box.h) + 0.5;
            g.beginPath(); g.moveTo(box.x, y); g.lineTo(box.x + box.w, y); g.stroke();
            g.fillText(String(t), box.x - 4, y);
        });
        g.strokeStyle = c.axis;
        g.beginPath();
        g.moveTo(box.x + 0.5, box.y);
        g.lineTo(box.x + 0.5, box.y + box.h + 0.5);
        g.lineTo(box.x + box.w, box.y + box.h + 0.5);
        g.stroke();
        g.textAlign = 'center';
        g.textBaseline = 'alphabetic';
        const step = xMax <= 30 ? 5 : xMax <= 80 ? 10 : 25;
        for (let v = 0; v <= xMax + 1e-6; v += step) {
            g.fillText(String(v), box.x + (v / xMax) * box.w, box.y + box.h + 13);
        }
        g.textAlign = 'right';
        g.fillText(xLabel, box.x + box.w, box.y + box.h + 25);
    }

    function vmarker(g, c, box, xMax, v, label) {
        const x = box.x + (v / xMax) * box.w;
        g.strokeStyle = c.mark;
        g.setLineDash([4, 4]);
        g.beginPath(); g.moveTo(x, box.y); g.lineTo(x, box.y + box.h); g.stroke();
        g.setLineDash([]);
        g.fillStyle = c.text;
        g.textAlign = 'left';
        g.fillText(label, x + 3, box.y + 9);
    }

    function drawGraphs() {
        if (!state.showGraphs) return;
        const cv = curve();
        const xMax = cv.xMax;
        const veq = eqVolume();
        const reveal = !state.unknown;

        // Titration curve
        {
            const { g, w, h } = prepare(curveCanvas);
            if (w > 40 && h > 40) {
                const c = palette(curveCanvas);
                const box = { x: 24, y: 6, w: w - 34, h: h - 36 };
                const ind = INDICATORS[state.indicator];
                // Indicator transition band
                const ib = ind.stops[2];
                g.fillStyle = `rgba(${ib[0]}, ${ib[1]}, ${ib[2]}, 0.14)`;
                const y1 = box.y + box.h - (ind.high / 14) * box.h;
                const y0 = box.y + box.h - (ind.low / 14) * box.h;
                g.fillRect(box.x, y1, box.w, y0 - y1);
                axes(g, c, box, xMax, 14, [0, 7, 14], 'V (mL)');

                const px = (v) => box.x + (v / xMax) * box.w;
                const py = (p) => box.y + box.h - (Math.max(0, Math.min(14, p)) / 14) * box.h;
                if (reveal) {
                    vmarker(g, c, box, xMax, veq, 'Vₑq');
                    if (state.acid === 'weak') vmarker(g, c, box, xMax, veq / 2, '½Vₑq');
                    if (state.showTheory) {
                        g.strokeStyle = c.faint;
                        g.setLineDash([3, 4]);
                        g.lineWidth = 1.4;
                        g.beginPath();
                        cv.pts.forEach(([v, p], i) => (i ? g.lineTo(px(v), py(p)) : g.moveTo(px(v), py(p))));
                        g.stroke();
                        g.setLineDash([]);
                    }
                }
                // Measured part (up to the volume added)
                g.strokeStyle = c.line;
                g.lineWidth = 2;
                g.lineJoin = 'round';
                g.beginPath();
                let started = false;
                for (const [v, p] of cv.pts) {
                    if (v > state.added) break;
                    if (started) g.lineTo(px(v), py(p)); else { g.moveTo(px(v), py(p)); started = true; }
                }
                const phNow = solvePH(state.added);
                if (started) g.lineTo(px(state.added), py(phNow));
                g.stroke();
                g.fillStyle = c.line;
                g.beginPath();
                g.arc(px(state.added), py(phNow), 3.5, 0, Math.PI * 2);
                g.fill();
                if (state.endPoint !== null) vmarker(g, c, box, xMax, state.endPoint, tr('end', 'النهاية'));
            }
        }

        // Slope ΔpH/ΔV of the measured part
        {
            const { g, w, h } = prepare(slopeCanvas);
            if (w > 40 && h > 40) {
                const c = palette(slopeCanvas);
                const box = { x: 24, y: 6, w: w - 34, h: h - 36 };
                const pts = cv.pts;
                const slope = [];
                for (let i = 1; i < pts.length; i++) {
                    if (pts[i][0] > state.added) break;
                    slope.push([(pts[i][0] + pts[i - 1][0]) / 2, (pts[i][1] - pts[i - 1][1]) / (pts[i][0] - pts[i - 1][0])]);
                }
                const peak = Math.max(1, ...slope.map((s) => s[1]));
                const yMax = Math.ceil(peak * 1.15);
                const t = yMax <= 4 ? [0, yMax] : [0, Math.round(yMax / 2), yMax];
                axes(g, c, box, xMax, yMax, t, 'V (mL)');
                if (reveal) vmarker(g, c, box, xMax, veq, 'Vₑq');
                if (slope.length > 1) {
                    g.strokeStyle = c.line;
                    g.lineWidth = 1.8;
                    g.beginPath();
                    slope.forEach(([v, s], i) => {
                        const x = box.x + (v / xMax) * box.w;
                        const y = box.y + box.h - (Math.min(s, yMax) / yMax) * box.h;
                        if (i) g.lineTo(x, y); else g.moveTo(x, y);
                    });
                    g.stroke();
                }
            }
        }
    }

    // ---------------- Main loop ----------------
    function frame(now) {
        // Flow follows real time even when the frame rate drops (up to a 0.5 s gap,
        // e.g. after the tab was in the background).
        const flowDt = lastFrame ? Math.min((now - lastFrame) / 1000, 0.5) : 0.016;
        const dt = Math.min(flowDt, 0.05);       // animation step
        lastFrame = now;

        if (state.tapOpen) {
            addBase(state.rate * flowDt);
            // Visual drops: one per 0.05 mL, at most ~12 a second
            dropTimer += dt;
            const interval = Math.max(1 / 12, DROP_ML / state.rate);
            if (dropTimer >= interval) {
                dropTimer = 0;
                spawnDrop();
            }
        }

        const fall = liquidTop() - TIP_Y - 4;
        drops.forEach((d) => {
            d.vy += 900 * dt;
            d.y += d.vy * dt;
        });
        const landed = drops.filter((d) => d.y >= fall);
        drops = drops.filter((d) => d.y < fall);
        landed.forEach(onDropLanded);

        flashes.forEach((f) => { f.life -= dt * 1.4; });
        flashes = flashes.filter((f) => f.life > 0);
        swirl = Math.max(0, swirl - dt * 0.6);

        draw();
        requestAnimationFrame(frame);
    }

    window.addEventListener('resize', resize);
    if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas.parentElement);
    // Canvas text follows the language toggle on the next frame; graphs need a redraw.
    const langBtn = $('langToggle');
    if (langBtn) langBtn.addEventListener('click', () => setTimeout(drawGraphs, 0));
    const modeBtn = $('modeToggle');
    if (modeBtn) modeBtn.addEventListener('click', () => setTimeout(drawGraphs, 0));

    resize();
    refresh();
    requestAnimationFrame(frame);
})();
