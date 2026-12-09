/* =========================================================
   VX Simulator — Refraction and total internal reflection
   Snell's law n₁ sinθ₁ = n₂ sinθ₂; no refracted ray when sinθ₂ would be
   larger than 1 (θ₁ > θc, sinθc = n₂/n₁). The reflected fraction is the
   Fresnel reflectance for unpolarised light, so the reflected beam
   brightens towards 100 % at the critical angle. Wavefronts are drawn with
   the same frequency everywhere, so in a denser material they move more
   slowly and sit closer together (λ/n).
   ========================================================= */
(function () {
    const C = 2.998;              // ×10⁸ m/s
    const NAMES = { '1.00': ['Air', 'الهواء'], '1.33': ['Water', 'الماء'], '1.50': ['Glass', 'الزجاج'], '2.42': ['Diamond', 'الألماس'] };
    const TINT = { '1.00': 'rgba(255, 255, 255, 0.0)', '1.33': 'rgba(80, 150, 255, 0.16)', '1.50': 'rgba(150, 210, 230, 0.16)', '2.42': 'rgba(220, 235, 255, 0.24)' };

    const $ = (id) => document.getElementById(id);
    const canvas = $('canvas');
    const ctx = canvas.getContext('2d');
    window.addEventListener('load', () => {
        setTimeout(() => $('loadingScreen').classList.add('hidden'), 800);
    });
    const isAr = () => window.VXi18n && window.VXi18n.language === 'ar';
    const tr = (en, ar) => (isAr() ? ar : en);

    const st = {
        th1: 40,
        top: '1.00',
        bottom: '1.50',
        lambda: 650,
        unknown: false,
        hiddenN: 1.62,
        waves: true,
        graphs: true,
        guess: null,
        t: 0,
        points: [],               // [θ₁, θ₂] measured
    };

    // ---------------- Physics ----------------
    const n1 = () => parseFloat(st.top);
    const n2 = () => (st.unknown ? st.hiddenN : parseFloat(st.bottom));
    const rad = (d) => (d * Math.PI) / 180;
    const deg = (r) => (r * 180) / Math.PI;
    function refractAngle(t1) {               // degrees, or null for total internal reflection
        const s = (n1() / n2()) * Math.sin(rad(t1));
        return s > 1 ? null : deg(Math.asin(s));
    }
    const critical = () => (n1() > n2() ? deg(Math.asin(n2() / n1())) : null);
    function reflectance(t1) {
        const t2 = refractAngle(t1);
        if (t2 === null) return 1;
        const ci = Math.cos(rad(t1));
        const ct = Math.cos(rad(t2));
        const rs = (n1() * ci - n2() * ct) / (n1() * ci + n2() * ct);
        const rp = (n2() * ci - n1() * ct) / (n2() * ci + n1() * ct);
        return (rs * rs + rp * rp) / 2;
    }
    function laserColour(a) {
        return st.lambda === 650 ? `rgba(255, 70, 70, ${a})` : st.lambda === 532 ? `rgba(80, 255, 110, ${a})` : `rgba(90, 140, 255, ${a})`;
    }

    // ---------------- Controls ----------------
    function setAngle(v) {
        st.th1 = Math.max(0, Math.min(89, Math.round(v * 2) / 2));
        $('angle').value = st.th1;
        $('angleDisplay').textContent = `${st.th1.toFixed(1)}°`;
        record();
        refresh();
    }
    $('angle').addEventListener('input', (e) => setAngle(parseFloat(e.target.value)));
    $('top').addEventListener('change', (e) => { st.top = e.target.value; st.points = []; record(); refresh(); });
    $('bottom').addEventListener('change', (e) => { st.bottom = e.target.value; st.points = []; record(); refresh(); });
    $('colour').addEventListener('change', (e) => { st.lambda = parseInt(e.target.value, 10); refresh(); });
    $('showWaves').addEventListener('change', (e) => { st.waves = e.target.checked; });
    $('showGraphs').addEventListener('change', (e) => {
        st.graphs = e.target.checked;
        $('telemetryStrip').classList.toggle('is-hidden', !st.graphs);
        drawGraphs();
    });
    $('swapBtn').addEventListener('click', () => {
        if (st.unknown) return;
        const t = st.top;
        st.top = st.bottom;
        st.bottom = t;
        $('top').value = st.top;
        $('bottom').value = st.bottom;
        st.points = [];
        record();
        refresh();
    });
    $('resetBtn').addEventListener('click', () => { st.points = []; setAngle(40); });
    $('unknown').addEventListener('change', (e) => {
        st.unknown = e.target.checked;
        if (st.unknown) {
            st.hiddenN = Math.round((1.2 + Math.random() * 0.9) * 100) / 100;    // 1.20 – 2.10
            if (st.top !== '1.00') { st.top = '1.00'; $('top').value = '1.00'; }
            $('bottomGroup').hidden = true;
            $('guessGroup').hidden = false;
            $('guessInput').value = '';
            st.guess = null;
        } else {
            $('bottomGroup').hidden = false;
            $('guessGroup').hidden = true;
        }
        $('swapBtn').disabled = st.unknown;
        st.points = [];
        record();
        showGuess();
        refresh();
    });

    function record() {
        const t2 = refractAngle(st.th1);
        if (t2 === null || st.th1 === 0) return;
        st.points = st.points.filter((p) => Math.abs(p[0] - st.th1) > 1.5);
        st.points.push([st.th1, t2]);
        if (st.points.length > 14) st.points.shift();
    }

    // ---------------- Unknown material ----------------
    function check() {
        const v = parseFloat($('guessInput').value);
        if (!Number.isFinite(v)) st.guess = { key: 'empty' };
        else {
            const err = Math.abs(v - st.hiddenN);
            st.guess = { key: err <= 0.02 ? 'good' : err <= 0.08 ? 'close' : 'bad' };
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
        if (!g) t = tr('Read θ₁ and θ₂, then n₂ = n₁ sinθ₁ / sinθ₂ (n₁ = 1.00 for air).', 'اقرأ θ₁ و θ₂، ثم n₂ = n₁ sinθ₁ / sinθ₂ (n₁ = 1.00 للهواء).');
        else if (g.key === 'empty') t = tr('Type your answer, for example 1.45.', 'اكتب إجابتك، مثل 1.45.');
        else if (g.key === 'good') { el.classList.add('is-good'); t = tr(`Correct! n₂ = ${st.hiddenN.toFixed(2)}.`, `إجابة صحيحة! n₂ = ${st.hiddenN.toFixed(2)}.`); }
        else if (g.key === 'close') { el.classList.add('is-close'); t = tr('Close. Use a larger angle and read the angles to one decimal place.', 'قريبة. استخدم زاوية أكبر واقرأ الزوايا لأقرب منزلة عشرية.'); }
        else { el.classList.add('is-bad'); t = tr('Not quite. Measure the angles from the normal, not from the surface.', 'ليست صحيحة. قِس الزوايا من العمود المقام وليس من السطح.'); }
        el.textContent = t;
    }

    // ---------------- Readouts ----------------
    function setText(id, text) {
        const el = $(id);
        if (el.dataset.en !== text) { el.dataset.en = text; el.textContent = text; }
    }
    function stage() {
        const t2 = refractAngle(st.th1);
        if (t2 === null) return 'Total internal reflection';
        if (st.th1 === 0) return 'Along the normal: no bending';
        if (Math.abs(n1() - n2()) < 1e-6) return 'Same material: no bending';
        return n2() > n1() ? 'Slows down and bends towards the normal' : 'Speeds up and bends away from the normal';
    }
    function refresh() {
        const t2 = refractAngle(st.th1);
        const c = critical();
        setText('theta1Stat', `${st.th1.toFixed(1)}°`);
        setText('theta2Stat', t2 === null ? 'No refracted ray' : `${t2.toFixed(1)}°`);
        setText('criticalStat', st.unknown ? 'Hidden' : c === null ? 'None (n₁ ≤ n₂)' : `${c.toFixed(1)}°`);
        setText('stageStat', stage());
        setText('v1Stat', `${(C / n1()).toFixed(2)} × 10⁸ m/s`);
        setText('v2Stat', st.unknown ? 'Hidden' : `${(C / n2()).toFixed(2)} × 10⁸ m/s`);
        setText('lambda2Stat', st.unknown ? 'Hidden' : `${Math.round(st.lambda / n2())} nm`);
        setText('reflStat', `${(reflectance(st.th1) * 100).toFixed(1)} %`);
        drawGraphs();
    }

    // ---------------- Drawing ----------------
    const W = 790;
    const H = 520;
    const O = { x: 395, y: 250 };
    const RAY = 230;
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
    const nameOf = (key) => (st.unknown && key === 'bottom' ? tr('Unknown material', 'مادة مجهولة') : tr(...NAMES[st[key]]));

    // A beam from (x0, y0) in direction (ux, uy), with travelling wavefronts.
    function beam(x0, y0, ux, uy, len, n, alpha, phaseFromEnd) {
        if (alpha < 0.01) return;
        ctx.strokeStyle = laserColour(alpha * 0.35);
        ctx.lineWidth = 9;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + ux * len, y0 + uy * len); ctx.stroke();
        ctx.strokeStyle = laserColour(Math.min(1, alpha + 0.1));
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + ux * len, y0 + uy * len); ctx.stroke();
        if (!st.waves) return;
        // Same frequency everywhere: wavelength (and speed) in the material ∝ 1/n.
        const lam = 30 / n;
        const speed = 55 / n;
        // d = distance of a crest from the boundary point. Outgoing beams: crests move away
        // from it; the incoming beam: crests move towards it, arriving as new ones leave.
        const cyc = (st.t * speed) % lam;
        const d0 = phaseFromEnd ? lam - cyc : cyc;
        ctx.strokeStyle = laserColour(Math.min(1, alpha * 0.9 + 0.1));
        ctx.lineWidth = 1.6;
        for (let d = d0; d < len; d += lam) {
            const s = phaseFromEnd ? len - d : d;
            const px = x0 + ux * s, py = y0 + uy * s;
            ctx.beginPath();
            ctx.moveTo(px - uy * 7, py + ux * 7);
            ctx.lineTo(px + uy * 7, py - ux * 7);
            ctx.stroke();
        }
    }

    function arc(from, to, r, colour, label, lx, ly) {
        ctx.strokeStyle = colour;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(O.x, O.y, r, Math.min(from, to), Math.max(from, to));
        ctx.stroke();
        text(label, lx, ly, { align: 'center', font: '600 12px "Geist Mono", monospace', color: colour });
    }

    function draw() {
        const w = canvas.width / dpr, h = canvas.height / dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#0B1038';
        ctx.fillRect(0, 0, w, h);
        ctx.save();
        ctx.translate(offX, offY);
        ctx.scale(fit, fit);
        ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();

        // Materials
        ctx.fillStyle = TINT[st.top];
        ctx.fillRect(0, 0, W, O.y);
        ctx.fillStyle = st.unknown ? 'rgba(190, 160, 255, 0.18)' : TINT[st.bottom];
        ctx.fillRect(0, O.y, W, H - O.y);
        ctx.strokeStyle = 'rgba(220, 226, 255, 0.6)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(0, O.y); ctx.lineTo(W, O.y); ctx.stroke();
        text(`${nameOf('top')}  ·  n₁ = ${n1().toFixed(2)}`, 20, O.y - 12, { font: '600 12px Inter, sans-serif', color: '#FFFFFF' });
        text(`${nameOf('bottom')}  ·  n₂ = ${st.unknown ? '?' : n2().toFixed(2)}`, 20, O.y + 24, { font: '600 12px Inter, sans-serif', color: '#FFFFFF' });

        // Protractor circle and the normal
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(O.x, O.y, RAY, 0, Math.PI * 2); ctx.stroke();
        for (let d = 0; d < 360; d += 10) {
            const a = rad(d);
            const r0 = d % 30 === 0 ? RAY - 10 : RAY - 5;
            ctx.beginPath();
            ctx.moveTo(O.x + Math.cos(a) * r0, O.y + Math.sin(a) * r0);
            ctx.lineTo(O.x + Math.cos(a) * RAY, O.y + Math.sin(a) * RAY);
            ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.setLineDash([6, 5]);
        ctx.beginPath(); ctx.moveTo(O.x, O.y - RAY - 4); ctx.lineTo(O.x, O.y + RAY + 4); ctx.stroke();
        ctx.setLineDash([]);
        text(tr('normal', 'العمود المقام'), O.x + 6, O.y - RAY + 14, { font: '500 10px "Geist Mono", monospace', color: 'rgba(255, 255, 255, 0.55)' });

        // Critical-angle guide
        const c = critical();
        if (c !== null && !st.unknown) {
            const a = rad(c);
            ctx.strokeStyle = 'rgba(255, 212, 59, 0.5)';
            ctx.setLineDash([3, 5]);
            ctx.beginPath(); ctx.moveTo(O.x, O.y); ctx.lineTo(O.x - Math.sin(a) * RAY, O.y - Math.cos(a) * RAY); ctx.stroke();
            ctx.setLineDash([]);
            text(`θc = ${c.toFixed(1)}°`, O.x - Math.sin(a) * (RAY + 12), O.y - Math.cos(a) * (RAY + 12), { align: 'center', font: '600 11px "Geist Mono", monospace', color: '#FFD43B' });
        }

        // Rays
        const t1 = rad(st.th1);
        const t2d = refractAngle(st.th1);
        const R = reflectance(st.th1);
        const lx = O.x - Math.sin(t1) * RAY;
        const ly = O.y - Math.cos(t1) * RAY;
        beam(lx, ly, Math.sin(t1), Math.cos(t1), RAY, n1(), 1, true);
        beam(O.x, O.y, Math.sin(t1), -Math.cos(t1), RAY, n1(), Math.max(0.12, R), false);
        if (t2d !== null) {
            const t2 = rad(t2d);
            beam(O.x, O.y, Math.sin(t2), Math.cos(t2), RAY + 30, n2(), Math.max(0.15, 1 - R), false);
        }
        // Glow at the point of incidence
        const g = ctx.createRadialGradient(O.x, O.y, 0, O.x, O.y, 18);
        g.addColorStop(0, laserColour(0.9));
        g.addColorStop(1, laserColour(0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(O.x, O.y, 18, 0, Math.PI * 2); ctx.fill();

        // Angle arcs (from the normal)
        if (st.th1 > 0.5) {
            arc(-Math.PI / 2 - t1, -Math.PI / 2, 62, '#FFFFFF', `θ₁ = ${st.th1.toFixed(1)}°`, O.x - Math.sin(t1 / 2) * 84, O.y - Math.cos(t1 / 2) * 84);
            arc(-Math.PI / 2, -Math.PI / 2 + t1, 48, 'rgba(255, 255, 255, 0.55)', `${st.th1.toFixed(1)}°`, O.x + Math.sin(t1 / 2) * 66, O.y - Math.cos(t1 / 2) * 66 + 4);
            if (t2d !== null && t2d > 0.3) {
                const t2 = rad(t2d);
                arc(Math.PI / 2 - t2, Math.PI / 2, 62, '#8CE99A', `θ₂ = ${t2d.toFixed(1)}°`, O.x + Math.sin(t2 / 2) * 88, O.y + Math.cos(t2 / 2) * 88 + 4);
            }
        }

        // Laser body
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(Math.atan2(Math.cos(t1), Math.sin(t1)));
        ctx.fillStyle = '#C7CDFF';
        roundRect(-46, -9, 46, 18, 4);
        ctx.fill();
        ctx.fillStyle = '#2B3380';
        ctx.fillRect(-14, -9, 4, 18);
        ctx.fillStyle = laserColour(1);
        ctx.fillRect(-3, -4, 4, 8);
        ctx.restore();

        // Info panel
        roundRect(600, 14, 172, 96, 12);
        ctx.fillStyle = 'rgba(11, 16, 56, 0.85)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(140, 150, 255, 0.25)';
        ctx.lineWidth = 1;
        ctx.stroke();
        const row = (y, label, val, col) => {
            text(label, 614, y);
            text(val, 758, y, { align: 'right', font: '600 12px "Geist Mono", monospace', color: col || '#FFFFFF' });
        };
        row(38, 'n₁ sinθ₁', (n1() * Math.sin(t1)).toFixed(3));
        row(62, 'n₂ sinθ₂', t2d === null ? '—' : st.unknown ? '?' : (n2() * Math.sin(rad(t2d))).toFixed(3), '#8CE99A');
        row(86, tr('reflected', 'المنعكس'), `${(R * 100).toFixed(1)} %`, '#FFD43B');

        // Status
        const sg = stage();
        let msg;
        let col = '#FFFFFF';
        if (sg === 'Total internal reflection') { msg = tr(`Total internal reflection: θ₁ is larger than the critical angle, so all the light reflects back into the ${nameOf('top').toLowerCase()}.`, 'انعكاس كلي داخلي: θ₁ أكبر من الزاوية الحرجة، فتنعكس كل الأشعة إلى المادة الأولى.'); col = '#FFD43B'; }
        else if (sg.startsWith('Slows')) msg = tr('Into a denser material the light slows down, its wavelength gets shorter, and it bends towards the normal.', 'عند الدخول إلى مادة أكثر كثافة ضوئية يتباطأ الضوء ويقصر طوله الموجي وينكسر مقتربًا من العمود المقام.');
        else if (sg.startsWith('Speeds')) msg = tr('Into a less dense material the light speeds up and bends away from the normal. Increase θ₁ to find the critical angle.', 'عند الدخول إلى مادة أقل كثافة ضوئية يتسارع الضوء وينكسر مبتعدًا عن العمود المقام. زِد θ₁ لتجد الزاوية الحرجة.');
        else msg = tr('Along the normal or between identical materials the light does not bend.', 'على امتداد العمود المقام أو بين مادتين متماثلتين لا ينكسر الضوء.');
        ctx.font = '600 12px Inter, sans-serif';
        ctx.fillStyle = col;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(msg, 20, 508, 750);
        ctx.restore();
    }

    // ---------------- Dragging the laser ----------------
    let drag = false;
    function toDesign(ev) {
        const r = canvas.getBoundingClientRect();
        return { x: (ev.clientX - r.left - offX) / fit, y: (ev.clientY - r.top - offY) / fit };
    }
    function nearLaser(p) {
        const t1 = rad(st.th1);
        const lx = O.x - Math.sin(t1) * (RAY + 20);
        const ly = O.y - Math.cos(t1) * (RAY + 20);
        return Math.hypot(p.x - lx, p.y - ly) < 34;
    }
    canvas.addEventListener('pointerdown', (ev) => {
        if (!nearLaser(toDesign(ev))) return;
        drag = true;
        canvas.setPointerCapture(ev.pointerId);
        canvas.style.cursor = 'grabbing';
    });
    canvas.addEventListener('pointermove', (ev) => {
        const p = toDesign(ev);
        if (!drag) { canvas.style.cursor = nearLaser(p) ? 'grab' : 'default'; return; }
        if (p.y >= O.y) { setAngle(89); return; }
        setAngle(deg(Math.atan2(O.x - p.x, O.y - p.y)));
    });
    const end = () => { drag = false; canvas.style.cursor = 'default'; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);

    // ---------------- Graphs ----------------
    function palette(el) {
        const dark = document.documentElement.getAttribute('data-mode') === 'dark' || !(el && el.closest('.on-light'));
        return {
            axis: dark ? 'rgba(163, 169, 214, 0.45)' : 'rgba(84, 90, 140, 0.35)',
            grid: dark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(34, 40, 110, 0.07)',
            text: dark ? '#A3A9D6' : '#6B7099',
            line: dark ? '#8E9BFF' : '#3B4CF0',
            point: dark ? '#FFB86B' : '#E8590C',
            tir: dark ? 'rgba(255, 212, 59, 0.15)' : 'rgba(250, 176, 5, 0.15)',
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
    function axes(g, c, box, yMax, yTicks, yLabel) {
        const px = (x) => box.x + (x / 90) * box.w;
        const py = (y) => box.y + box.h - (y / yMax) * box.h;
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
        g.strokeStyle = c.axis;
        g.beginPath(); g.moveTo(box.x + 0.5, box.y); g.lineTo(box.x + 0.5, box.y + box.h); g.stroke();
        g.textAlign = 'center';
        g.textBaseline = 'alphabetic';
        g.fillStyle = c.text;
        [0, 30, 60, 90].forEach((t) => g.fillText(String(t), px(t), box.y + box.h + 13));
        g.textAlign = 'right';
        g.fillText('θ₁ (°)', box.x + box.w, box.y + box.h + 25);
        g.textAlign = 'left';
        g.fillText(yLabel, box.x + 4, box.y + 9);
        return { px, py };
    }
    function drawGraphs() {
        if (!st.graphs) return;
        const c0 = critical();
        {
            const el = $('angleGraph');
            const { g, w, h } = prepare(el);
            if (w > 40 && h > 40) {
                const c = palette(el);
                const box = { x: 30, y: 8, w: w - 40, h: h - 34 };
                const { px, py } = axes(g, c, box, 90, [0, 30, 60, 90], 'θ₂ (°)');
                if (!st.unknown) {
                    if (c0 !== null) { g.fillStyle = c.tir; g.fillRect(px(c0), box.y, px(90) - px(c0), box.h); g.fillStyle = c.text; g.textAlign = 'center'; g.fillText('TIR', (px(c0) + px(90)) / 2, box.y + 14); }
                    g.strokeStyle = c.line;
                    g.lineWidth = 2;
                    g.beginPath();
                    let started = false;
                    for (let i = 0; i <= 180; i++) {
                        const t1 = (89.9 * i) / 180;
                        const t2 = refractAngle(t1);
                        if (t2 === null) break;
                        if (started) g.lineTo(px(t1), py(t2)); else { g.moveTo(px(t1), py(t2)); started = true; }
                    }
                    g.stroke();
                    g.strokeStyle = c.grid;
                    g.setLineDash([3, 4]);
                    g.beginPath(); g.moveTo(px(0), py(0)); g.lineTo(px(90), py(90)); g.stroke();
                    g.setLineDash([]);
                }
                st.points.forEach(([a, b]) => { g.fillStyle = c.point; g.beginPath(); g.arc(px(a), py(b), 3.5, 0, Math.PI * 2); g.fill(); });
                const t2 = refractAngle(st.th1);
                if (t2 !== null) { g.strokeStyle = c.line; g.lineWidth = 2; g.beginPath(); g.arc(px(st.th1), py(t2), 5, 0, Math.PI * 2); g.stroke(); }
            }
        }
        {
            const el = $('reflectGraph');
            const { g, w, h } = prepare(el);
            if (w > 40 && h > 40) {
                const c = palette(el);
                const box = { x: 34, y: 8, w: w - 44, h: h - 34 };
                const { px, py } = axes(g, c, box, 100, [0, 50, 100], 'R (%)');
                if (!st.unknown) {
                    g.strokeStyle = c.line;
                    g.lineWidth = 2;
                    g.beginPath();
                    for (let i = 0; i <= 180; i++) {
                        const t1 = (89.9 * i) / 180;
                        const y = py(reflectance(t1) * 100);
                        if (i) g.lineTo(px(t1), y); else g.moveTo(px(t1), y);
                    }
                    g.stroke();
                }
                g.fillStyle = c.point;
                g.beginPath(); g.arc(px(st.th1), py(reflectance(st.th1) * 100), 5, 0, Math.PI * 2); g.fill();
            }
        }
    }

    // ---------------- Main loop ----------------
    let last = 0;
    function frame(now) {
        const dt = last ? Math.min((now - last) / 1000, 0.1) : 0.016;
        last = now;
        st.t += dt;
        draw();
        requestAnimationFrame(frame);
    }

    window.addEventListener('resize', resize);
    if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas.parentElement);
    const langBtn = $('langToggle');
    if (langBtn) langBtn.addEventListener('click', () => setTimeout(() => { showGuess(); drawGraphs(); refresh(); }, 0));
    const modeBtn = $('modeToggle');
    if (modeBtn) modeBtn.addEventListener('click', () => setTimeout(drawGraphs, 0));

    record();
    resize();
    showGuess();
    refresh();
    requestAnimationFrame(frame);
})();
