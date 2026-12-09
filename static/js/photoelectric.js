/* =========================================================
   VX Simulator — Photoelectric effect
   Photon energy E = hc/λ (in eV, E = 1239.84 / λ[nm]). One photon frees one
   electron if E > φ, with kinetic energy between 0 and KEmax = E − φ
   (a uniform spread is used). With a voltage V across the tube, an
   electron reaches the collector if KE + eV > 0, so the current is
       I = I_sat                       for V ≥ 0
       I = I_sat · (1 − |V| / KEmax)   for −KEmax < V < 0
       I = 0                           for V ≤ −V₀ (V₀ = KEmax / e)
   The drawn electrons obey the same energy rule, so the picture and the
   ammeter always agree.
   ========================================================= */
(function () {
    const HC = 1239.84;          // eV·nm
    const H_EV = 4.1357e-15;     // Planck constant in eV·s
    const C = 2.998e8;
    const I_SAT_MAX = 2.0;       // μA at 100 % intensity
    const METALS = {
        sodium: { phi: 2.28, en: 'Sodium', ar: 'الصوديوم', col: '#C9CEE6' },
        potassium: { phi: 2.3, en: 'Potassium', ar: 'البوتاسيوم', col: '#D7DCEB' },
        calcium: { phi: 2.87, en: 'Calcium', ar: 'الكالسيوم', col: '#E6E8F0' },
        zinc: { phi: 4.33, en: 'Zinc', ar: 'الخارصين', col: '#AEB6CC' },
        copper: { phi: 4.7, en: 'Copper', ar: 'النحاس', col: '#D9895B' },
        platinum: { phi: 5.65, en: 'Platinum', ar: 'البلاتين', col: '#E4E4E4' },
    };

    const $ = (id) => document.getElementById(id);
    const canvas = $('canvas');
    const ctx = canvas.getContext('2d');
    window.addEventListener('load', () => {
        setTimeout(() => $('loadingScreen').classList.add('hidden'), 800);
    });
    const isAr = () => window.VXi18n && window.VXi18n.language === 'ar';
    const tr = (en, ar) => (isAr() ? ar : en);

    const st = {
        lambda: 400,
        intensity: 60,
        V: 0,
        metal: 'sodium',
        mystery: false,
        hiddenPhi: 3.1,
        photons: true,
        graphs: true,
        guess: null,
        points: [],          // measured [f (×10¹⁴ Hz), KEmax (eV)]
        sweep: null,         // animation of the voltage towards −V₀
    };
    let electrons = [];
    let photons = [];
    let spawnE = 0;
    let spawnP = 0;

    // ---------------- Physics ----------------
    const phi = () => (st.mystery ? st.hiddenPhi : METALS[st.metal].phi);
    const photonE = () => HC / st.lambda;                          // eV
    const freq14 = () => C / (st.lambda * 1e-9) / 1e14;            // ×10¹⁴ Hz
    const keMax = () => Math.max(0, photonE() - phi());            // eV
    const emits = () => photonE() > phi() && st.intensity > 0;
    function fraction(V) {
        const k = keMax();
        if (k <= 0) return 0;
        if (V >= 0) return 1;
        return Math.max(0, 1 - -V / k);
    }
    const current = (V) => (emits() ? I_SAT_MAX * (st.intensity / 100) * fraction(V) : 0);

    // Approximate colour of a wavelength (outside 380–750 nm it is drawn as UV / IR).
    function waveColour(nm, alpha) {
        let r = 0, g = 0, b = 0;
        if (nm < 380) { r = 0.56; g = 0.36; b = 1; }
        else if (nm < 440) { r = -(nm - 440) / 60; b = 1; }
        else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
        else if (nm < 510) { g = 1; b = -(nm - 510) / 20; }
        else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
        else if (nm < 645) { r = 1; g = -(nm - 645) / 65; }
        else if (nm <= 750) { r = 1; }
        else { r = 0.55; g = 0.08; b = 0.08; }
        return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${alpha})`;
    }
    const band = () => (st.lambda < 380 ? 'UV' : st.lambda > 750 ? 'IR' : '');

    // ---------------- Controls ----------------
    function bind(id, key, fmt, after) {
        $(id).addEventListener('input', (e) => {
            st[key] = parseFloat(e.target.value);
            $(id + 'Display').textContent = fmt(st[key]);
            st.sweep = null;
            if (after) after();
            refresh();
        });
    }
    bind('wavelength', 'lambda', (v) => `${v} nm${band() ? ' (' + band() + ')' : ''}`, () => { recordPoint(); setChip(); });
    bind('intensity', 'intensity', (v) => `${v} %`);
    bind('voltage', 'V', (v) => `${v > 0 ? '+' : ''}${v.toFixed(2)} V`);
    $('metal').addEventListener('change', (e) => { st.metal = e.target.value; st.points = []; electrons = []; recordPoint(); refresh(); });
    $('showPhotons').addEventListener('change', (e) => { st.photons = e.target.checked; });
    $('showGraphs').addEventListener('change', (e) => {
        st.graphs = e.target.checked;
        $('telemetryStrip').classList.toggle('is-hidden', !st.graphs);
        drawGraphs();
    });
    $('mystery').addEventListener('change', (e) => {
        st.mystery = e.target.checked;
        if (st.mystery) {
            st.hiddenPhi = Math.round((1.9 + Math.random() * 3) * 20) / 20;     // 1.90 – 4.90 eV, steps of 0.05
            $('metalGroup').hidden = true;
            $('guessGroup').hidden = false;
            $('guessInput').value = '';
            st.guess = null;
        } else {
            $('metalGroup').hidden = false;
            $('guessGroup').hidden = true;
        }
        st.points = [];
        electrons = [];
        recordPoint();
        showGuess();
        refresh();
    });

    function setChip() {
        $('colourChip').style.background = waveColour(st.lambda, 1);
    }

    function setVoltage(v) {
        st.V = v;
        $('voltage').value = Math.round(v / 0.05) * 0.05;
        $('voltageDisplay').textContent = `${v > 0 ? '+' : ''}${v.toFixed(2)} V`;
    }

    // "Find V₀": lower the voltage smoothly until the current just reaches zero.
    $('stopBtn').addEventListener('click', () => {
        if (!emits()) { st.sweep = { none: true, t: 2.5 }; refresh(); return; }
        st.sweep = { from: st.V, to: -keMax(), start: performance.now() };
    });
    $('resetBtn').addEventListener('click', () => {
        st.sweep = null;
        setVoltage(0);
        st.points = [];
        electrons = [];
        recordPoint();
        refresh();
    });

    function recordPoint() {
        if (keMax() <= 0) return;
        const f = freq14();
        st.points = st.points.filter((p) => Math.abs(p[0] - f) > 0.05);
        st.points.push([f, keMax()]);
        if (st.points.length > 12) st.points.shift();
    }

    // ---------------- Unknown metal: answer check ----------------
    function check() {
        const v = parseFloat($('guessInput').value);
        if (!Number.isFinite(v)) st.guess = { key: 'empty' };
        else {
            const err = Math.abs(v - st.hiddenPhi);
            st.guess = { key: err <= 0.06 ? 'good' : err <= 0.25 ? 'close' : 'bad' };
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
        if (!g) t = tr('Find V₀ (current = 0), then φ = hf − eV₀. Use E = 1240 / λ eV.', 'أوجد V₀ (عندما ينعدم التيار)، ثم φ = hf − eV₀. استخدم E = 1240 / λ eV.');
        else if (g.key === 'empty') t = tr('Type your answer in eV.', 'اكتب إجابتك بوحدة eV.');
        else if (g.key === 'good') { el.classList.add('is-good'); t = tr(`Correct! φ = ${st.hiddenPhi.toFixed(2)} eV.`, `إجابة صحيحة! φ = ${st.hiddenPhi.toFixed(2)} eV.`); }
        else if (g.key === 'close') { el.classList.add('is-close'); t = tr('Close. Check your photon energy and read V₀ exactly where the current becomes zero.', 'قريبة. راجع طاقة الفوتون واقرأ V₀ عند انعدام التيار تمامًا.'); }
        else { el.classList.add('is-bad'); t = tr('Not quite. φ = 1240/λ − V₀ (λ in nm, answer in eV).', 'ليست صحيحة. φ = 1240/λ − V₀ (λ بالنانومتر والإجابة بالإلكترون فولت).'); }
        el.textContent = t;
    }

    // ---------------- Readouts ----------------
    function setText(id, text) {
        const el = $(id);
        if (el.dataset.en !== text) { el.dataset.en = text; el.textContent = text; }
    }
    function stage() {
        if (st.intensity === 0) return 'The lamp is off';
        if (!emits()) return 'No electrons: photon energy is below the work function';
        if (current(st.V) === 0) return 'The reverse voltage stops every electron';
        if (st.V >= 0) return 'Saturation: every freed electron is collected';
        return 'The reverse voltage stops the slower electrons';
    }
    function refresh() {
        const hide = st.mystery;
        setText('freqStat', `${freq14().toFixed(2)} × 10¹⁴ Hz`);
        setText('photonStat', `${photonE().toFixed(2)} eV`);
        setText('thresholdStat', hide ? 'Hidden' : `${(HC / phi()).toFixed(0)} nm`);
        setText('phiStat', hide ? 'Hidden' : `${phi().toFixed(2)} eV`);
        setText('keStat', hide ? 'Hidden' : emits() || photonE() > phi() ? `${keMax().toFixed(2)} eV` : '0 eV');
        setText('v0Stat', hide ? 'Hidden' : photonE() > phi() ? `${keMax().toFixed(2)} V` : '—');
        setText('currentStat', `${current(st.V).toFixed(3)} μA`);
        setText('stageStat', stage());
        drawGraphs();
    }

    // ---------------- Drawing ----------------
    const W = 790;
    const H = 520;
    const CATH_X = 210;
    const ANODE_X = 600;
    const PLATE_TOP = 168;
    const PLATE_BOT = 318;
    const LAMP = { x: 92, y: 66 };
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

    const target = { x: CATH_X, y: (PLATE_TOP + PLATE_BOT) / 2 };

    function drawApparatus() {
        // Vacuum tube
        ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
        ctx.strokeStyle = 'rgba(220, 226, 255, 0.45)';
        ctx.lineWidth = 1.5;
        roundRect(165, 140, 470, 206, 60);
        ctx.fill();
        ctx.stroke();
        text(tr('VACUUM', 'فراغ'), 400, 334, { align: 'center', font: '500 9.5px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.35)' });

        // Light beam
        const a = 0.08 + 0.5 * (st.intensity / 100);
        if (st.intensity > 0) {
            ctx.fillStyle = waveColour(st.lambda, a * 0.5);
            ctx.beginPath();
            ctx.moveTo(LAMP.x + 10, LAMP.y + 12);
            ctx.lineTo(LAMP.x + 28, LAMP.y - 2);
            ctx.lineTo(CATH_X, PLATE_BOT - 20);
            ctx.lineTo(CATH_X, PLATE_TOP + 20);
            ctx.closePath();
            ctx.fill();
        }
        // Lamp
        ctx.fillStyle = '#3A4596';
        roundRect(LAMP.x - 34, LAMP.y - 22, 56, 36, 8);
        ctx.fill();
        ctx.fillStyle = st.intensity > 0 ? waveColour(st.lambda, 0.95) : '#20275E';
        ctx.beginPath();
        ctx.arc(LAMP.x + 16, LAMP.y - 2, 12, 0, Math.PI * 2);
        ctx.fill();
        text(`λ = ${st.lambda} nm ${band()}`, LAMP.x - 34, LAMP.y + 34, { font: '600 11px "Geist Mono", monospace', color: '#FFFFFF' });
        text(`hf = ${photonE().toFixed(2)} eV`, LAMP.x - 34, LAMP.y + 50, { font: '600 11px "Geist Mono", monospace', color: waveColour(Math.max(400, Math.min(700, st.lambda)), 1) });

        // Photons (wave packets travelling along the beam)
        if (st.photons) {
            photons.forEach((p) => {
                const x = LAMP.x + 22 + (target.x - LAMP.x - 22) * p.t;
                const y = LAMP.y + (p.ty - LAMP.y) * p.t;
                const ang = Math.atan2(p.ty - LAMP.y, target.x - LAMP.x);
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(ang);
                ctx.strokeStyle = waveColour(st.lambda, 0.95);
                ctx.lineWidth = 1.8;
                ctx.beginPath();
                const wl = 3 + (st.lambda / 800) * 7;    // longer wavelength, longer wiggle
                for (let i = -12; i <= 12; i++) {
                    const yy = Math.sin((i / wl) * Math.PI * 2) * 3.2 * Math.exp(-(i * i) / 80);
                    if (i === -12) ctx.moveTo(i, yy); else ctx.lineTo(i, yy);
                }
                ctx.stroke();
                ctx.restore();
            });
        }

        // Plates
        const m = st.mystery ? { col: '#9AA0B8' } : METALS[st.metal];
        ctx.fillStyle = m.col;
        ctx.fillRect(CATH_X - 12, PLATE_TOP, 12, PLATE_BOT - PLATE_TOP);
        ctx.fillStyle = '#6B7186';
        ctx.fillRect(ANODE_X, PLATE_TOP, 10, PLATE_BOT - PLATE_TOP);
        text(st.mystery ? tr('Unknown metal', 'فلز مجهول') : tr(METALS[st.metal].en, METALS[st.metal].ar), CATH_X - 6, PLATE_TOP - 10, { align: 'center', font: '600 11px Inter, sans-serif', color: '#FFFFFF' });
        text(tr('Collector', 'المجمّع'), ANODE_X + 5, PLATE_TOP - 10, { align: 'center', font: '600 11px Inter, sans-serif', color: '#FFFFFF' });
        // Polarity signs
        if (Math.abs(st.V) >= 0.01) {
            const cathPos = st.V < 0;
            text(cathPos ? '+' : '−', CATH_X - 28, PLATE_TOP + 20, { font: '700 16px Inter', color: cathPos ? '#FF6B6B' : '#6CB4FF', align: 'center' });
            text(cathPos ? '−' : '+', ANODE_X + 26, PLATE_TOP + 20, { font: '700 16px Inter', color: cathPos ? '#6CB4FF' : '#FF6B6B', align: 'center' });
        }

        // Electrons
        electrons.forEach((e) => {
            const x = CATH_X + 2 + e.x * (ANODE_X - CATH_X - 4);
            const g = ctx.createRadialGradient(x, e.y, 0, x, e.y, 8);
            g.addColorStop(0, 'rgba(108, 180, 255, 0.8)');
            g.addColorStop(1, 'rgba(108, 180, 255, 0)');
            ctx.fillStyle = g;
            ctx.beginPath(); ctx.arc(x, e.y, 8, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#DCEBFF';
            ctx.beginPath(); ctx.arc(x, e.y, 2.6, 0, Math.PI * 2); ctx.fill();
        });

        // Circuit: wires, power supply and ammeter
        ctx.strokeStyle = 'rgba(199, 205, 255, 0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(CATH_X - 6, PLATE_BOT); ctx.lineTo(CATH_X - 6, 430); ctx.lineTo(330, 430);
        ctx.moveTo(470, 430); ctx.lineTo(ANODE_X + 5, 430); ctx.lineTo(ANODE_X + 5, PLATE_BOT);
        ctx.stroke();
        // Supply
        ctx.fillStyle = '#20275E';
        roundRect(330, 410, 70, 40, 8);
        ctx.fill();
        ctx.strokeStyle = 'rgba(199, 205, 255, 0.6)';
        ctx.stroke();
        text(`${st.V > 0 ? '+' : ''}${st.V.toFixed(2)} V`, 365, 435, { align: 'center', font: '700 12px "Geist Mono", monospace', color: '#FFFFFF' });
        // Ammeter
        ctx.fillStyle = '#20275E';
        ctx.beginPath(); ctx.arc(435, 430, 24, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(199, 205, 255, 0.6)';
        ctx.stroke();
        ctx.strokeStyle = 'rgba(199, 205, 255, 0.6)';
        ctx.beginPath(); ctx.moveTo(400, 430); ctx.lineTo(411, 430); ctx.stroke();
        const I = current(st.V);
        const na = Math.PI * 1.25 + (I / I_SAT_MAX) * Math.PI * 0.5;
        ctx.strokeStyle = '#FFB86B';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(435, 436); ctx.lineTo(435 + Math.cos(na) * 18, 436 + Math.sin(na) * 18); ctx.stroke();
        text('A', 435, 448, { align: 'center', font: '700 9px Inter', color: 'rgba(220, 226, 255, 0.7)' });
        text(`I = ${I.toFixed(3)} μA`, 470, 470, { align: 'center', font: '700 12px "Geist Mono", monospace', color: '#FFB86B' });
    }

    function drawEnergyPanel() {
        const x0 = 600, y0 = 14, w = 172, h = 118;
        roundRect(x0, y0, w, h, 12);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        ctx.lineWidth = 1;
        ctx.stroke();
        text(tr('ENERGY (eV)', 'الطاقة (eV)'), x0 + 12, y0 + 18, { font: '500 9.5px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.6)' });
        const E = photonE();
        const p = phi();
        const scale = 70 / Math.max(E, p, 6.5);
        const base = y0 + h - 12;
        // photon column
        const bx = x0 + 22;
        ctx.fillStyle = waveColour(Math.max(400, Math.min(700, st.lambda)), 0.9);
        ctx.fillRect(bx, base - E * scale, 34, E * scale);
        text('hf', bx + 17, base - E * scale - 4, { align: 'center', font: '600 10px "Geist Mono", monospace', color: '#FFFFFF' });
        // φ + KE column
        const cx = x0 + 100;
        ctx.fillStyle = '#6B7186';
        ctx.fillRect(cx, base - p * scale, 34, p * scale);
        text(st.mystery ? 'φ ?' : 'φ', cx + 17, base - (p * scale) / 2 + 4, { align: 'center', font: '600 10px "Geist Mono", monospace', color: '#FFFFFF' });
        if (E > p) {
            ctx.fillStyle = '#51CF66';
            ctx.fillRect(cx, base - E * scale, 34, (E - p) * scale);
            text('KE', cx + 17, base - E * scale - 4, { align: 'center', font: '600 10px "Geist Mono", monospace', color: '#8CE99A' });
        } else {
            text('✕', bx + 50, base - 30, { align: 'center', font: '700 16px Inter', color: '#FF8A8A' });
        }
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.beginPath(); ctx.moveTo(x0 + 12, base + 0.5); ctx.lineTo(x0 + w - 12, base + 0.5); ctx.stroke();
    }

    function drawStatus() {
        const sg = stage();
        let msg;
        let col = '#FFFFFF';
        if (st.sweep && st.sweep.none) { msg = tr('There is no current to stop: no electrons are being freed.', 'لا يوجد تيار لإيقافه: لا تتحرر أي إلكترونات.'); col = '#FFB3B3'; }
        else if (sg === 'The lamp is off') msg = tr('The lamp is off. Turn up the intensity.', 'المصباح مطفأ. زِد الشدة.');
        else if (sg.startsWith('No electrons')) { msg = tr('No electrons escape: each photon has less energy than the work function. A brighter light will not help, only a shorter wavelength.', 'لا تتحرر إلكترونات: طاقة كل فوتون أقل من دالة الشغل. زيادة السطوع لا تفيد، بل طول موجي أقصر.'); col = '#FFB3B3'; }
        else if (sg.startsWith('The reverse voltage stops every')) { msg = tr(`The current is zero: V = −V₀, so eV₀ = KEmax = ${st.mystery ? '?' : keMax().toFixed(2) + ' eV'}.`, `التيار صفر: V = −V₀، لذلك eV₀ = KEmax = ${st.mystery ? '?' : keMax().toFixed(2) + ' eV'}.`); col = '#8CE99A'; }
        else if (sg.startsWith('Saturation')) msg = tr('Each photon frees one electron. More intensity means more electrons and more current, but not faster electrons.', 'كل فوتون يحرّر إلكترونًا واحدًا. زيادة الشدة تعني إلكترونات أكثر وتيارًا أكبر، لكن ليس إلكترونات أسرع.');
        else msg = tr('The reverse voltage turns back the slower electrons. Lower it until the current just reaches zero.', 'يعيد الجهد العكسي الإلكترونات الأبطأ. اخفضه حتى ينعدم التيار تمامًا.');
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
        drawApparatus();
        drawEnergyPanel();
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
            point: dark ? '#FFB86B' : '#E8590C',
            faint: dark ? 'rgba(142, 155, 255, 0.35)' : 'rgba(59, 76, 240, 0.3)',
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
    function axes(g, c, box, x0, x1, y0, y1, xTicks, yTicks, xLabel, yLabel) {
        const px = (x) => box.x + ((x - x0) / (x1 - x0)) * box.w;
        const py = (y) => box.y + box.h - ((y - y0) / (y1 - y0)) * box.h;
        g.font = '10px Inter, sans-serif';
        g.lineWidth = 1;
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        yTicks.forEach((t) => {
            g.strokeStyle = t === 0 ? c.axis : c.grid;
            g.beginPath(); g.moveTo(box.x, Math.round(py(t)) + 0.5); g.lineTo(box.x + box.w, Math.round(py(t)) + 0.5); g.stroke();
            g.fillStyle = c.text;
            g.fillText(String(t), box.x - 4, py(t));
        });
        g.textAlign = 'center';
        g.textBaseline = 'alphabetic';
        xTicks.forEach((t) => {
            g.strokeStyle = t === 0 ? c.axis : c.grid;
            g.beginPath(); g.moveTo(Math.round(px(t)) + 0.5, box.y); g.lineTo(Math.round(px(t)) + 0.5, box.y + box.h); g.stroke();
            g.fillStyle = c.text;
            g.fillText(String(t), px(t), box.y + box.h + 13);
        });
        g.textAlign = 'right';
        g.fillText(xLabel, box.x + box.w, box.y + box.h + 25);
        g.textAlign = 'left';
        g.fillText(yLabel, box.x + 4, box.y + 9);
        return { px, py };
    }

    function drawGraphs() {
        if (!st.graphs) return;
        // Current against voltage
        {
            const el = $('ivGraph');
            const { g, w, h } = prepare(el);
            if (w > 40 && h > 40) {
                const c = palette(el);
                const box = { x: 32, y: 8, w: w - 42, h: h - 34 };
                const { px, py } = axes(g, c, box, -5, 5, 0, 2.2, [-4, -2, 0, 2, 4], [0, 1, 2], 'V (V)', 'I (μA)');
                g.strokeStyle = c.line;
                g.lineWidth = 2;
                g.beginPath();
                for (let i = 0; i <= 200; i++) {
                    const V = -5 + (10 * i) / 200;
                    const y = py(current(V));
                    if (i) g.lineTo(px(V), y); else g.moveTo(px(V), y);
                }
                g.stroke();
                if (emits() && !st.mystery) {
                    g.strokeStyle = c.point;
                    g.setLineDash([4, 4]);
                    g.beginPath(); g.moveTo(px(-keMax()), box.y); g.lineTo(px(-keMax()), box.y + box.h); g.stroke();
                    g.setLineDash([]);
                    g.fillStyle = c.point;
                    g.textAlign = 'left';
                    g.fillText('−V₀', px(-keMax()) + 3, box.y + 20);
                }
                g.fillStyle = c.point;
                g.beginPath(); g.arc(px(st.V), py(current(st.V)), 4.5, 0, Math.PI * 2); g.fill();
            }
        }
        // KEmax against frequency: a straight line, slope h, crossing the axis at f₀
        {
            const el = $('kfGraph');
            const { g, w, h } = prepare(el);
            if (w > 40 && h > 40) {
                const c = palette(el);
                const box = { x: 32, y: 8, w: w - 42, h: h - 34 };
                const { px, py } = axes(g, c, box, 0, 30, 0, 12, [0, 10, 20, 30], [0, 5, 10], 'f (×10¹⁴ Hz)', 'KEmax (eV)');
                const f0 = phi() / H_EV / 1e14;
                if (!st.mystery) {
                    g.strokeStyle = c.faint;
                    g.setLineDash([4, 4]);
                    g.lineWidth = 1.5;
                    g.beginPath(); g.moveTo(px(f0), py(0)); g.lineTo(px(30), py(H_EV * 30e14 - phi())); g.stroke();
                    g.setLineDash([]);
                    g.fillStyle = c.text;
                    g.textAlign = 'center';
                    g.fillText('f₀', px(f0), py(0) - 6);
                }
                st.points.forEach(([f, k]) => {
                    g.fillStyle = c.point;
                    g.beginPath(); g.arc(px(f), py(k), 4, 0, Math.PI * 2); g.fill();
                });
                g.strokeStyle = c.line;
                g.lineWidth = 2;
                g.beginPath(); g.arc(px(Math.min(30, freq14())), py(keMax()), 5.5, 0, Math.PI * 2); g.stroke();
            }
        }
    }

    // ---------------- Main loop ----------------
    let last = 0;
    let tick = 0;
    const SPEED = 1.1;          // drawing scale: gap widths per second for a 1 eV electron
    function frame(now) {
        const dt = last ? Math.min((now - last) / 1000, 0.1) : 0.016;
        last = now;

        if (st.sweep) {
            if (st.sweep.none) {
                st.sweep.t -= dt;
                if (st.sweep.t <= 0) st.sweep = null;
            } else {
                // Timed by the clock (not by frames), so it always finishes in 1.6 s.
                const k = Math.min(1, (now - st.sweep.start) / 1600);
                setVoltage(st.sweep.from + (st.sweep.to - st.sweep.from) * (1 - Math.pow(1 - k, 3)));
                if (k >= 1) st.sweep = null;
            }
        }

        // Photons
        if (st.intensity > 0) {
            spawnP += dt * st.intensity * 0.25;
            while (spawnP >= 1) {
                spawnP -= 1;
                photons.push({ t: 0, ty: PLATE_TOP + 25 + Math.random() * (PLATE_BOT - PLATE_TOP - 50) });
            }
        }
        photons.forEach((p) => { p.t += dt * 1.6; });
        // A photon that reaches the metal frees one electron if hf > φ.
        const arrived = photons.filter((p) => p.t >= 1).length;
        photons = photons.filter((p) => p.t < 1);
        if (emits()) {
            spawnE += arrived;
            while (spawnE >= 1 && electrons.length < 220) {
                spawnE -= 1;
                const ke = keMax() * Math.random();
                electrons.push({ x: 0, y: PLATE_TOP + 15 + Math.random() * (PLATE_BOT - PLATE_TOP - 30), v: SPEED * Math.sqrt(ke), life: 0 });
            }
        } else spawnE = 0;

        // Electrons: a = SPEED²·V/2 per gap, so an electron reaches the collector iff KE + eV > 0.
        const a = (SPEED * SPEED * st.V) / 2;
        electrons.forEach((e) => { e.v += a * dt; e.x += e.v * dt; e.life += dt; });
        electrons = electrons.filter((e) => e.x < 1 && e.x > -0.01 && e.life < 6);

        tick += dt;
        if (tick > 0.1) { tick = 0; refresh(); }
        draw();
        requestAnimationFrame(frame);
    }

    window.addEventListener('resize', resize);
    if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas.parentElement);
    const langBtn = $('langToggle');
    if (langBtn) langBtn.addEventListener('click', () => setTimeout(() => { showGuess(); drawGraphs(); }, 0));
    const modeBtn = $('modeToggle');
    if (modeBtn) modeBtn.addEventListener('click', () => setTimeout(drawGraphs, 0));

    setChip();
    recordPoint();
    resize();
    showGuess();
    refresh();
    requestAnimationFrame(frame);
})();
