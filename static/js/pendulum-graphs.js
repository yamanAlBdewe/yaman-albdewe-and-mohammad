/* =========================================================
   VX Simulator — pendulum graphs (read-only add-on)
   Reads the pendulum's state (angle in degrees, angularVelocity in rad/s,
   length, gravity, mass, time, isAnimating) that pendulum.js keeps in
   top-level variables, and draws three graphs under the canvas:
     θ(t) over the last 10 s with period markers, kinetic/potential energy,
     and the phase portrait θ vs ω. It never writes to the simulation.
   ========================================================= */
(function () {
    if (typeof angle === 'undefined' || typeof angularVelocity === 'undefined') return;
    const under = document.querySelector('.lab-under');
    if (!under) return;

    const WINDOW = 10;                 // seconds shown
    // Colours follow the page's light/dark mode (read every frame).
    const dark = () => document.documentElement.getAttribute('data-mode') === 'dark';
    const C = () => (dark()
        ? { line: '#8E9BFF', grid: 'rgba(150, 160, 255, 0.10)', axis: 'rgba(150, 160, 255, 0.22)', tick: 'rgba(142, 155, 255, 0.35)',
            pot: 'rgba(199, 205, 255, 0.28)', kin: 'rgba(110, 123, 255, 0.85)' }
        : { line: '#3B4CF0', grid: 'rgba(34, 40, 110, 0.07)', axis: 'rgba(34, 40, 110, 0.15)', tick: 'rgba(59, 76, 240, 0.25)',
            pot: 'rgba(20, 26, 74, 0.85)', kin: 'rgba(59, 76, 240, 0.75)' });

    // ---------- DOM ----------
    const strip = document.createElement('div');
    strip.className = 'pg-strip';
    strip.innerHTML = `
        <figure class="pg-card">
            <figcaption class="mono-label"><span><span>Angle</span> <span class="formula">θ(t)</span> · <span>last 10 s</span></span>
                <span class="pg-key"><i class="pg-tick"></i><span>one period</span></span></figcaption>
            <canvas id="pgAngle" aria-label="Angle against time"></canvas>
        </figure>
        <figure class="pg-card">
            <figcaption class="mono-label"><span><span>Energy</span> · <span class="formula" id="pgE">0.00 J</span></span>
                <span class="pg-key"><i class="pg-sw pg-kin"></i><span>kinetic</span> <i class="pg-sw pg-pot"></i><span>potential</span></span></figcaption>
            <canvas id="pgEnergy" aria-label="Kinetic and potential energy against time"></canvas>
        </figure>
        <figure class="pg-card">
            <figcaption class="mono-label"><span><span>Phase space</span> · <span class="formula">θ vs ω</span></span></figcaption>
            <canvas id="pgPhase" aria-label="Phase portrait"></canvas>
        </figure>`;
    under.insertBefore(strip, under.firstChild);

    const period = document.createElement('div');
    period.className = 'pg-period';
    period.innerHTML = `
        <div><span class="mono-label"><span>Period</span> · <span>measured</span></span><b class="formula" id="pgMeasured">— s</b></div>
        <div><span class="mono-label"><span>Period</span> · <span>theory</span></span><b class="formula pg-accent" id="pgTheory">— s</b></div>`;
    const readouts = document.getElementById('labReadouts');
    if (readouts) readouts.insertBefore(period, readouts.firstChild); else under.appendChild(period);

    const cA = document.getElementById('pgAngle');
    const cE = document.getElementById('pgEnergy');
    const cP = document.getElementById('pgPhase');

    // ---------- Data ----------
    let samples = [];          // {t, th (deg), w (rad/s), ke, pe}
    let crosses = [];          // times of upward zero crossings
    let measured = null;
    let lastT = -1;

    function sample() {
        if (time < lastT - 1e-9) { samples = []; crosses = []; measured = null; }   // Reset was pressed
        if (isAnimating && time !== lastT) {
            const th = angle;
            const w = angularVelocity;
            const rad = th * Math.PI / 180;
            const v = length * w;
            const ke = 0.5 * mass * v * v;
            const pe = mass * gravity * length * (1 - Math.cos(rad));
            const prev = samples[samples.length - 1];
            if (prev && prev.th < 0 && th >= 0 && w > 0) {
                const tc = prev.t + (time - prev.t) * (-prev.th / (th - prev.th));
                if (crosses.length) measured = tc - crosses[crosses.length - 1];
                crosses.push(tc);
            }
            samples.push({ t: time, th, w, ke, pe });
            const cut = time - WINDOW;
            while (samples.length && samples[0].t < cut) samples.shift();
            while (crosses.length > 1 && crosses[0] < cut) crosses.shift();
        }
        lastT = time;
    }

    function fit(canvas) {
        const dpr = window.devicePixelRatio || 1;
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
        }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        return { ctx, w, h };
    }

    function grid(ctx, w, h) {
        ctx.strokeStyle = C().grid;
        ctx.setLineDash([2, 4]);
        [0.25, 0.75].forEach((f) => { ctx.beginPath(); ctx.moveTo(0, h * f); ctx.lineTo(w, h * f); ctx.stroke(); });
        ctx.setLineDash([]);
    }

    function drawAngle() {
        const { ctx, w, h } = fit(cA);
        grid(ctx, w, h);
        const tEnd = samples.length ? samples[samples.length - 1].t : 0;
        const t0 = tEnd - WINDOW;
        const amp = Math.max(5, ...samples.map((s) => Math.abs(s.th))) * 1.15;
        const X = (t) => ((t - t0) / WINDOW) * w;
        const Y = (th) => h / 2 - (th / amp) * (h / 2 - 6);
        ctx.strokeStyle = C().tick;
        crosses.forEach((t) => { if (t >= t0) { ctx.beginPath(); ctx.moveTo(X(t), 4); ctx.lineTo(X(t), h - 4); ctx.stroke(); } });
        ctx.strokeStyle = C().axis;
        ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
        ctx.strokeStyle = C().line;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        samples.forEach((s, i) => (i ? ctx.lineTo(X(s.t), Y(s.th)) : ctx.moveTo(X(s.t), Y(s.th))));
        ctx.stroke();
        ctx.lineWidth = 1;
    }

    function drawEnergy() {
        const { ctx, w, h } = fit(cE);
        grid(ctx, w, h);
        if (samples.length < 2) return;
        const tEnd = samples[samples.length - 1].t;
        const t0 = tEnd - WINDOW;
        const max = Math.max(1e-9, ...samples.map((s) => s.ke + s.pe)) * 1.1;
        const X = (t) => ((t - t0) / WINDOW) * w;
        const Y = (e) => h - 4 - (e / max) * (h - 8);
        // potential (bottom band)
        ctx.fillStyle = C().pot;
        ctx.beginPath();
        ctx.moveTo(X(samples[0].t), Y(0));
        samples.forEach((s) => ctx.lineTo(X(s.t), Y(s.pe)));
        ctx.lineTo(X(tEnd), Y(0));
        ctx.closePath();
        ctx.fill();
        // kinetic stacked on top
        ctx.fillStyle = C().kin;
        ctx.beginPath();
        samples.forEach((s, i) => (i ? ctx.lineTo(X(s.t), Y(s.pe + s.ke)) : ctx.moveTo(X(s.t), Y(s.pe + s.ke))));
        for (let i = samples.length - 1; i >= 0; i--) ctx.lineTo(X(samples[i].t), Y(samples[i].pe));
        ctx.closePath();
        ctx.fill();
    }

    function drawPhase() {
        const { ctx, w, h } = fit(cP);
        ctx.strokeStyle = C().axis;
        ctx.beginPath(); ctx.moveTo(w / 2, 4); ctx.lineTo(w / 2, h - 4); ctx.moveTo(8, h / 2); ctx.lineTo(w - 8, h / 2); ctx.stroke();
        if (!samples.length) return;
        const thMax = Math.max(0.05, ...samples.map((s) => Math.abs(s.th * Math.PI / 180))) * 1.15;
        const wMax = Math.max(0.05, ...samples.map((s) => Math.abs(s.w))) * 1.15;
        const r = Math.min(w, h) / 2 - 8;
        const X = (th) => w / 2 + (th * Math.PI / 180 / thMax) * r;
        const Y = (om) => h / 2 - (om / wMax) * r;
        ctx.strokeStyle = C().line;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        samples.forEach((s, i) => (i ? ctx.lineTo(X(s.th), Y(s.w)) : ctx.moveTo(X(s.th), Y(s.w))));
        ctx.stroke();
        const last = samples[samples.length - 1];
        ctx.fillStyle = C().line;
        ctx.beginPath(); ctx.arc(X(last.th), Y(last.w), 4, 0, Math.PI * 2); ctx.fill();
        ctx.lineWidth = 1;
    }

    function numbers() {
        const T0 = 2 * Math.PI * Math.sqrt(length / gravity);
        document.getElementById('pgTheory').textContent = `${T0.toFixed(3)} s`;
        document.getElementById('pgMeasured').textContent = measured ? `${measured.toFixed(3)} s` : '— s';
        const last = samples[samples.length - 1];
        document.getElementById('pgE').textContent = `${last ? (last.ke + last.pe).toFixed(2) : '0.00'} J`;
    }

    function frame() {
        sample();
        drawAngle();
        drawEnergy();
        drawPhase();
        numbers();
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
})();
