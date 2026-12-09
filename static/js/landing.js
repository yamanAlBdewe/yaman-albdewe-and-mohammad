/* =========================================================
   VX Simulator — landing page interactions
   1. Electric field lines (Coulomb's law), draggable charges
   2. Mini pendulum lab (RK4 integration, measured vs theoretical period)
   3. Periodic table of the 118 elements
   ========================================================= */
(function () {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isAr = () => window.VXi18n && window.VXi18n.language === 'ar';

    function fitCanvas(canvas) {
        const dpr = window.devicePixelRatio || 1;
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
        }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        return { ctx, w, h };
    }

    // Run an animation only while its element is on screen.
    function whenVisible(el, start, stop) {
        if (!('IntersectionObserver' in window)) { start(); return; }
        new IntersectionObserver((entries) => {
            entries.forEach((e) => (e.isIntersecting ? start() : stop()));
        }, { threshold: 0.05 }).observe(el);
    }

    /* ======================= 1. Electric field ======================= */
    (function fieldDemo() {
        const canvas = document.getElementById('fieldCanvas');
        if (!canvas) return;
        const readout = document.getElementById('fieldReadout');
        const buttons = Array.from(document.querySelectorAll('.l-forces [data-mode]'));
        const K = 8.99e9;
        const Q = 1e-6;                 // each charge: 1 μC
        const PX_PER_M = 600;           // drawing scale
        let mode = 'opposite';
        let charges = [];
        let lines = [];
        let size = { w: 0, h: 0 };
        let dragging = null;
        let raf = null;
        let offset = 0;

        function placeCharges() {
            const { w, h } = size;
            const narrow = w < 760;
            // The text block sits on the reading side; the charges go on the other side.
            const rtl = document.documentElement.dir === 'rtl';
            const X = (f) => (rtl ? w * (1 - f) : w * f);
            const a = { x: X(narrow ? 0.32 : 0.6), y: h * (narrow ? 0.72 : 0.42) };
            const b = { x: X(narrow ? 0.72 : 0.82), y: h * (narrow ? 0.8 : 0.6) };
            charges = [{ x: a.x, y: a.y, q: 1 }, { x: b.x, y: b.y, q: mode === 'like' ? 1 : -1 }];
        }

        function field(x, y) {
            let ex = 0;
            let ey = 0;
            for (const c of charges) {
                const dx = x - c.x;
                const dy = y - c.y;
                const r2 = dx * dx + dy * dy + 1e-6;
                const r3 = r2 * Math.sqrt(r2);
                ex += c.q * dx / r3;
                ey += c.q * dy / r3;
            }
            return [ex, ey];
        }

        // Trace field lines from each positive charge by stepping along E.
        function trace() {
            lines = [];
            const N = 18;
            const step = 4;
            const { w, h } = size;
            charges.filter((c) => c.q > 0).forEach((c) => {
                for (let i = 0; i < N; i++) {
                    const a = (i / N) * Math.PI * 2 + 0.09;
                    let x = c.x + Math.cos(a) * 10;
                    let y = c.y + Math.sin(a) * 10;
                    const pts = [[x, y]];
                    for (let s = 0; s < 700; s++) {
                        const [ex, ey] = field(x, y);
                        const m = Math.hypot(ex, ey);
                        if (!m) break;
                        x += (ex / m) * step;
                        y += (ey / m) * step;
                        pts.push([x, y]);
                        if (x < -40 || y < -40 || x > w + 40 || y > h + 40) break;
                        if (charges.some((o) => o !== c && Math.hypot(x - o.x, y - o.y) < 9)) break;
                    }
                    lines.push(pts);
                }
            });
        }

        function updateReadout() {
            const [a, b] = charges;
            const r = Math.hypot(a.x - b.x, a.y - b.y) / PX_PER_M;
            const F = (K * Q * Q) / (r * r);
            const kind = a.q * b.q < 0 ? (isAr() ? 'تجاذب' : 'attractive') : (isAr() ? 'تنافر' : 'repulsive');
            readout.textContent = `r = ${r.toFixed(2)} m · F = ${F.toFixed(3)} N (${kind})`;
        }

        function draw() {
            const { ctx, w, h } = fitCanvas(canvas);
            ctx.clearRect(0, 0, w, h);
            ctx.lineWidth = 1;
            ctx.strokeStyle = 'rgba(124, 140, 255, 0.22)';
            lines.forEach((pts) => {
                ctx.beginPath();
                pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
                ctx.stroke();
            });
            // Moving dashes show the direction of the field (+ to −).
            ctx.setLineDash([2, 14]);
            ctx.lineDashOffset = -offset;
            ctx.strokeStyle = 'rgba(199, 205, 255, 0.75)';
            ctx.lineWidth = 1.4;
            lines.forEach((pts) => {
                ctx.beginPath();
                pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
                ctx.stroke();
            });
            ctx.setLineDash([]);
            charges.forEach((c) => {
                const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, 46);
                g.addColorStop(0, c.q > 0 ? 'rgba(255,255,255,0.9)' : 'rgba(124,140,255,0.9)');
                g.addColorStop(1, 'rgba(124,140,255,0)');
                ctx.fillStyle = g;
                ctx.beginPath(); ctx.arc(c.x, c.y, 46, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = c.q > 0 ? '#FFFFFF' : '#C7CDFF';
                ctx.beginPath(); ctx.arc(c.x, c.y, 10, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#0B1038';
                ctx.font = '600 14px Inter, sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(c.q > 0 ? '+' : '−', c.x, c.y + 0.5);
            });
        }

        function frame() {
            offset = (offset + 0.6) % 1000;
            draw();
            raf = requestAnimationFrame(frame);
        }

        function rebuild(replace) {
            size = { w: canvas.clientWidth, h: canvas.clientHeight };
            if (replace || !charges.length) placeCharges();
            trace();
            updateReadout();
            draw();
        }

        function pointer(e) {
            const r = canvas.getBoundingClientRect();
            return { x: e.clientX - r.left, y: e.clientY - r.top };
        }
        canvas.addEventListener('pointerdown', (e) => {
            const p = pointer(e);
            dragging = charges.find((c) => Math.hypot(c.x - p.x, c.y - p.y) < 30) || null;
            if (dragging) { canvas.setPointerCapture(e.pointerId); canvas.classList.add('is-dragging'); }
        });
        canvas.addEventListener('pointermove', (e) => {
            const p = pointer(e);
            if (!dragging) {
                canvas.style.cursor = charges.some((c) => Math.hypot(c.x - p.x, c.y - p.y) < 30) ? 'grab' : 'default';
                return;
            }
            dragging.x = Math.max(16, Math.min(size.w - 16, p.x));
            dragging.y = Math.max(16, Math.min(size.h - 16, p.y));
            trace();
            updateReadout();
            if (reduceMotion) draw();
        });
        const endDrag = () => { dragging = null; canvas.classList.remove('is-dragging'); };
        canvas.addEventListener('pointerup', endDrag);
        canvas.addEventListener('pointercancel', endDrag);

        buttons.forEach((b) => b.addEventListener('click', () => {
            mode = b.dataset.mode;
            buttons.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
            charges[1].q = mode === 'like' ? 1 : -1;
            trace();
            updateReadout();
            draw();
        }));
        // Language changes mirror the page: move the charges to the free side and relabel.
        document.getElementById('langToggle')?.addEventListener('click', () => setTimeout(() => rebuild(true), 0));
        document.addEventListener('DOMContentLoaded', () => rebuild(true));

        window.addEventListener('resize', () => rebuild(true));
        rebuild(true);
        if (!reduceMotion) {
            whenVisible(canvas, () => { if (!raf) raf = requestAnimationFrame(frame); },
                () => { cancelAnimationFrame(raf); raf = null; });
        }
    })();

    /* ======================= 2. Mini pendulum ======================= */
    (function miniPendulum() {
        const canvas = document.getElementById('miniPendulum');
        if (!canvas) return;
        const $ = (id) => document.getElementById(id);
        const lenIn = $('mpLen'); const angIn = $('mpAng'); const dampIn = $('mpDamp');
        const planets = Array.from(document.querySelectorAll('.mini-panel [data-g]'));
        let g = 9.81;
        let L = parseFloat(lenIn.value);
        let theta0 = parseFloat(angIn.value) * Math.PI / 180;
        let b = parseFloat(dampIn.value);
        let th = theta0; let w = 0; let t = 0;
        let lastCross = null; let measured = null;
        let trail = [];
        let raf = null; let last = null;

        const accel = (a, v) => -(g / L) * Math.sin(a) - b * v;
        function rk4(h) {
            const k1a = w, k1v = accel(th, w);
            const k2a = w + k1v * h / 2, k2v = accel(th + k1a * h / 2, w + k1v * h / 2);
            const k3a = w + k2v * h / 2, k3v = accel(th + k2a * h / 2, w + k2v * h / 2);
            const k4a = w + k3v * h, k4v = accel(th + k3a * h, w + k3v * h);
            th += (h / 6) * (k1a + 2 * k2a + 2 * k3a + k4a);
            w += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
        }

        function theory() { return 2 * Math.PI * Math.sqrt(L / g); }

        function release() {
            th = theta0; w = 0; t = 0; lastCross = null; measured = null; trail = [];
            updateNumbers();
        }

        function updateNumbers() {
            const T0 = theory();
            $('mpTheory').textContent = `${T0.toFixed(2)} s`;
            $('mpFreq').textContent = `${(1 / (measured || T0)).toFixed(3)} Hz`;
            $('mpMeasured').textContent = measured ? `${measured.toFixed(2)} s` : '— s';
            $('mpDiff').textContent = measured ? `${((measured - T0) / T0 * 100 >= 0 ? '+' : '')}${((measured - T0) / T0 * 100).toFixed(1)}%` : '—';
            $('mpSub').textContent = `= 2π√(${L.toFixed(2)} / ${g.toFixed(2)}) = ${T0.toFixed(2)} s`;
            $('mpLenOut').textContent = `${L.toFixed(2)} m`;
            $('mpAngOut').textContent = `${Math.round(theta0 * 180 / Math.PI)}°`;
            $('mpDampOut').textContent = `${b.toFixed(2)} s⁻¹`;
        }

        function step(dt) {
            const h = 1 / 480;
            let n = Math.min(Math.round(dt / h), 240);
            while (n-- > 0) {
                const prev = th;
                rk4(h);
                t += h;
                // Upward zero crossing → one full period since the previous one.
                if (prev < 0 && th >= 0 && w > 0) {
                    const tc = t - h * (th / (th - prev));
                    if (lastCross !== null) measured = tc - lastCross;
                    lastCross = tc;
                }
            }
        }

        function draw() {
            const { ctx, w: W, h: H } = fitCanvas(canvas);
            ctx.clearRect(0, 0, W, H);
            ctx.strokeStyle = 'rgba(255,255,255,0.05)';
            ctx.lineWidth = 1;
            for (let x = 0; x < W; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
            for (let y = 0; y < H; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

            const px = (H - 70) / 3.1;
            const ox = W / 2; const oy = 34;
            const r = L * px;
            ctx.fillStyle = 'rgba(199,205,255,0.7)';
            ctx.fillRect(ox - 70, oy - 5, 140, 5);
            // amplitude arc
            ctx.setLineDash([2, 5]);
            ctx.strokeStyle = 'rgba(124,140,255,0.45)';
            ctx.beginPath();
            ctx.arc(ox, oy, r, Math.PI / 2 - Math.abs(theta0), Math.PI / 2 + Math.abs(theta0));
            ctx.stroke();
            ctx.setLineDash([]);
            const bx = ox + r * Math.sin(th);
            const by = oy + r * Math.cos(th);
            trail.push([bx, by]);
            if (trail.length > 40) trail.shift();
            trail.forEach(([x, y], i) => {
                ctx.fillStyle = `rgba(124,140,255,${(i / trail.length) * 0.35})`;
                ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
            });
            ctx.strokeStyle = 'rgba(199,205,255,0.9)';
            ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(bx, by); ctx.stroke();
            const glow = ctx.createRadialGradient(bx, by, 0, bx, by, 36);
            glow.addColorStop(0, 'rgba(199,205,255,0.7)');
            glow.addColorStop(1, 'rgba(124,140,255,0)');
            ctx.fillStyle = glow;
            ctx.beginPath(); ctx.arc(bx, by, 36, 0, Math.PI * 2); ctx.fill();
            const ball = ctx.createRadialGradient(bx - 4, by - 5, 1, bx, by, 13);
            ball.addColorStop(0, '#FFFFFF'); ball.addColorStop(1, '#9AA3E8');
            ctx.fillStyle = ball;
            ctx.beginPath(); ctx.arc(bx, by, 12, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath(); ctx.arc(ox, oy, 4, 0, Math.PI * 2); ctx.fill();

            $('mpHud').textContent = `t ${t.toFixed(2)} s · θ ${(th * 180 / Math.PI).toFixed(1)}° · ω ${w.toFixed(2)} rad/s`;
        }

        function frame(now) {
            if (last === null) last = now;
            const dt = Math.min((now - last) / 1000, 0.05);
            last = now;
            step(dt);
            draw();
            updateNumbers();
            raf = requestAnimationFrame(frame);
        }

        lenIn.addEventListener('input', () => { L = parseFloat(lenIn.value); release(); });
        angIn.addEventListener('input', () => { theta0 = parseFloat(angIn.value) * Math.PI / 180; release(); });
        dampIn.addEventListener('input', () => { b = parseFloat(dampIn.value); updateNumbers(); });
        planets.forEach((p) => p.addEventListener('click', () => {
            g = parseFloat(p.dataset.g);
            planets.forEach((x) => x.setAttribute('aria-pressed', String(x === p)));
            release();
        }));
        $('mpRelease').addEventListener('click', release);
        window.addEventListener('resize', draw);

        release();
        draw();
        whenVisible(canvas, () => { if (!raf) { last = null; raf = requestAnimationFrame(frame); } },
            () => { cancelAnimationFrame(raf); raf = null; });
    })();

    /* ======================= 3. Periodic table ======================= */
    (function periodicTable() {
        const table = document.getElementById('ptable');
        if (!table) return;
        const detail = document.getElementById('elDetail');

        // [symbol, name, standard atomic weight (or [mass number] of the longest-lived isotope), category]
        // categories: alk alkali metal, ae alkaline earth, tm transition metal, ptm post-transition metal,
        // mtl metalloid, nm reactive nonmetal, hal halogen, ng noble gas, ln lanthanide, an actinide
        const E = [
            ['H', 'Hydrogen', '1.008', 'nm'], ['He', 'Helium', '4.0026', 'ng'],
            ['Li', 'Lithium', '6.94', 'alk'], ['Be', 'Beryllium', '9.0122', 'ae'], ['B', 'Boron', '10.81', 'mtl'],
            ['C', 'Carbon', '12.011', 'nm'], ['N', 'Nitrogen', '14.007', 'nm'], ['O', 'Oxygen', '15.999', 'nm'],
            ['F', 'Fluorine', '18.998', 'hal'], ['Ne', 'Neon', '20.180', 'ng'],
            ['Na', 'Sodium', '22.990', 'alk'], ['Mg', 'Magnesium', '24.305', 'ae'], ['Al', 'Aluminium', '26.982', 'ptm'],
            ['Si', 'Silicon', '28.085', 'mtl'], ['P', 'Phosphorus', '30.974', 'nm'], ['S', 'Sulfur', '32.06', 'nm'],
            ['Cl', 'Chlorine', '35.45', 'hal'], ['Ar', 'Argon', '39.948', 'ng'],
            ['K', 'Potassium', '39.098', 'alk'], ['Ca', 'Calcium', '40.078', 'ae'], ['Sc', 'Scandium', '44.956', 'tm'],
            ['Ti', 'Titanium', '47.867', 'tm'], ['V', 'Vanadium', '50.942', 'tm'], ['Cr', 'Chromium', '51.996', 'tm'],
            ['Mn', 'Manganese', '54.938', 'tm'], ['Fe', 'Iron', '55.845', 'tm'], ['Co', 'Cobalt', '58.933', 'tm'],
            ['Ni', 'Nickel', '58.693', 'tm'], ['Cu', 'Copper', '63.546', 'tm'], ['Zn', 'Zinc', '65.38', 'tm'],
            ['Ga', 'Gallium', '69.723', 'ptm'], ['Ge', 'Germanium', '72.630', 'mtl'], ['As', 'Arsenic', '74.922', 'mtl'],
            ['Se', 'Selenium', '78.971', 'nm'], ['Br', 'Bromine', '79.904', 'hal'], ['Kr', 'Krypton', '83.798', 'ng'],
            ['Rb', 'Rubidium', '85.468', 'alk'], ['Sr', 'Strontium', '87.62', 'ae'], ['Y', 'Yttrium', '88.906', 'tm'],
            ['Zr', 'Zirconium', '91.224', 'tm'], ['Nb', 'Niobium', '92.906', 'tm'], ['Mo', 'Molybdenum', '95.95', 'tm'],
            ['Tc', 'Technetium', '[98]', 'tm'], ['Ru', 'Ruthenium', '101.07', 'tm'], ['Rh', 'Rhodium', '102.91', 'tm'],
            ['Pd', 'Palladium', '106.42', 'tm'], ['Ag', 'Silver', '107.87', 'tm'], ['Cd', 'Cadmium', '112.41', 'tm'],
            ['In', 'Indium', '114.82', 'ptm'], ['Sn', 'Tin', '118.71', 'ptm'], ['Sb', 'Antimony', '121.76', 'mtl'],
            ['Te', 'Tellurium', '127.60', 'mtl'], ['I', 'Iodine', '126.90', 'hal'], ['Xe', 'Xenon', '131.29', 'ng'],
            ['Cs', 'Caesium', '132.91', 'alk'], ['Ba', 'Barium', '137.33', 'ae'],
            ['La', 'Lanthanum', '138.91', 'ln'], ['Ce', 'Cerium', '140.12', 'ln'], ['Pr', 'Praseodymium', '140.91', 'ln'],
            ['Nd', 'Neodymium', '144.24', 'ln'], ['Pm', 'Promethium', '[145]', 'ln'], ['Sm', 'Samarium', '150.36', 'ln'],
            ['Eu', 'Europium', '151.96', 'ln'], ['Gd', 'Gadolinium', '157.25', 'ln'], ['Tb', 'Terbium', '158.93', 'ln'],
            ['Dy', 'Dysprosium', '162.50', 'ln'], ['Ho', 'Holmium', '164.93', 'ln'], ['Er', 'Erbium', '167.26', 'ln'],
            ['Tm', 'Thulium', '168.93', 'ln'], ['Yb', 'Ytterbium', '173.05', 'ln'], ['Lu', 'Lutetium', '174.97', 'ln'],
            ['Hf', 'Hafnium', '178.49', 'tm'], ['Ta', 'Tantalum', '180.95', 'tm'], ['W', 'Tungsten', '183.84', 'tm'],
            ['Re', 'Rhenium', '186.21', 'tm'], ['Os', 'Osmium', '190.23', 'tm'], ['Ir', 'Iridium', '192.22', 'tm'],
            ['Pt', 'Platinum', '195.08', 'tm'], ['Au', 'Gold', '196.97', 'tm'], ['Hg', 'Mercury', '200.59', 'tm'],
            ['Tl', 'Thallium', '204.38', 'ptm'], ['Pb', 'Lead', '207.2', 'ptm'], ['Bi', 'Bismuth', '208.98', 'ptm'],
            ['Po', 'Polonium', '[209]', 'ptm'], ['At', 'Astatine', '[210]', 'hal'], ['Rn', 'Radon', '[222]', 'ng'],
            ['Fr', 'Francium', '[223]', 'alk'], ['Ra', 'Radium', '[226]', 'ae'],
            ['Ac', 'Actinium', '[227]', 'an'], ['Th', 'Thorium', '232.04', 'an'], ['Pa', 'Protactinium', '231.04', 'an'],
            ['U', 'Uranium', '238.03', 'an'], ['Np', 'Neptunium', '[237]', 'an'], ['Pu', 'Plutonium', '[244]', 'an'],
            ['Am', 'Americium', '[243]', 'an'], ['Cm', 'Curium', '[247]', 'an'], ['Bk', 'Berkelium', '[247]', 'an'],
            ['Cf', 'Californium', '[251]', 'an'], ['Es', 'Einsteinium', '[252]', 'an'], ['Fm', 'Fermium', '[257]', 'an'],
            ['Md', 'Mendelevium', '[258]', 'an'], ['No', 'Nobelium', '[259]', 'an'], ['Lr', 'Lawrencium', '[266]', 'an'],
            ['Rf', 'Rutherfordium', '[267]', 'tm'], ['Db', 'Dubnium', '[268]', 'tm'], ['Sg', 'Seaborgium', '[269]', 'tm'],
            ['Bh', 'Bohrium', '[270]', 'tm'], ['Hs', 'Hassium', '[269]', 'tm'], ['Mt', 'Meitnerium', '[278]', 'tm'],
            ['Ds', 'Darmstadtium', '[281]', 'tm'], ['Rg', 'Roentgenium', '[282]', 'tm'], ['Cn', 'Copernicium', '[285]', 'tm'],
            ['Nh', 'Nihonium', '[286]', 'ptm'], ['Fl', 'Flerovium', '[289]', 'ptm'], ['Mc', 'Moscovium', '[290]', 'ptm'],
            ['Lv', 'Livermorium', '[293]', 'ptm'], ['Ts', 'Tennessine', '[294]', 'hal'], ['Og', 'Oganesson', '[294]', 'ng'],
        ];

        const CAT = {
            alk: ['Alkali metal', 'metal'], ae: ['Alkaline earth metal', 'metal'], tm: ['Transition metal', 'metal'],
            ptm: ['Post-transition metal', 'metal'], mtl: ['Metalloid', 'metalloid'], nm: ['Reactive nonmetal', 'nonmetal'],
            hal: ['Halogen', 'nonmetal'], ng: ['Noble gas', 'noble'], ln: ['Lanthanide', 'metal'], an: ['Actinide', 'metal'],
        };

        // Grid position, period and group from the atomic number.
        function place(z) {
            let period; let col; let row;
            if (z <= 2) { period = 1; col = z === 1 ? 1 : 18; }
            else if (z <= 18) {
                period = z <= 10 ? 2 : 3;
                const i = z - (period === 2 ? 2 : 10);              // 1..8 within the period
                col = i <= 2 ? i : i + 10;
            } else if (z <= 54) { period = z <= 36 ? 4 : 5; col = z - (period === 4 ? 18 : 36); }
            else {
                period = z <= 86 ? 6 : 7;
                const start = period === 6 ? 55 : 87;
                const i = z - start;                                // 0-based within the period
                if (i < 2) col = i + 1;
                else if (i <= 16) { row = period === 6 ? 9 : 10; col = i + 1; }   // La–Lu / Ac–Lr rows
                else col = i - 13;                                  // Hf/Rf → group 4 … Rn/Og → group 18
            }
            row = row || period;
            const fBlock = row >= 9;
            const group = fBlock ? null : col;
            let block = 'd';
            if (fBlock) block = 'f';
            else if (col <= 2 || z === 2) block = 's';
            else if (col >= 13) block = 'p';
            return { row, col, period, group, block };
        }

        const tiles = [];
        E.forEach(([sym, name, mass, cat], i) => {
            const z = i + 1;
            const pos = place(z);
            const tile = document.createElement('button');
            tile.type = 'button';
            tile.className = `el el-${CAT[cat][1]}`;
            tile.style.gridRow = String(pos.row);
            tile.style.gridColumn = String(pos.col);
            tile.dataset.kind = CAT[cat][1];
            tile.setAttribute('aria-label', `${name}, ${z}`);
            tile.innerHTML = `<span class="el-z">${z}</span><span class="el-sym">${sym}</span>`;
            const info = { z, sym, name, mass, cat, ...pos };
            tile.addEventListener('mouseenter', () => select(info, tile));
            tile.addEventListener('focus', () => select(info, tile));
            tile.addEventListener('click', () => select(info, tile));
            table.appendChild(tile);
            tiles.push([tile, info]);
        });

        // The detail card is rebuilt on every hover, so its labels are written in the
        // current language here (and "Period" means a table row, not a time period).
        const CAT_AR = {
            alk: 'فلز قلوي', ae: 'فلز قلوي ترابي', tm: 'فلز انتقالي', ptm: 'فلز بعد انتقالي', mtl: 'شبه فلز',
            nm: 'لافلز نشط', hal: 'هالوجين', ng: 'غاز نبيل', ln: 'لانثانيد', an: 'أكتينيد',
        };
        const LBL = {
            en: { z: 'Atomic number', period: 'Period', group: 'Group', block: 'Block', mass: 'Atomic mass', predicted: 'predicted' },
            ar: { z: 'العدد الذري', period: 'الدورة', group: 'المجموعة', block: 'الفئة', mass: 'الكتلة الذرية', predicted: 'متوقَّع' },
        };

        let current = null;
        let currentInfo = null;
        function select(info, tile) {
            if (current) current.classList.remove('is-on');
            current = tile;
            currentInfo = info;
            tile.classList.add('is-on');
            const ar = isAr();
            const l = LBL[ar ? 'ar' : 'en'];
            const cat = ar ? CAT_AR[info.cat] : CAT[info.cat][0];
            const predicted = info.z >= 104;
            detail.innerHTML = `
                <div class="el-big el-${CAT[info.cat][1]}"><span class="el-z">${info.z}</span><span class="el-sym">${info.sym}</span></div>
                <div class="el-info" data-i18n-skip>
                    <div class="el-name">${info.name}</div>
                    <div class="el-cat mono-label">${cat}${predicted ? ` · ${l.predicted}` : ''}</div>
                    <dl class="el-facts">
                        <div><dt>${l.z}</dt><dd>${info.z}</dd></div>
                        <div><dt>${l.period}</dt><dd>${info.period}</dd></div>
                        <div><dt>${l.group}</dt><dd>${info.group || '—'}</dd></div>
                        <div><dt>${l.block}</dt><dd>${info.block}</dd></div>
                        <div><dt>${l.mass}</dt><dd dir="ltr">${info.mass} u</dd></div>
                    </dl>
                </div>`;
        }
        const relabel = () => { if (currentInfo) select(currentInfo, current); };
        document.getElementById('langToggle')?.addEventListener('click', () => setTimeout(relabel, 0));
        document.addEventListener('DOMContentLoaded', relabel);     // after i18n.js has applied the saved language

        // Filter chips: dim the elements that don't match.
        const chips = Array.from(document.querySelectorAll('.el-filters .chip'));
        chips.forEach((c) => c.addEventListener('click', () => {
            chips.forEach((x) => x.setAttribute('aria-pressed', String(x === c)));
            const f = c.dataset.f;
            tiles.forEach(([tile]) => tile.classList.toggle('is-dim', f !== 'all' && tile.dataset.kind !== f));
        }));

        const nickel = tiles[27];
        select(nickel[1], nickel[0]);
    })();
})();
