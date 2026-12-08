(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const canvas = $('experimentCanvas'), ctx = canvas.getContext('2d');
    const chart = $('histogramCanvas'), chartCtx = chart.getContext('2d');
    const materials = {
        gold: { name: 'Золото', z: 79, note: 'Тяжёлое ядро — заметное рассеяние' },
        silver: { name: 'Серебро', z: 47, note: 'Среднее ядро — умеренное рассеяние' },
        copper: { name: 'Медь', z: 29, note: 'Более лёгкое ядро — слабое рассеяние' },
        aluminium: { name: 'Алюминий', z: 13, note: 'Лёгкое ядро — почти прямой поток' }
    };
    const state = { particles: [], angles: [], completed: 0, hits: 0, raf: 0, running: false, paused: false, startTime: 0, lastTime: 0, physicsAccumulator: 0, randomState: 0x4d595df4, rows: [], canvasSize: { w: 0, h: 0 } };

    const registrationScreenRatio = .62;

    function setCanvasSize(w, h) { state.canvasSize = { w, h }; }
    const stars = Array.from({ length: 95 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.4 + .25, a: Math.random() * .65 + .2 }));

    function sizeCanvas(element, context) {
        const ratio = window.devicePixelRatio || 1, box = element.getBoundingClientRect();
        element.width = Math.max(1, Math.floor(box.width * ratio)); element.height = Math.max(1, Math.floor(box.height * ratio));
        context.setTransform(ratio, 0, 0, ratio, 0, 0); return { w: box.width, h: box.height };
    }
    function randomUnit() { state.randomState = (1664525 * state.randomState + 1013904223) >>> 0; return state.randomState / 4294967296; }
    function geometry() { const box = canvas.getBoundingClientRect(); return { w: box.width, h: box.height, source: box.width * .1, foil: box.width * .52, screen: box.width * registrationScreenRatio, cy: box.height * .51 }; }
    function drawScene() {
        const { w, h } = sizeCanvas(canvas, ctx), g = { w, h, source: w * .1, foil: w * .52, screen: w * registrationScreenRatio, cy: h * .51 };
        g.screenRadius = Math.max(30, Math.min(h * .45, w - g.screen - 12));
        setCanvasSize(w, h);
        ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#050914'; ctx.fillRect(0, 0, w, h);
        stars.forEach(s => { ctx.globalAlpha = s.a; ctx.fillStyle = '#d7e7ff'; ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2); ctx.fill(); }); ctx.globalAlpha = 1;
        ctx.strokeStyle = '#243b66'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(g.screen - 24, g.cy, h * .62, -Math.PI * .55, Math.PI * .55); ctx.stroke();
        ctx.strokeStyle = '#527cb6'; ctx.lineWidth = 1; ctx.setLineDash([4, 7]); ctx.beginPath(); ctx.moveTo(g.source, g.cy); ctx.lineTo(g.screen + g.screenRadius, g.cy); ctx.stroke(); ctx.setLineDash([]);
        const foilGradient = ctx.createLinearGradient(g.foil - 12, 0, g.foil + 12, 0); foilGradient.addColorStop(0, '#344d72'); foilGradient.addColorStop(.5, '#a7c8f033'); foilGradient.addColorStop(1, '#1d3456'); ctx.fillStyle = foilGradient; ctx.strokeStyle = '#6e89b2'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(g.foil - 10, h * .22); ctx.lineTo(g.foil + 16, h * .27); ctx.lineTo(g.foil + 16, h * .78); ctx.lineTo(g.foil - 10, h * .73); ctx.closePath(); ctx.fill(); ctx.stroke();
        g.nuclei = []; for (let row = 0; row < 5; row++) for (let col = 0; col < 2; col++) g.nuclei.push({ x: g.foil - 2 + col * 15 + (row % 2 ? 5 : 0), y: h * .3 + row * h * .1 });
        ctx.fillStyle = '#ffc967'; g.nuclei.forEach(nucleus => { ctx.beginPath(); ctx.shadowBlur = 10; ctx.shadowColor = '#ffc457'; ctx.arc(nucleus.x, nucleus.y, 7, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; });
        ctx.strokeStyle = '#4d79b5'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(g.screen, g.cy, g.screenRadius, -Math.PI * .5, Math.PI * .5); ctx.stroke();
        ctx.fillStyle = '#b8cbed'; ctx.font = '12px system-ui'; ctx.fillText('Источник α-частиц', 18, 28); ctx.fillText('Тонкая фольга', g.foil - 32, 28); ctx.fillText('Экран регистрации', Math.min(w * .69 - 74, w - 112), 28);
        return g;
    }
    function newParticle(g) {
        const y = g.cy + (randomUnit() - .5) * Math.min(115, g.h * .34);
        return { x: g.source, y, vx: 2.2, vy: 0, initialVx: 2.2, initialVy: 0, angle: 0, target: g.foil, phase: 'flight', trail: [], color: '#63f5b5', hit: false };
    }
    function launch() {
        if (state.running) return;
        if (state.completed >= Number($('particleCount').value) || state.particles.length === 0) { state.particles = []; state.angles = []; state.completed = 0; state.hits = 0; state.randomState = 0x4d595df4; state.physicsAccumulator = 0; }
        state.running = true; state.paused = false; state.startTime = performance.now(); state.lastTime = state.startTime; $('startButton').querySelector('span').textContent = 'Идёт опыт'; $('pauseButton').disabled = false; $('statusText').textContent = 'Эксперимент выполняется'; if (!state.raf) state.raf = requestAnimationFrame(frame);
    }
    function pause() { if (!state.running) return; state.running = false; state.paused = true; $('statusText').textContent = 'Пауза'; $('startButton').querySelector('span').textContent = 'Продолжить'; }
    function reset() { state.running = false; state.paused = false; state.particles = []; state.angles = []; state.completed = 0; state.hits = 0; state.physicsAccumulator = 0; state.randomState = 0x4d595df4; if (state.raf) cancelAnimationFrame(state.raf); state.raf = 0; $('startButton').querySelector('span').textContent = 'Запустить'; $('pauseButton').disabled = true; $('statusText').textContent = 'Готов к запуску'; updateStats(); drawScene(); drawHistogram(); }
    function finish() { state.running = false; state.paused = false; $('pauseButton').disabled = true; $('startButton').querySelector('span').textContent = 'Запустить'; $('statusText').textContent = 'Эксперимент завершён'; state.rows.push({ material: materials[$('material').value].name, count: state.completed, direct: state.completed - state.hits, scattered: state.hits, angle: averageAngle(), maxAngle: maxAngle() }); renderRows(); $('exportCsv').disabled = false; }
    function averageAngle() { return state.angles.length ? state.angles.reduce((a, b) => a + b, 0) / state.angles.length : 0; }
    function maxAngle() { return state.angles.length ? Math.max(...state.angles) : 0; }
    function updateStats() { const count = state.completed, direct = count ? Math.round((count - state.hits) / count * 100) : 0, scattered = count ? Math.round(state.hits / count * 100) : 0; $('countValue').textContent = count; $('straightValue').innerHTML = `${direct} <small>%</small>`; $('scatteredValue').innerHTML = `${scattered} <small>%</small>`; $('angleValue').textContent = `${averageAngle().toFixed(1)}°`; $('maxAngleValue').textContent = `${maxAngle().toFixed(1)}°`; const total = Number($('particleCount').value); $('progressText').textContent = `${Math.round(count / total * 100)}%`; $('progressBar').style.width = `${Math.min(100, count / total * 100)}%`; }
    function registrationIntersection(p, nextX, nextY, g) {
        const cx = g.screen, cy = g.cy, dx = nextX - p.x, dy = nextY - p.y;
        const fx = p.x - cx, fy = p.y - cy, radius = g.screenRadius;
        const a = dx * dx + dy * dy;
        if (a === 0) return null;
        const b = 2 * (fx * dx + fy * dy);
        const c = fx * fx + fy * fy - radius * radius;
        const discriminant = b * b - 4 * a * c;
        if (discriminant < 0) return null;
        const sqrt = Math.sqrt(discriminant);
        const roots = [(-b - sqrt) / (2 * a), (-b + sqrt) / (2 * a)].sort((a, b) => a - b);
        for (const t of roots) {
            if (t < 0 || t > 1) continue;
            const x = p.x + dx * t, y = p.y + dy * t;
            if (x >= cx - 0.5) return { x, y };
        }
        return null;
    }
    function registerParticle(p) {
        if (p.registered) return;
        const finalAngle = Math.min(180, Math.abs(Math.atan2(p.vy, p.vx) * 180 / Math.PI));
        p.angle = finalAngle * Math.PI / 180;
        state.completed++;
        state.angles.push(finalAngle);
        if (finalAngle > 10) state.hits++;
        p.registered = true;
    }
    function advance(p, g, dt) {
        if (p.phase === 'fading') {
            p.fade -= dt * 7;
            return p.fade > 0;
        }
        const energy = Number($('energy').value), material = materials[$('material').value];
        const step = dt * 60, travelStep = step * 2.7, interactionRange = 105;
        const substeps = 3, substep = travelStep / substeps;
        p.trail.push({ x: p.x, y: p.y }); if (p.trail.length > 13) p.trail.shift();
        for (let iteration = 0; iteration < substeps; iteration++) {
            if (p.x >= g.foil - interactionRange && p.x <= g.foil + interactionRange) {
                let ax = 0, ay = 0;
                const coupling = 42 * (material.z / 79) * (5 / energy);
                g.nuclei.forEach(nucleus => {
                    const dx = p.x - nucleus.x, dy = p.y - nucleus.y;
                    const softenedR2 = Math.max(dx * dx + dy * dy, 16);
                    const inverseR3 = 1 / Math.pow(softenedR2, 1.5);
                    ax += coupling * dx * inverseR3;
                    ay += coupling * dy * inverseR3;
                });
                p.vx += ax * substep;
                p.vy += ay * substep;
                const velocity = Math.hypot(p.vx, p.vy) || p.initialVx;
                const conservedSpeed = Math.hypot(p.initialVx, p.initialVy);
                p.vx *= conservedSpeed / velocity;
                p.vy *= conservedSpeed / velocity;
                p.angle = Math.atan2(p.vy, p.vx);
            }
            const nextX = p.x + p.vx * substep;
            const nextY = p.y + p.vy * substep;
            if (p.vx > 0) {
                const contact = registrationIntersection(p, nextX, nextY, g);
                if (contact) {
                    p.x = contact.x;
                    p.y = contact.y;
                    p.trail.push({ x: p.x, y: p.y });
                    registerParticle(p);
                    return false;
                }
            }
            p.x = nextX;
            p.y = nextY;
            if (p.phase === 'flight' && p.x >= p.target) {
                p.phase = 'scattered';
            }
        }
        if (p.x < g.source - 30) { registerParticle(p); return false; } return true;
    }
    function drawParticles() { state.particles.forEach(p => { ctx.globalAlpha = p.fade ?? 1; if (p.trail.length > 1) { ctx.strokeStyle = p.color + '55'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(p.trail[0].x, p.trail[0].y); p.trail.slice(1).forEach(t => ctx.lineTo(t.x, t.y)); ctx.stroke(); } ctx.fillStyle = p.color; ctx.shadowColor = p.color; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; }); ctx.globalAlpha = 1; }
    function frame(time) { state.raf = 0; const g = drawScene(); const speed = Number($('speed').value), elapsed = Math.min(34, time - state.lastTime) / 1000; state.lastTime = time; if (state.running) { const total = Number($('particleCount').value), fixedDt = 1 / 60; state.physicsAccumulator += elapsed * speed; let ticks = 0; while (state.physicsAccumulator >= fixedDt && ticks < 12 && state.running) { while (state.particles.length < Math.min(18, total - state.completed)) state.particles.push(newParticle(g)); state.particles = state.particles.filter(p => advance(p, g, fixedDt)); state.physicsAccumulator -= fixedDt; ticks++; if (state.completed >= total && state.particles.length === 0) { finish(); return; } } drawParticles(); updateStats(); drawHistogram(); state.raf = requestAnimationFrame(frame); } else { drawParticles(); } }
    function drawHistogram() { const { w, h } = sizeCanvas(chart, chartCtx), bins = Array(18).fill(0); state.angles.forEach(a => bins[Math.min(17, Math.floor(Math.max(0, a) / 10))]++); const max = Math.max(1, ...bins); chartCtx.clearRect(0, 0, w, h); chartCtx.strokeStyle = '#203250'; chartCtx.lineWidth = 1; for (let y = 1; y < 4; y++) { chartCtx.beginPath(); chartCtx.moveTo(0, h - y * h / 4); chartCtx.lineTo(w, h - y * h / 4); chartCtx.stroke(); } const gap = 2, bar = w / bins.length - gap; bins.forEach((v, i) => { const bh = v / max * (h - 12); const gradient = chartCtx.createLinearGradient(0, h - bh, 0, h); gradient.addColorStop(0, '#6d9cff'); gradient.addColorStop(1, '#44d7b1'); chartCtx.fillStyle = gradient; chartCtx.fillRect(i * (w / bins.length) + gap / 2, h - bh, bar, bh); }); }
    function renderRows() { $('resultsBody').innerHTML = state.rows.map((r, i) => `<tr><td>${i + 1}</td><td>${r.material}</td><td>${r.count}</td><td>${r.direct}</td><td>${r.scattered}</td><td>${r.angle.toFixed(1)}°</td><td>${r.maxAngle.toFixed(1)}°</td></tr>`).join(''); }
    function exportCsv() { const header = '№,Материал,Частиц,Прямые,Рассеянные,Средний угол (град.),Максимальный угол (град.)'; const content = [header, ...state.rows.map((r, i) => `${i + 1},${r.material},${r.count},${r.direct},${r.scattered},${r.angle.toFixed(1)},${r.maxAngle.toFixed(1)}`)].join('\n'); const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob(['\ufeff' + content], { type: 'text/csv;charset=utf-8' })); link.download = 'rutherford-results.csv'; link.click(); URL.revokeObjectURL(link.href); }
    $('startButton').addEventListener('click', launch); $('pauseButton').addEventListener('click', pause); $('resetButton').addEventListener('click', reset); $('exportCsv').addEventListener('click', exportCsv);
    $('material').addEventListener('change', () => { $('materialNote').textContent = materials[$('material').value].note; reset(); });
    $('particleCount').addEventListener('input', e => $('particleCountOutput').textContent = e.target.value); $('energy').addEventListener('input', e => $('energyOutput').textContent = `${Number(e.target.value).toFixed(1).replace('.', ',')} МэВ`); $('speed').addEventListener('input', e => $('speedOutput').textContent = `${e.target.value}×`);
    window.addEventListener('resize', () => {
        const previous = { ...state.canvasSize };
        drawScene();
        const current = state.canvasSize;
        if (previous.w > 0 && previous.h > 0 && (previous.w !== current.w || previous.h !== current.h)) {
            const rx = current.w / previous.w, ry = current.h / previous.h;
            state.particles.forEach(p => {
                p.x *= rx; p.y *= ry; p.target *= rx;
                p.trail.forEach(point => { point.x *= rx; point.y *= ry; });
            });
        }
        drawHistogram();
    }); drawScene(); drawHistogram();
})();