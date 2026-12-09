// Shared helper that draws small time-series graphs into the telemetry
// cards that sit *below* a simulation canvas (never on top of it).
// Each graph canvas is sized from its CSS box and scaled for HiDPI screens.
window.Telemetry = (function () {
    function prepare(canvas) {
        const dpr = window.devicePixelRatio || 1;
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        const pw = Math.round(w * dpr);
        const ph = Math.round(h * dpr);
        if (canvas.width !== pw || canvas.height !== ph) {
            canvas.width = pw;
            canvas.height = ph;
        }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        return { ctx, w, h };
    }

    // Graph cards sit on light surfaces in the lab layout (.on-light) unless the page is in dark mode.
    function palette(canvas) {
        const pageDark = document.documentElement.getAttribute('data-mode') === 'dark';
        const dark = pageDark || !(canvas && canvas.closest('.on-light'));
        return {
            axis: dark ? 'rgba(163, 169, 214, 0.45)' : 'rgba(84, 90, 140, 0.35)',
            grid: dark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(34, 40, 110, 0.07)',
            text: dark ? '#A3A9D6' : '#6B7099',
        };
    }

    /**
     * Plot a series of numbers.
     * opts.color    line colour
     * opts.max      top of the y-axis (default: max of data)
     * opts.min      bottom of the y-axis (default 0)
     * opts.capacity number of samples spanning the x-axis (default: data.length)
     * opts.markers  [{x: 0..1, label: '1τ'}] dashed vertical markers
     */
    function plot(canvas, data, opts) {
        if (!canvas) return;
        const o = opts || {};
        const { ctx, w, h } = prepare(canvas);
        if (w < 10 || h < 10) return;
        const c = palette(canvas);
        const pad = { l: 8, r: 10, t: 6, b: 16 };
        const pw = w - pad.l - pad.r;
        const ph = h - pad.t - pad.b;

        ctx.strokeStyle = c.grid;
        ctx.lineWidth = 1;
        for (let i = 1; i < 4; i++) {
            const y = Math.round(pad.t + (ph * i) / 4) + 0.5;
            ctx.beginPath();
            ctx.moveTo(pad.l, y);
            ctx.lineTo(pad.l + pw, y);
            ctx.stroke();
        }

        ctx.strokeStyle = c.axis;
        ctx.beginPath();
        ctx.moveTo(pad.l + 0.5, pad.t);
        ctx.lineTo(pad.l + 0.5, pad.t + ph + 0.5);
        ctx.lineTo(pad.l + pw, pad.t + ph + 0.5);
        ctx.stroke();

        ctx.fillStyle = c.text;
        ctx.font = '10px Inter, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText('t', pad.l + pw, h - 3);

        let lastLabelX = -Infinity;
        (o.markers || []).forEach(m => {
            const x = pad.l + m.x * pw;
            ctx.strokeStyle = c.axis;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(x, pad.t);
            ctx.lineTo(x, pad.t + ph);
            ctx.stroke();
            ctx.setLineDash([]);
            // Only label markers that have room, so labels never overprint.
            if (x - lastLabelX >= 20 && x < pad.l + pw - 12) {
                ctx.textAlign = 'center';
                ctx.fillText(m.label, x, h - 3);
                lastLabelX = x;
            }
        });

        if (!data || data.length < 2) return;
        const min = o.min !== undefined ? o.min : 0;
        const max = o.max !== undefined ? o.max : Math.max(...data, min + 1e-9);
        const span = (max - min) || 1;
        const n = Math.max(o.capacity || data.length, 2);

        ctx.strokeStyle = o.color || '#3B4CF0';
        ctx.lineWidth = 1.75;
        ctx.lineJoin = 'round';
        ctx.shadowColor = o.color || '#3B4CF0';
        ctx.shadowBlur = 0;   // thin, precise lines: no glow
        ctx.beginPath();
        data.forEach((v, i) => {
            const x = pad.l + (i / (n - 1)) * pw;
            const clamped = Math.max(min, Math.min(max, v));
            const y = pad.t + ph - ((clamped - min) / span) * ph;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.shadowBlur = 0;
    }

    return { plot };
})();
