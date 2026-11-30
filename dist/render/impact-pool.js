// @ts-nocheck — fixed typed-array impact pool.
// Bounded visual-only pool. No per-particle allocation, no gameplay RNG.
const CAPACITY = 1536, LIGHTS = 12, clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const HEXES = { fuego: ['#fff8df', '#ffd05a', '#ff6436', '#99213e'], agua: ['#f4ffff', '#57efff', '#237fe6', '#25376f'], aire: ['#f5fff7', '#8dffe1', '#21c8a9', '#246c7c'], tierra: ['#fff2d6', '#bcff95', '#63be88', '#63426c'], martillo: ['#fff7dd', '#ffd19a', '#c39b81', '#66516f'], arco: ['#ffffff', '#d5faff', '#72c7e9', '#425f8d'], lanza: ['#ffffff', '#a6f5ff', '#6ba5e5', '#494a91'], espada: ['#ffffff', '#b7edff', '#7a9ce7', '#504b81'], crit: ['#fffbe9', '#ffe58c', '#ffad54', '#b35345'] };
const rgb = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const PALETTES = Object.fromEntries(Object.entries(HEXES).map(([k, v]) => [k, v.map(rgb).flat()]));
export class ImpactPool {
    constructor(capacity = CAPACITY) {
        this.capacity = capacity;
        this.cursor = 0;
        this.active = 0;
        this.seed = 712367;
        this.time = 0;
        this.flash = new Map();
        for (const k of ['x', 'y', 'vx', 'vy', 'z', 'vz', 'life', 'max', 'size', 'spark'])
            this[k] = new Float32Array(capacity);
        this.motif = new Uint8Array(capacity);
        this.colors = new Float32Array(capacity * 12);
        this.lights = Array.from({ length: LIGHTS }, () => ({ x: 0, y: 0, r: 0, color: '#fff', power: 0, life: 0, max: .22, strength: 0 }));
        this.lightCursor = 0;
    }
    random() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
    clear() { this.life.fill(0); this.active = 0; this.cursor = 0; this.flash.clear(); for (const l of this.lights) {
        l.life = 0;
        l.power = 0;
    } }
    palette(element, weapon, critical) { return critical ? 'crit' : PALETTES[element] ? element : PALETTES[weapon] ? weapon : weapon === 'espada_corta' ? 'espada' : 'espada'; }
    emit(x, y, angle, { element = null, weapon = 'espada', critical = false, rank = 1, gradient = null } = {}) {
        if (!Number.isFinite(x) || !Number.isFinite(y))
            return;
        if (!Number.isFinite(angle))
            angle = 0;
        const name = this.palette(element, weapon, critical), palette = Array.isArray(gradient) && gradient.length === 4 && gradient.every(c => /^#[0-9a-f]{6}$/i.test(c)) ? gradient.map(rgb).flat() : PALETTES[name];
        const n = clamp(12 + Math.round(rank) * 2 + (critical ? 8 : 0), 12, 30), spread = weapon === 'martillo' ? 1.25 : .85;
        for (let j = 0; j < n; j++) {
            const i = this.cursor;
            this.cursor = (i + 1) % this.capacity;
            if (this.life[i] <= 0)
                this.active++;
            const spark = j % 3 === 0, a = angle + (this.random() - .5) * spread * 2, speed = (spark ? 150 : 230) + this.random() * (spark ? 170 : 270);
            this.motif[i] = element === 'fuego' ? 1 : element === 'agua' ? 2 : element === 'tierra' ? 3 : element === 'aire' ? 4 : 0;
            this.x[i] = x;
            this.y[i] = y;
            this.vx[i] = Math.cos(a) * speed;
            this.vy[i] = Math.sin(a) * speed;
            this.z[i] = 2;
            this.vz[i] = spark ? 65 + this.random() * 95 : 18 + this.random() * 48;
            this.max[i] = this.life[i] = (spark ? .24 : .17) + this.random() * (spark ? .28 : .19);
            this.size[i] = (spark ? 1.2 : 2.1) + this.random() * (spark ? 1.2 : 2.3);
            this.spark[i] = spark ? 1 : 0;
            this.colors.set(palette, i * 12);
        }
        const l = this.lights[this.lightCursor];
        this.lightCursor = (this.lightCursor + 1) % LIGHTS;
        l.x = x;
        l.y = y;
        l.r = critical ? 125 : 85 + rank * 5;
        l.color = gradient?.[1] && /^#[0-9a-f]{6}$/i.test(gradient[1]) ? gradient[1] : HEXES[name][1];
        l.max = l.life = critical ? .28 : .19;
        l.strength = l.power = critical ? 1.5 : 1.05;
    }
    mark(key) { if (key != null)
        this.flash.set(key, this.time + .10); }
    flashAmount(key) { return clamp(((this.flash.get(key) || 0) - this.time) / .10, 0, 1); }
    tick(dt) {
        dt = clamp(dt, 0, .05);
        this.time += dt;
        const drag = Math.exp(-9 * dt);
        for (let i = 0; i < this.capacity; i++) {
            if (this.life[i] <= 0)
                continue;
            this.life[i] -= dt;
            if (this.life[i] <= 0) {
                this.life[i] = 0;
                this.active--;
                continue;
            }
            const motif = this.motif[i];
            if (motif === 3)
                this.vy[i] += Math.sin(this.time * 9 + i) * 95 * dt;
            if (motif === 4)
                this.vy[i] += Math.cos(this.time * 16 + i) * 210 * dt;
            const friction = motif === 4 ? Math.exp(-4 * dt) : drag;
            this.vx[i] *= friction;
            this.vy[i] *= friction;
            this.x[i] += this.vx[i] * dt;
            this.y[i] += this.vy[i] * dt;
            this.vz[i] -= (this.spark[i] ? 480 : 260) * dt;
            this.z[i] += this.vz[i] * dt;
            if (this.z[i] < 0) {
                this.z[i] = 0;
                this.vz[i] = this.motif[i] !== 2 && this.spark[i] && Math.abs(this.vz[i]) > 18 ? -this.vz[i] * .32 : 0;
                this.vx[i] *= .64;
                this.vy[i] *= .64;
            }
        }
        for (const l of this.lights) {
            l.life = Math.max(0, l.life - dt);
            l.power = l.strength * (l.life / l.max) ** 2;
        }
        for (const [key, until] of this.flash)
            if (until <= this.time)
                this.flash.delete(key);
    }
    addLights(out, max = 4) { let count = 0; for (let j = 0; j < LIGHTS && count < max; j++) {
        const l = this.lights[(this.lightCursor + LIGHTS - 1 - j) % LIGHTS];
        if (l.life > 0) {
            out.push(l);
            count++;
        }
    } }
    drawFloor(renderer) {
        for (let i = 0; i < this.capacity; i++) {
            if (this.life[i] <= 0 || !this.motif[i] || i % 3 !== 0)
                continue;
            const remaining = this.life[i] / this.max[i], k = i * 12 + 3;
            const spread = this.motif[i] === 2 ? 11 : 7;
            renderer.impactQuad(this.x[i], this.y[i] + 2, spread * (2 - remaining), 3, 0, this.colors[k], this.colors[k + 1], this.colors[k + 2], remaining * .34 / (1 + this.z[i] * .05), 0, 5);
        }
    }
    draw(renderer) {
        for (let i = 0; i < this.capacity; i++) {
            if (this.life[i] <= 0)
                continue;
            const q = clamp(1 - this.life[i] / this.max[i], 0, 1), p = Math.min(2, Math.floor(q * 3)), t = q * 3 - p, k = i * 12 + p * 3;
            const width = this.size[i] * (1 - q), speed = Math.hypot(this.vx[i], this.vy[i]), length = width * (1 + Math.min(3.8, speed / 95)), a = Math.atan2(this.vy[i] - this.vz[i] * .25, this.vx[i]), c = this.colors;
            renderer.impactQuad(this.x[i], this.y[i] - this.z[i], length, width, a, c[k] + (c[k + 3] - c[k]) * t, c[k + 1] + (c[k + 4] - c[k + 1]) * t, c[k + 2] + (c[k + 5] - c[k + 2]) * t, Math.min(1, (1 - q) * 2.5), 1 + 2.5 * (1 - q), this.motif[i]);
        }
    }
}
