/* =========================================================
   VX Simulator — Chemical equilibrium and Le Chatelier's principle
   N₂O₄(g) ⇌ 2NO₂(g), ΔH = +57.2 kJ/mol (forward endothermic).
     Kc(T) = 4.6 × 10⁻³ · exp(−ΔH/R · (1/T − 1/298))      (van 't Hoff)
     forward rate  r_f = k_f [N₂O₄]      reverse rate r_r = k_r [NO₂]²
     k_r = k_f / Kc, so at equilibrium r_f = r_r exactly when Q = Kc.
   The amounts are integrated with RK4, so every disturbance relaxes back
   to the true equilibrium for the new conditions.
   ========================================================= */
(function () {
    const K298 = 4.6e-3;          // mol/L
    const DH = 57.2;              // kJ/mol
    const R = 8.314e-3;           // kJ/(mol·K)
    const EA = 55;                // kJ/mol, so the reaction is faster when hot
    const KF298 = 0.06;           // s⁻¹
    const R_ATM = 0.08206;        // L·atm/(mol·K)
    const DRAW_PER_MOL = 200;     // molecules drawn per mole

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
        T: 298, V: 1, nN: 0.1, nO: 0, running: true, molecules: true, graphs: true,
        t: 0, clock: 0, hist: { n: [], o: [], rf: [], rr: [] }, flash: null,
    };
    let mols = [];

    // ---------------- Chemistry ----------------
    const Kc = (T) => K298 * Math.exp((-DH / R) * (1 / T - 1 / 298));
    const kf = (T) => KF298 * Math.exp((EA / R) * (1 / 298 - 1 / T));
    const cN = () => st.nN / st.V;
    const cO = () => st.nO / st.V;
    const Q = () => (st.nN > 1e-12 ? (cO() * cO()) / cN() : Infinity);
    const rf = () => kf(st.T) * cN();
    const rr = () => (kf(st.T) / Kc(st.T)) * cO() * cO();

    // ξ = moles of N₂O₄ that have reacted: dξ/dt = V (r_f − r_r)
    function deriv(nN, nO) {
        const k = kf(st.T);
        const cn = nN / st.V, co = nO / st.V;
        return st.V * (k * cn - (k / Kc(st.T)) * co * co);
    }
    function step(dt) {
        const h = 0.004;
        let left = dt;
        while (left > 1e-9) {
            const d = Math.min(h, left);
            left -= d;
            const k1 = deriv(st.nN, st.nO);
            const k2 = deriv(st.nN - 0.5 * d * k1, st.nO + d * k1);
            const k3 = deriv(st.nN - 0.5 * d * k2, st.nO + d * k2);
            const k4 = deriv(st.nN - d * k3, st.nO + 2 * d * k3);
            const dxi = (d / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
            st.nN = Math.max(0, st.nN - dxi);
            st.nO = Math.max(0, st.nO + 2 * dxi);
            st.t += d;
        }
    }

    // ---------------- Controls ----------------
    function setStartLabel() {
        startBtn.innerHTML = st.running ? '<i class="fa-solid fa-pause"></i> Pause' : '<i class="fa-solid fa-play"></i> Resume';
    }
    $('temp').addEventListener('input', (e) => {
        st.T = parseFloat(e.target.value);
        $('tempDisplay').textContent = `${st.T} K (${st.T - 273} °C)`;
        refresh();
    });
    $('volume').addEventListener('input', (e) => {
        st.V = parseFloat(e.target.value);
        $('volumeDisplay').textContent = `${st.V.toFixed(2)} L`;
        refresh();
    });
    const notice = (en, ar) => { st.flash = { en, ar, t: 3 }; };
    $('addN2O4').addEventListener('click', () => { st.nN += 0.05; notice('Added 0.05 mol N₂O₄', 'أُضيف 0.05 mol من N₂O₄'); refresh(); });
    $('addNO2').addEventListener('click', () => { st.nO += 0.05; notice('Added 0.05 mol NO₂', 'أُضيف 0.05 mol من NO₂'); refresh(); });
    $('removeNO2').addEventListener('click', () => { st.nO *= 0.5; notice('Removed half of the NO₂', 'أُزيل نصف كمية NO₂'); refresh(); });
    $('showMolecules').addEventListener('change', (e) => { st.molecules = e.target.checked; });
    $('showGraphs').addEventListener('change', (e) => {
        st.graphs = e.target.checked;
        $('telemetryStrip').classList.toggle('is-hidden', !st.graphs);
        drawGraphs();
    });
    startBtn.addEventListener('click', () => { st.running = !st.running; setStartLabel(); });
    $('resetBtn').addEventListener('click', reset);

    function reset() {
        st.T = 298; st.V = 1; st.nN = 0.1; st.nO = 0; st.t = 0; st.clock = 0; st.flash = null;
        st.hist = { n: [], o: [], rf: [], rr: [] };
        $('temp').value = 298; $('tempDisplay').textContent = '298 K (25 °C)';
        $('volume').value = 1; $('volumeDisplay').textContent = '1.00 L';
        mols = [];
        st.running = true;
        setStartLabel();
        refresh();
    }

    // ---------------- Readouts ----------------
    function setText(id, text) {
        const el = $(id);
        if (el.dataset.en !== text) { el.dataset.en = text; el.textContent = text; }
    }
    function sci(x) {
        if (!Number.isFinite(x)) return '∞';
        if (x === 0) return '0';
        const e = Math.floor(Math.log10(x));
        if (e >= -2 && e <= 2) return x.toPrecision(3);
        const m = x / Math.pow(10, e);
        const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
        return `${m.toFixed(2)} × 10${String(e).split('').map((ch) => SUP[ch]).join('')}`;
    }
    function shift() {
        const q = Q(), k = Kc(st.T);
        if (Math.abs(q - k) / k < 0.02) return 'At equilibrium (Q = K)';
        return q < k ? 'Shifting right (Q < K): more NO₂' : 'Shifting left (Q > K): more N₂O₄';
    }
    function colourName() {
        const c = cO();
        return c < 0.004 ? 'Almost colourless' : c < 0.02 ? 'Pale brown' : c < 0.05 ? 'Light brown' : c < 0.1 ? 'Brown' : 'Dark brown';
    }
    function refresh() {
        setText('nStat', `${cN().toFixed(4)} M`);
        setText('oStat', `${cO().toFixed(4)} M`);
        setText('colourStat', colourName());
        setText('pressureStat', `${(((st.nN + st.nO) * R_ATM * st.T) / st.V).toFixed(2)} atm`);
        setText('qStat', sci(Q()));
        setText('kStat', sci(Kc(st.T)));
        setText('shiftStat', shift());
        drawGraphs();
    }

    // ---------------- Molecules (drawing only) ----------------
    const CYL = { x: 44, y: 150, h: 150 };
    const cylLen = () => 160 + ((st.V - 0.5) / 1.5) * 360;
    function rnd(lo, hi) { return lo + Math.random() * (hi - lo); }
    function newMol(type, x, y) {
        const a = Math.random() * Math.PI * 2;
        return { type, x: x ?? rnd(CYL.x + 16, CYL.x + cylLen() - 16), y: y ?? rnd(CYL.y + 16, CYL.y + CYL.h - 16), vx: Math.cos(a) * 40, vy: Math.sin(a) * 40, rot: Math.random() * 6 };
    }
    // Keep the drawn molecules in step with the amounts: split N₂O₄ into two NO₂ or join two NO₂.
    function reconcile() {
        const tN = Math.round(st.nN * DRAW_PER_MOL);
        const tO = Math.round(st.nO * DRAW_PER_MOL);
        let dim = mols.filter((m) => m.type === 'N');
        let mon = mols.filter((m) => m.type === 'O');
        while (dim.length > tN && mon.length + 2 <= tO + 1) {
            const d = dim.pop();
            mols.splice(mols.indexOf(d), 1);
            mols.push(newMol('O', d.x - 6, d.y), newMol('O', d.x + 6, d.y));
            mon = mols.filter((m) => m.type === 'O');
        }
        while (dim.length < tN && mon.length >= 2 && mon.length - 2 >= tO - 1) {
            const a = mon.pop(), b = mon.pop();
            mols.splice(mols.indexOf(a), 1);
            mols.splice(mols.indexOf(b), 1);
            const d = newMol('N', (a.x + b.x) / 2, (a.y + b.y) / 2);
            mols.push(d);
            dim.push(d);
        }
        while (dim.length < tN) { const d = newMol('N'); mols.push(d); dim.push(d); }
        while (dim.length > tN) { const d = dim.pop(); mols.splice(mols.indexOf(d), 1); }
        mon = mols.filter((m) => m.type === 'O');
        while (mon.length < tO) { const m = newMol('O'); mols.push(m); mon.push(m); }
        while (mon.length > tO) { const m = mon.pop(); mols.splice(mols.indexOf(m), 1); }
    }
    function moveMols(dt) {
        const speed = Math.sqrt(st.T / 298);
        const x1 = CYL.x + cylLen() - 10;
        mols.forEach((m) => {
            m.x += m.vx * speed * dt;
            m.y += m.vy * speed * dt;
            m.rot += dt;
            if (m.x < CYL.x + 12) { m.x = CYL.x + 12; m.vx = Math.abs(m.vx); }
            if (m.x > x1) { m.x = x1; m.vx = -Math.abs(m.vx); }
            if (m.y < CYL.y + 12) { m.y = CYL.y + 12; m.vy = Math.abs(m.vy); }
            if (m.y > CYL.y + CYL.h - 12) { m.y = CYL.y + CYL.h - 12; m.vy = -Math.abs(m.vy); }
        });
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
    function atom(x, y, r, c0, c1) {
        const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, 1, x, y, r);
        g.addColorStop(0, c0);
        g.addColorStop(1, c1);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    const NIT = ['#A9B3FF', '#2F3FD9'];
    const OXY = ['#FFB3B3', '#D93A3A'];
    function drawNO2(x, y, rot) {
        const c = Math.cos(rot), s = Math.sin(rot);
        const o = (dx, dy) => [x + dx * c - dy * s, y + dx * s + dy * c];
        atom(...o(-6, 5), 4.5, ...OXY);
        atom(...o(6, 5), 4.5, ...OXY);
        atom(x, y, 5.5, ...NIT);
    }
    function drawN2O4(x, y, rot) {
        const c = Math.cos(rot), s = Math.sin(rot);
        const p = (dx, dy) => [x + dx * c - dy * s, y + dx * s + dy * c];
        [[-6, -6], [-6, 6], [6, -6], [6, 6]].forEach(([dx, dy]) => atom(...p(dx * 1.7, dy), 4.2, ...OXY));
        atom(...p(-5, 0), 5.2, ...NIT);
        atom(...p(5, 0), 5.2, ...NIT);
    }

    function drawSyringe() {
        const len = cylLen();
        // Water bath (colour by temperature)
        const k = (st.T - 273) / 100;
        const bath = `rgba(${Math.round(80 + 170 * k)}, ${Math.round(160 - 60 * k)}, ${Math.round(255 - 180 * k)}, 0.22)`;
        ctx.fillStyle = bath;
        roundRect(20, 118, 572, 214, 14);
        ctx.fill();
        ctx.strokeStyle = 'rgba(220, 226, 255, 0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
        // Water surface
        ctx.strokeStyle = 'rgba(220, 235, 255, 0.35)';
        ctx.beginPath();
        for (let x = 24; x <= 588; x += 4) { const y = 130 + Math.sin(x / 14 + st.t * 2) * 2; if (x === 24) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
        ctx.stroke();
        text(`${tr('Water bath', 'حمّام مائي')}  ${st.T - 273} °C`, 32, 322, { font: '600 11px Inter', color: 'rgba(220, 226, 255, 0.75)' });
        if (st.T <= 280) text('❄', 580, 322, { font: '16px Inter', color: '#9BD3FF', align: 'right' });
        if (st.T >= 340) text('♨', 580, 322, { font: '16px Inter', color: '#FFB86B', align: 'right' });

        // Gas: brown, deeper with more NO₂ (Beer–Lambert)
        const a = 1 - Math.exp(-cO() * 14);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
        roundRect(CYL.x, CYL.y, len, CYL.h, 16);
        ctx.fill();
        ctx.fillStyle = `rgba(176, 84, 30, ${0.95 * a})`;
        roundRect(CYL.x, CYL.y, len, CYL.h, 16);
        ctx.fill();
        ctx.strokeStyle = 'rgba(220, 226, 255, 0.65)';
        ctx.lineWidth = 2;
        roundRect(CYL.x, CYL.y, len, CYL.h, 16);
        ctx.stroke();
        // Graduations
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = 1;
        for (let v = 0.5; v <= 2.001; v += 0.25) {
            const x = CYL.x + 160 + ((v - 0.5) / 1.5) * 360;
            ctx.beginPath(); ctx.moveTo(x, CYL.y); ctx.lineTo(x, CYL.y + 10); ctx.stroke();
            text(`${v.toFixed(2)} L`, x, CYL.y - 6, { align: 'center', font: '500 9px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.5)' });
        }
        // Molecules
        if (st.molecules) mols.forEach((m) => (m.type === 'N' ? drawN2O4(m.x, m.y, m.rot) : drawNO2(m.x, m.y, m.rot)));
        // Plunger
        const px = CYL.x + len;
        ctx.fillStyle = '#9AA0C0';
        ctx.fillRect(px - 4, CYL.y + 4, 12, CYL.h - 8);
        ctx.fillStyle = '#C7CDFF';
        ctx.fillRect(px + 8, CYL.y + CYL.h / 2 - 6, 570 - px - 8, 12);
        ctx.fillRect(570, CYL.y + 30, 14, CYL.h - 60);
        text(`V = ${st.V.toFixed(2)} L`, CYL.x + 12, CYL.y + CYL.h - 12, { font: '700 12px "Geist Mono", monospace', color: '#FFFFFF' });
    }

    function drawPanel() {
        const x0 = 604, w = 172;
        roundRect(x0, 20, w, 236, 12);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        ctx.lineWidth = 1;
        ctx.stroke();
        text('N₂O₄  ⇌  2NO₂', x0 + w / 2, 50, { align: 'center', font: '700 15px "Geist Mono", monospace', color: '#FFFFFF' });
        text(tr('colourless', 'عديم اللون'), x0 + 38, 66, { align: 'center', font: '500 9.5px Inter', color: 'rgba(220, 226, 255, 0.6)' });
        text(tr('brown', 'بني'), x0 + w - 38, 66, { align: 'center', font: '500 9.5px Inter', color: '#E9A46A' });
        // Shift arrow
        const q = Q(), k = Kc(st.T);
        const eq = Math.abs(q - k) / k < 0.02;
        const right = q < k;
        ctx.fillStyle = eq ? '#8CE99A' : '#FFD43B';
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 3;
        const ay = 92;
        if (eq) {
            text('⇌', x0 + w / 2, ay + 8, { align: 'center', font: '700 26px Inter', color: '#8CE99A' });
        } else {
            const x1 = x0 + 40, x2 = x0 + w - 40;
            ctx.beginPath(); ctx.moveTo(x1, ay); ctx.lineTo(x2, ay); ctx.stroke();
            const tip = right ? x2 + 8 : x1 - 8, back = right ? x2 - 4 : x1 + 4;
            ctx.beginPath(); ctx.moveTo(tip, ay); ctx.lineTo(back, ay - 8); ctx.lineTo(back, ay + 8); ctx.closePath(); ctx.fill();
        }
        text(eq ? tr('at equilibrium', 'في حالة اتزان') : right ? tr('shifts right', 'يُزاح نحو اليمين') : tr('shifts left', 'يُزاح نحو اليسار'), x0 + w / 2, ay + 26, { align: 'center', font: '600 11px Inter', color: eq ? '#8CE99A' : '#FFD43B' });
        // Q vs K
        const row = (y, label, val, col) => {
            text(label, x0 + 14, y);
            text(val, x0 + w - 14, y, { align: 'right', font: '600 12px "Geist Mono", monospace', color: col || '#FFFFFF' });
        };
        row(150, 'Qc', sci(q), '#FFB86B');
        row(172, 'Kc', sci(k), '#8E9BFF');
        // Rate bars
        const fr = rf(), rv = rr();
        const m = Math.max(fr, rv, 1e-9);
        text(tr('rates', 'المعدلات'), x0 + 14, 198, { font: '500 9.5px "Geist Mono", monospace', color: 'rgba(220, 226, 255, 0.6)' });
        const bar = (y, label, val, col) => {
            text(label, x0 + 14, y + 4, { font: '600 10px "Geist Mono", monospace' });
            ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
            ctx.fillRect(x0 + 40, y - 4, w - 54, 9);
            ctx.fillStyle = col;
            ctx.fillRect(x0 + 40, y - 4, ((w - 54) * val) / m, 9);
        };
        bar(214, '→', fr, '#E9A46A');
        bar(234, '←', rv, '#C7CDFF');
    }

    function drawStatus() {
        let msg;
        let col = '#FFFFFF';
        const sg = shift();
        if (st.flash) { msg = tr(st.flash.en, st.flash.ar) + ' — ' + (sg.startsWith('At') ? tr('the system is back at equilibrium.', 'عاد النظام إلى الاتزان.') : tr('the equilibrium shifts to oppose the change.', 'يُزاح الاتزان ليعاكس التغيير.')); col = '#FFD43B'; }
        else if (sg.startsWith('At')) msg = tr('At equilibrium the forward and reverse rates are equal, so the colour stays the same. Change something!', 'عند الاتزان يتساوى معدلا التفاعلين الأمامي والعكسي فيبقى اللون ثابتًا. غيّر شيئًا!');
        else if (sg.startsWith('Shifting right')) { msg = tr('Q < K: the forward reaction is faster, so more brown NO₂ forms until Q = K.', 'Q < K: التفاعل الأمامي أسرع، فيتكوّن مزيد من NO₂ البني حتى تصبح Q = K.'); col = '#FFD43B'; }
        else { msg = tr('Q > K: the reverse reaction is faster, so NO₂ turns back into colourless N₂O₄ until Q = K.', 'Q > K: التفاعل العكسي أسرع، فيتحوّل NO₂ إلى N₂O₄ عديم اللون حتى تصبح Q = K.'); col = '#FFD43B'; }
        ctx.font = '600 12px Inter, sans-serif';
        ctx.fillStyle = col;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(msg, 20, 372, 754);
        text(tr('Heating favours the endothermic forward reaction (more NO₂). Compressing favours fewer gas molecules (more N₂O₄).', 'التسخين يرجّح التفاعل الأمامي الماص للحرارة (مزيد من NO₂)، والضغط يرجّح الجهة ذات الجزيئات الغازية الأقل (مزيد من N₂O₄).'), 20, 396, { font: '500 11px Inter', color: 'rgba(220, 226, 255, 0.6)' });
    }

    function draw() {
        const w = canvas.width / dpr, h = canvas.height / dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#0B1038';
        ctx.fillRect(0, 0, w, h);
        ctx.save();
        ctx.translate(offX, offY);
        ctx.scale(fit, fit);
        drawSyringe();
        drawPanel();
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
            n: dark ? '#C7CDFF' : '#6B7099',
            o: dark ? '#E9A46A' : '#B0541E',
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
    function lines(el, series, unit, fmt) {
        const { g, w, h } = prepare(el);
        if (w < 40 || h < 40) return;
        const c = palette(el);
        const box = { x: 44, y: 10, w: w - 54, h: h - 34 };
        const all = series.flatMap((s) => s[0]);
        const yMax = Math.max(1e-9, ...all) * 1.15;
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
        g.fillText('t →', box.x + box.w, box.y + box.h + 16);
        g.textAlign = 'left';
        g.fillText(unit, box.x + 4, box.y + 8);
        series.forEach(([arr, colKey]) => {
            if (arr.length < 2) return;
            g.strokeStyle = c[colKey];
            g.lineWidth = 2;
            g.beginPath();
            arr.forEach((v, i) => {
                const x = box.x + (i / 599) * box.w;
                const y = box.y + box.h - (v / yMax) * box.h;
                if (i) g.lineTo(x, y); else g.moveTo(x, y);
            });
            g.stroke();
        });
        let lx = box.x + 60;
        g.font = '600 10px Inter, sans-serif';
        series.forEach(([, colKey, label]) => {
            g.fillStyle = c[colKey];
            g.fillRect(lx, box.y + 3, 10, 3);
            g.fillText(label, lx + 13, box.y + 8);
            lx += g.measureText(label).width + 30;
        });
    }
    function drawGraphs() {
        if (!st.graphs) return;
        lines($('concGraph'), [[st.hist.n, 'n', '[N₂O₄]'], [st.hist.o, 'o', '[NO₂]']], 'M', (t) => t.toFixed(3));
        lines($('rateGraph'), [[st.hist.rf, 'o', tr('forward', 'أمامي')], [st.hist.rr, 'n', tr('reverse', 'عكسي')]], 'M/s', (t) => t.toExponential(1));
    }

    // ---------------- Main loop ----------------
    let last = 0, tick = 0;
    function frame(now) {
        const dt = last ? Math.min((now - last) / 1000, 0.1) : 0.016;
        last = now;
        if (st.running) {
            step(dt);
            st.clock += dt;
            while (st.clock >= 0.1) {
                st.clock -= 0.1;
                const h = st.hist;
                h.n.push(cN()); h.o.push(cO()); h.rf.push(rf()); h.rr.push(rr());
                if (h.n.length > 600) { h.n.shift(); h.o.shift(); h.rf.shift(); h.rr.shift(); }
            }
            if (st.flash) { st.flash.t -= dt; if (st.flash.t <= 0) st.flash = null; }
        }
        reconcile();
        if (st.running) moveMols(dt);
        tick += dt;
        if (tick > 0.15) { tick = 0; refresh(); }
        draw();
        requestAnimationFrame(frame);
    }

    window.addEventListener('resize', resize);
    if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas.parentElement);
    const langBtn = $('langToggle');
    if (langBtn) langBtn.addEventListener('click', () => setTimeout(drawGraphs, 0));
    const modeBtn = $('modeToggle');
    if (modeBtn) modeBtn.addEventListener('click', () => setTimeout(drawGraphs, 0));

    reset();
    resize();
    requestAnimationFrame(frame);
})();
