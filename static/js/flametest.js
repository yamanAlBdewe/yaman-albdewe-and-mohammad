/* =========================================================
   VX Simulator — Flame test and atomic emission spectra
   Each metal has its strongest visible emission lines (wavelengths in nm,
   with relative brightness). In the flame, electrons are excited and fall
   back, emitting photons with E = hc/λ; the spectroscope shows the lines
   and the flame shows their mixed colour.
   ========================================================= */
(function () {
    const H = 6.626e-34;
    const C = 2.998e8;
    const SALTS = {
        Li: { formula: 'LiCl', en: 'Lithium', ar: 'الليثيوم', flame: [224, 48, 60], colour: 'Crimson red', colourAr: 'أحمر قرمزي', lines: [[670.8, 1], [610.4, 0.3], [460.3, 0.1]] },
        Na: { formula: 'NaCl', en: 'Sodium', ar: 'الصوديوم', flame: [255, 176, 32], colour: 'Bright yellow-orange', colourAr: 'أصفر برتقالي ساطع', lines: [[589.0, 1], [589.6, 0.9], [568.8, 0.06]] },
        K: { formula: 'KCl', en: 'Potassium', ar: 'البوتاسيوم', flame: [196, 140, 255], colour: 'Lilac (pale purple)', colourAr: 'بنفسجي فاتح', lines: [[766.5, 1], [769.9, 0.8], [404.4, 0.6], [691.1, 0.1]] },
        Ca: { formula: 'CaCl₂', en: 'Calcium', ar: 'الكالسيوم', flame: [255, 106, 42], colour: 'Orange-red', colourAr: 'أحمر برتقالي', lines: [[422.7, 1], [616.2, 0.5], [643.9, 0.4], [558.9, 0.25]] },
        Sr: { formula: 'SrCl₂', en: 'Strontium', ar: 'السترونشيوم', flame: [232, 32, 58], colour: 'Red', colourAr: 'أحمر', lines: [[681.0, 1], [640.8, 0.8], [650.4, 0.7], [460.7, 0.6]] },
        Ba: { formula: 'BaCl₂', en: 'Barium', ar: 'الباريوم', flame: [168, 224, 90], colour: 'Pale green', colourAr: 'أخضر فاتح', lines: [[553.5, 1], [455.4, 0.6], [493.4, 0.4], [614.2, 0.3]] },
        Cu: { formula: 'CuCl₂', en: 'Copper', ar: 'النحاس', flame: [48, 208, 168], colour: 'Blue-green', colourAr: 'أخضر مزرق', lines: [[521.8, 1], [515.3, 0.9], [510.6, 0.8], [465.1, 0.3]] },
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
        salt: 'Na', unknown: false, hidden: 'Sr', inFlame: false, tested: false, glow: 0, loop: 0,
        atom: true, graphs: true, t: 0, guess: null,
    };
    let photons = [];
    let electron = { r: 1, target: 1, phase: 0, wait: 0.4, line: null, label: null };

    const salt = () => SALTS[st.unknown ? st.hidden : st.salt];
    const brightest = () => salt().lines.reduce((a, b) => (b[1] > a[1] ? b : a));
    const ev = (nm) => 1239.84 / nm;

    function waveColour(nm, a) {
        let r = 0, g = 0, b = 0;
        if (nm < 440) { r = -(nm - 440) / 60; b = 1; }
        else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
        else if (nm < 510) { g = 1; b = -(nm - 510) / 20; }
        else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
        else if (nm < 645) { r = 1; g = -(nm - 645) / 65; }
        else { r = 1; }
        // Dim towards the edges of the visible range
        const f = nm < 420 ? 0.35 + 0.65 * (nm - 380) / 40 : nm > 700 ? 0.35 + 0.65 * (780 - nm) / 80 : 1;
        return `rgba(${Math.round(255 * r * f)}, ${Math.round(255 * g * f)}, ${Math.round(255 * b * f)}, ${a})`;
    }

    // ---------------- Controls ----------------
    function setStartLabel() {
        startBtn.innerHTML = st.inFlame
            ? '<i class="fa-solid fa-hand"></i> Take the Loop Out'
            : '<i class="fa-solid fa-fire-flame-curved"></i> Put the Loop in the Flame';
    }
    function clean() {
        st.inFlame = false; st.tested = false; photons = [];
        setStartLabel();
        refresh();
    }
    $('salt').addEventListener('change', (e) => { st.salt = e.target.value; clean(); });
    $('showAtom').addEventListener('change', (e) => { st.atom = e.target.checked; });
    $('showGraphs').addEventListener('change', (e) => {
        st.graphs = e.target.checked;
        $('telemetryStrip').classList.toggle('is-hidden', !st.graphs);
        drawGraphs();
    });
    $('unknown').addEventListener('change', (e) => {
        st.unknown = e.target.checked;
        if (st.unknown) {
            const keys = Object.keys(SALTS).filter((k) => k !== st.salt);
            st.hidden = keys[Math.floor(Math.random() * keys.length)];
            $('guessSelect').value = '';
            st.guess = null;
        }
        $('saltGroup').hidden = st.unknown;
        $('guessGroup').hidden = !st.unknown;
        showGuess();
        clean();
    });
    startBtn.addEventListener('click', () => {
        st.inFlame = !st.inFlame;
        if (st.inFlame) st.tested = true;
        setStartLabel();
        refresh();
    });
    $('resetBtn').addEventListener('click', clean);

    $('checkBtn').addEventListener('click', () => {
        const v = $('guessSelect').value;
        st.guess = !v ? { key: 'empty' } : !st.tested ? { key: 'wait' } : { key: v === st.hidden ? 'good' : 'bad' };
        showGuess();
    });
    function showGuess() {
        const el = $('guessResult');
        const g = st.guess;
        el.className = 'guess-result';
        el.setAttribute('data-i18n-skip', '');
        let t;
        const s = SALTS[st.hidden];
        if (!g) t = tr('Test the salt in the flame, look at the colour and the spectrum, then choose the metal.', 'اختبر الملح في اللهب، ولاحظ اللون والطيف، ثم اختر الفلز.');
        else if (g.key === 'empty') t = tr('Choose a metal first.', 'اختر فلزًا أولًا.');
        else if (g.key === 'wait') t = tr('Put the loop in the flame first.', 'ضع الحلقة في اللهب أولًا.');
        else if (g.key === 'good') { el.classList.add('is-good'); t = tr(`Correct! It is ${s.en.toLowerCase()} (${s.formula}).`, `إجابة صحيحة! إنه ${s.ar} (${s.formula}).`); }
        else { el.classList.add('is-bad'); t = tr('Not quite. Compare the brightest lines of the spectrum, not only the flame colour.', 'ليست صحيحة. قارن أسطع خطوط الطيف، وليس لون اللهب فقط.'); }
        el.textContent = t;
    }

    // ---------------- Readouts ----------------
    function setText(id, text) {
        const el = $(id);
        if (el.dataset.en !== text) { el.dataset.en = text; el.textContent = text; }
    }
    function sci(x, d) {
        const e = Math.floor(Math.log10(x));
        const m = x / Math.pow(10, e);
        const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
        return `${m.toFixed(d)} × 10${String(e).split('').map((c) => SUP[c]).join('')}`;
    }
    function refresh() {
        const s = salt();
        const [lam] = brightest();
        const shown = st.tested;
        setText('colourStat', shown ? s.colour : '—');
        setText('linesStat', shown ? String(s.lines.length) : '—');
        setText('stageStat', st.inFlame ? 'Electrons are excited and emit light' : st.tested ? 'Loop out of the flame' : 'Dip the loop in the salt and hold it in the flame');
        setText('lambdaStat', shown ? `${lam.toFixed(1)} nm` : '—');
        setText('freqStat', shown ? `${sci(C / (lam * 1e-9), 2)} Hz` : '—');
        setText('energyStat', shown ? `${sci((H * C) / (lam * 1e-9), 2)} J` : '—');
        setText('evStat', shown ? `${ev(lam).toFixed(2)} eV` : '—');
        drawGraphs();
    }

    // ---------------- Drawing ----------------
    const W = 790, H_ = 520;
    let fit = 1, offX = 0, offY = 0, dpr = 1;
    function resize() {
        const wrap = canvas.parentElement;
        dpr = window.devicePixelRatio || 1;
        const w = wrap.clientWidth, h = wrap.clientHeight;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        fit = Math.min(w / W, h / H_);
        offX = (w - W * fit) / 2;
        offY = (h - H_ * fit) / 2;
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

    const BX = 170, BASE = 440, FLAME_TOP = 150;

    function flamePath(cx, bottom, h, w, t) {
        ctx.beginPath();
        ctx.moveTo(cx - w / 2, bottom);
        const wob = Math.sin(t * 9) * 4 + Math.sin(t * 13) * 2;
        ctx.bezierCurveTo(cx - w * 0.9, bottom - h * 0.35, cx - w * 0.25 + wob, bottom - h * 0.75, cx + wob * 0.6, bottom - h);
        ctx.bezierCurveTo(cx + w * 0.25 + wob, bottom - h * 0.75, cx + w * 0.9, bottom - h * 0.35, cx + w / 2, bottom);
        ctx.closePath();
    }

    function drawBurner() {
        // Bench
        ctx.fillStyle = '#1B2363';
        ctx.fillRect(20, BASE + 14, 560, 10);
        // Burner
        ctx.fillStyle = '#6B7186';
        roundRect(BX - 46, BASE, 92, 16, 4); ctx.fill();
        ctx.fillStyle = '#8D93A6';
        ctx.fillRect(BX - 12, BASE - 140, 24, 142);
        ctx.fillStyle = '#5C6170';
        ctx.fillRect(BX - 14, BASE - 60, 28, 10);
        text(tr('Bunsen burner', 'موقد بنزن'), BX, BASE + 40, { align: 'center', font: '500 10px Inter', color: 'rgba(220, 226, 255, 0.6)' });
        const bottom = BASE - 140;
        const h = bottom - FLAME_TOP;
        // Coloured outer flame (the metal's colour)
        if (st.glow > 0.01) {
            const [r, g, b] = salt().flame;
            const grad = ctx.createRadialGradient(BX, bottom - h * 0.45, 4, BX, bottom - h * 0.45, h * 0.7);
            grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.95 * st.glow})`);
            grad.addColorStop(0.7, `rgba(${r}, ${g}, ${b}, ${0.55 * st.glow})`);
            grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
            ctx.fillStyle = grad;
            flamePath(BX, bottom, h * 1.05, 86, st.t);
            ctx.fill();
            const halo = ctx.createRadialGradient(BX, bottom - h * 0.5, 10, BX, bottom - h * 0.5, 150);
            halo.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.25 * st.glow})`);
            halo.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
            ctx.fillStyle = halo;
            ctx.beginPath(); ctx.arc(BX, bottom - h * 0.5, 150, 0, Math.PI * 2); ctx.fill();
        }
        // Normal blue flame
        ctx.fillStyle = `rgba(90, 140, 255, ${0.35 * (1 - 0.6 * st.glow)})`;
        flamePath(BX, bottom, h * 0.85, 60, st.t + 1);
        ctx.fill();
        ctx.fillStyle = 'rgba(150, 200, 255, 0.55)';
        flamePath(BX, bottom, h * 0.32, 26, st.t + 2);
        ctx.fill();
    }

    function drawLoop() {
        // Salt on a watch glass
        const dx = 360, dy = BASE + 6;
        ctx.fillStyle = 'rgba(220, 226, 255, 0.2)';
        ctx.beginPath(); ctx.ellipse(dx, dy, 44, 9, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = salt().formula === 'CuCl₂' && !st.unknown ? '#5FC9C0' : '#F1F3FA';
        ctx.beginPath(); ctx.ellipse(dx, dy - 4, 24, 7, 0, Math.PI, 0); ctx.fill();
        text(st.unknown ? tr('Unknown salt', 'ملح مجهول') : salt().formula, dx, dy + 26, { align: 'center', font: '600 11px "Geist Mono", monospace', color: '#FFFFFF' });
        // Wire loop moves from the salt to the flame
        const k = st.loop;
        const lx = dx + (BX + 6 - dx) * k;
        const ly = dy - 14 + (BASE - 140 - 70 - (dy - 14)) * k;
        const hx = lx + 120, hy = ly - 60;
        ctx.strokeStyle = '#B8BED8';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(lx + 6, ly - 3); ctx.stroke();
        ctx.beginPath(); ctx.arc(lx, ly, 6, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#3A4596';
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(Math.atan2(hy - ly, hx - lx));
        roundRect(0, -6, 52, 12, 5); ctx.fill();
        ctx.restore();
        if (st.tested) { ctx.fillStyle = '#F1F3FA'; ctx.beginPath(); ctx.arc(lx, ly + 5, 3, 0, Math.PI * 2); ctx.fill(); }
    }

    // Bohr-style atom: an electron is excited by the heat and falls back, emitting a photon.
    const AX = 480, AY = 250;
    const ORB = [0, 34, 60, 86, 112];
    function drawAtom() {
        roundRect(380, 120, 200, 260, 14);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        ctx.lineWidth = 1;
        ctx.stroke();
        text(tr('INSIDE ONE ATOM', 'داخل ذرة واحدة'), 392, 140, { font: '500 9.5px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.6)' });
        for (let n = 1; n <= 4; n++) {
            ctx.strokeStyle = 'rgba(199, 205, 255, 0.28)';
            ctx.beginPath(); ctx.arc(AX, AY, ORB[n], 0, Math.PI * 2); ctx.stroke();
            text(`n=${n}`, AX + ORB[n] + 2, AY - 3, { font: '500 8.5px "Geist Mono", monospace', color: 'rgba(199, 205, 255, 0.5)' });
        }
        const g = ctx.createRadialGradient(AX - 3, AY - 3, 1, AX, AY, 12);
        g.addColorStop(0, '#FFD8A8');
        g.addColorStop(1, '#E8590C');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(AX, AY, 12, 0, Math.PI * 2); ctx.fill();
        // The electron
        const r = ORB[1] + (ORB[4] - ORB[1]) * ((electron.r - 1) / 3);
        const ex = AX + Math.cos(electron.phase) * r;
        const ey = AY + Math.sin(electron.phase) * r;
        ctx.fillStyle = '#6CB4FF';
        ctx.beginPath(); ctx.arc(ex, ey, 5, 0, Math.PI * 2); ctx.fill();
        // Photons
        photons.forEach((p) => {
            const x = p.x + p.d * Math.cos(p.a);
            const y = p.y + p.d * Math.sin(p.a);
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(p.a);
            ctx.strokeStyle = waveColour(p.nm, Math.max(0, 1 - p.d / 260));
            ctx.lineWidth = 2;
            ctx.beginPath();
            const wl = 3 + (p.nm - 380) / 50;
            for (let i = -12; i <= 12; i++) {
                const yy = Math.sin((i / wl) * Math.PI * 2) * 3.2 * Math.exp(-(i * i) / 80);
                if (i === -12) ctx.moveTo(i, yy); else ctx.lineTo(i, yy);
            }
            ctx.stroke();
            ctx.restore();
        });
        if (electron.labelText) text(electron.labelText, AX, 366, { align: 'center', font: '600 11px "Geist Mono", monospace', color: electron.labelCol || '#FFFFFF' });
    }

    function drawSpectroscope() {
        const x0 = 600, y0 = 120, w = 176, h = 140;
        roundRect(x0, y0, w, h, 14);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        ctx.stroke();
        text(tr('SPECTROSCOPE', 'المطياف'), x0 + 12, y0 + 20, { font: '500 9.5px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.6)' });
        const sx = x0 + 12, sw = w - 24, sy = y0 + 34, sh = 66;
        ctx.fillStyle = '#05081F';
        ctx.fillRect(sx, sy, sw, sh);
        const px = (nm) => sx + ((nm - 380) / 400) * sw;
        if (st.glow > 0.01) {
            salt().lines.forEach(([nm, I]) => {
                ctx.fillStyle = waveColour(nm, Math.min(1, (0.35 + 0.65 * I) * st.glow));
                ctx.fillRect(px(nm) - 1.5, sy, 3, sh);
            });
        }
        [400, 500, 600, 700].forEach((nm) => text(String(nm), px(nm), sy + sh + 14, { align: 'center', font: '500 9px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.55)' }));
        text('nm', x0 + w - 12, sy + sh + 28, { align: 'right', font: '500 9px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.55)' });
        // Arrow from the flame to the spectroscope
        ctx.strokeStyle = 'rgba(220, 226, 255, 0.25)';
        ctx.setLineDash([4, 5]);
        ctx.beginPath(); ctx.moveTo(BX + 60, 210); ctx.lineTo(378, 210); ctx.moveTo(582, 190); ctx.lineTo(598, 190); ctx.stroke();
        ctx.setLineDash([]);
    }

    function drawStatus() {
        let msg;
        let col = '#FFFFFF';
        if (!st.tested) msg = tr('Press "Put the Loop in the Flame" to heat the salt.', 'اضغط «ضع الحلقة في اللهب» لتسخين الملح.');
        else if (st.inFlame) {
            const s = salt();
            msg = st.unknown
                ? tr('Heat excites the electrons; as they fall back they emit photons. Which metal gives this colour and these lines?', 'تُثير الحرارة الإلكترونات، وعند عودتها تطلق فوتونات. أي فلز يعطي هذا اللون وهذه الخطوط؟')
                : tr(`${s.en}: electrons fall back to lower levels and emit photons. The flame looks ${s.colour.toLowerCase()}.`, `${s.ar}: تعود الإلكترونات إلى مستويات أدنى وتطلق فوتونات، فيبدو اللهب ${s.colourAr}.`);
            col = '#FFD43B';
        } else msg = tr('Out of the flame the electrons stay in the ground state, so no light is emitted.', 'خارج اللهب تبقى الإلكترونات في المستوى الأرضي، فلا ينبعث ضوء.');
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
        drawBurner();
        drawLoop();
        if (st.atom) drawAtom();
        drawSpectroscope();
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
        const lines = st.tested ? salt().lines : [];
        {
            const el = $('specGraph');
            const { g, w, h } = prepare(el);
            if (w > 40 && h > 40) {
                const c = palette(el);
                const box = { x: 14, y: 10, w: w - 24, h: h - 36 };
                const px = (nm) => box.x + ((nm - 380) / 400) * box.w;
                // Faint rainbow along the axis
                for (let nm = 380; nm < 780; nm += 2) { g.fillStyle = waveColour(nm, 0.5); g.fillRect(px(nm), box.y + box.h + 1, (box.w / 400) * 2 + 0.5, 5); }
                g.strokeStyle = c.axis;
                g.beginPath(); g.moveTo(box.x, box.y + box.h + 0.5); g.lineTo(box.x + box.w, box.y + box.h + 0.5); g.stroke();
                lines.forEach(([nm, I]) => {
                    g.fillStyle = waveColour(nm, 1);
                    g.fillRect(px(nm) - 1.5, box.y + box.h - I * box.h, 3, I * box.h);
                    if (I >= 0.5) { g.fillStyle = c.text; g.font = '600 9.5px "Geist Mono", monospace'; g.textAlign = 'center'; g.fillText(nm.toFixed(0), px(nm), box.y + box.h - I * box.h - 3); }
                });
                g.fillStyle = c.text;
                g.font = '10px Inter, sans-serif';
                g.textAlign = 'center';
                [400, 500, 600, 700].forEach((nm) => g.fillText(String(nm), px(nm), box.y + box.h + 18));
                g.textAlign = 'right';
                g.fillText('λ (nm)', box.x + box.w, box.y + box.h + 30);
                if (!lines.length) { g.textAlign = 'center'; g.fillText(tr('Put the loop in the flame to see the lines', 'ضع الحلقة في اللهب لترى الخطوط'), box.x + box.w / 2, box.y + box.h / 2); }
            }
        }
        {
            const el = $('energyGraph');
            const { g, w, h } = prepare(el);
            if (w > 40 && h > 40) {
                const c = palette(el);
                const box = { x: 34, y: 10, w: w - 44, h: h - 36 };
                const eMax = 3.5;
                g.font = '10px Inter, sans-serif';
                g.textAlign = 'right';
                g.textBaseline = 'middle';
                [0, 1, 2, 3].forEach((t) => {
                    const y = Math.round(box.y + box.h - (t / eMax) * box.h) + 0.5;
                    g.strokeStyle = t === 0 ? c.axis : c.grid;
                    g.beginPath(); g.moveTo(box.x, y); g.lineTo(box.x + box.w, y); g.stroke();
                    g.fillStyle = c.text;
                    g.fillText(String(t), box.x - 4, y);
                });
                g.textBaseline = 'alphabetic';
                g.textAlign = 'left';
                g.fillText('E (eV)', box.x + 4, box.y + 8);
                const sorted = lines.slice().sort((a, b) => a[0] - b[0]);
                const slot = box.w / Math.max(sorted.length, 1);
                sorted.forEach(([nm], i) => {
                    const e = ev(nm);
                    const bw = Math.min(40, slot * 0.55);
                    const x = box.x + slot * i + (slot - bw) / 2;
                    const hh = (e / eMax) * box.h;
                    g.fillStyle = waveColour(nm, 1);
                    g.fillRect(x, box.y + box.h - hh, bw, hh);
                    g.fillStyle = c.text;
                    g.font = '600 9.5px "Geist Mono", monospace';
                    g.textAlign = 'center';
                    g.fillText(e.toFixed(2), x + bw / 2, box.y + box.h - hh - 3);
                    g.font = '9.5px Inter, sans-serif';
                    g.fillText(`${nm.toFixed(0)} nm`, x + bw / 2, box.y + box.h + 13);
                });
            }
        }
    }

    // ---------------- Main loop ----------------
    function pickLine() {
        const ls = salt().lines;
        const total = ls.reduce((s, l) => s + l[1], 0);
        let r = Math.random() * total;
        for (const l of ls) { r -= l[1]; if (r <= 0) return l[0]; }
        return ls[0][0];
    }
    let last = 0, tick = 0, spawn = 0;
    function frame(now) {
        const dt = last ? Math.min((now - last) / 1000, 0.1) : 0.016;
        last = now;
        st.t += dt;
        const target = st.inFlame ? 1 : 0;
        st.loop += (target - st.loop) * Math.min(1, dt * 4);
        st.glow += ((st.inFlame && st.loop > 0.85 ? 1 : 0) - st.glow) * Math.min(1, dt * 3);

        // Electron: wait → excited (jumps out) → falls back and emits a photon
        electron.phase += dt * (3.2 / electron.r);
        electron.r += (electron.target - electron.r) * Math.min(1, dt * 10);
        electron.wait -= dt;
        if (st.glow > 0.5 && electron.wait <= 0) {
            if (electron.target === 1) {
                electron.target = 3 + Math.floor(Math.random() * 2);
                electron.wait = 0.35;
                electron.labelText = tr('heat absorbed: electron excited', 'امتُصّت الحرارة: الإلكترون مُثار');
                electron.labelCol = '#FFB86B';
            } else {
                const nm = pickLine();
                const rr = ORB[1] + (ORB[4] - ORB[1]) * ((electron.r - 1) / 3);
                photons.push({ x: AX + Math.cos(electron.phase) * rr, y: AY + Math.sin(electron.phase) * rr, a: -0.3 + Math.random() * 0.6, d: 0, nm });
                electron.target = 1;
                electron.wait = 0.45 + Math.random() * 0.3;
                electron.labelText = `${tr('photon', 'فوتون')}: λ = ${nm.toFixed(0)} nm, E = ${ev(nm).toFixed(2)} eV`;
                electron.labelCol = waveColour(nm, 1);
            }
        }
        if (st.glow < 0.2) { electron.target = 1; electron.labelText = st.tested ? tr('ground state: no light', 'المستوى الأرضي: لا ضوء') : ''; electron.labelCol = 'rgba(220, 226, 255, 0.6)'; }
        photons.forEach((p) => { p.d += dt * 160; });
        photons = photons.filter((p) => p.d < 260);

        tick += dt;
        if (tick > 0.2) { tick = 0; refresh(); }
        draw();
        requestAnimationFrame(frame);
    }

    window.addEventListener('resize', resize);
    if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas.parentElement);
    const langBtn = $('langToggle');
    if (langBtn) langBtn.addEventListener('click', () => setTimeout(() => { showGuess(); drawGraphs(); }, 0));
    const modeBtn = $('modeToggle');
    if (modeBtn) modeBtn.addEventListener('click', () => setTimeout(drawGraphs, 0));

    resize();
    showGuess();
    setStartLabel();
    refresh();
    requestAnimationFrame(frame);
})();
