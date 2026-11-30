// Fixed-size visual pools. Their random sequence is independent of combat rolls.
const CAPACITY = 384;
const LIGHT_COUNT = 3;
const LIGHT_LIFE = 0.19;
const PALETTES = {
    fuego: ['#fffbe4', '#ffad39', '#a12727'],
    agua: ['#f2ffff', '#47dcff', '#2548aa'],
    aire: ['#f1fff9', '#65ffd1', '#18787a'],
    tierra: ['#fff2cb', '#dba76a', '#694226'],
    critical: ['#fffdf1', '#ffd464', '#b86426'],
    hurt: ['#ffffff', '#ff8f87', '#9e3946'],
    neutral: ['#ffffff', '#57e8ff', '#284aaf'],
};
export class ImpactEffects {
    particles = Array.from({ length: CAPACITY }, () => ({ life: 0, color: [0, 0, 0, 1] }));
    lights = Array.from({ length: LIGHT_COUNT }, () => ({ life: 0 }));
    nextParticle = 0;
    nextLight = 0;
    seed = 0x418b3291;
    random() {
        let x = this.seed;
        x ^= x << 13;
        x ^= x >>> 17;
        x ^= x << 5;
        this.seed = x;
        return (x >>> 0) / 4294967296;
    }
    spawn(x, y, dx, dy, element, critical = false, colors = null) {
        const palette = colors || PALETTES[element] || PALETTES[critical ? 'critical' : 'neutral'];
        const direction = Math.atan2(dy, dx);
        const count = critical ? 28 : 17;
        for (let i = 0; i < count; i++) {
            const p = this.particles[this.nextParticle];
            this.nextParticle = (this.nextParticle + 1) % CAPACITY;
            const spark = i % 3 === 0;
            const angle = direction + (this.random() - 0.5) * (spark ? 1.9 : 1.25);
            const speed = 105 + this.random() * (critical ? 225 : 165);
            p.x = x;
            p.y = y;
            p.height = 9;
            p.vx = Math.cos(angle) * speed;
            p.vy = Math.sin(angle) * speed;
            p.vz = 16 + this.random() * 58;
            p.life = p.max = 0.16 + this.random() * 0.22;
            p.size = spark ? 1.2 : 2 + this.random() * 2;
            p.bounce = spark;
            p.spark = spark;
            p.palette = palette;
        }
        const light = this.lights[this.nextLight];
        this.nextLight = (this.nextLight + 1) % LIGHT_COUNT;
        light.x = x;
        light.y = y - 8;
        light.r = critical ? 115 : 83;
        light.color = palette[1];
        light.life = LIGHT_LIFE;
        light.strength = critical ? 1.2 : 0.85;
        light.power = light.strength;
    }
    update(dt) {
        const drag = Math.exp(-9 * dt);
        for (const p of this.particles) {
            if (p.life <= 0)
                continue;
            p.life -= dt;
            p.vx *= drag;
            p.vy *= drag;
            p.vz -= 480 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.height += p.vz * dt;
            if (p.height < 0) {
                p.height = 0;
                p.vz = p.bounce ? -p.vz * 0.42 : 0;
                p.bounce = false;
            }
        }
        for (const light of this.lights) {
            if (light.life <= 0)
                continue;
            light.life = Math.max(0, light.life - dt);
            light.power = light.strength * (light.life / LIGHT_LIFE) ** 2;
        }
    }
    draw(renderer) {
        for (const p of this.particles) {
            if (p.life > 0)
                renderer.impactPixel(p);
        }
    }
    clear() {
        for (const p of this.particles)
            p.life = 0;
        for (const light of this.lights)
            light.life = 0;
    }
}
