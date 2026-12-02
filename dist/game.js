import { ARMOR, TIERS, ELEMENTS, equipmentStats, materialDrop, monsterTier, forgeRecipes, upgradeGold } from './forge.js';
import { MATERIALS, materialSprite } from './materials.js';
import { loadDecoration, frameAt } from './decorations.js';
import { battlements } from './bastion.js';
// @ts-nocheck — original simulation migrated incrementally.
import { publishedRooms } from './published-rooms.js';
import { createRenderer } from './render/three-renderer.js';
import { generateTerrain, customTerrain, clearAt, jumpTarget, drawTerrain } from './room-terrain.js';
import { drawHeroSprite } from './hero-sprites.js';
export const ready = (async () => {
    const canvas = document.getElementById('game'), ctx = await createRenderer(canvas);
    ctx.imageSmoothingEnabled = false;
    await ctx.loadHeroSheet(new URL('../assets/hero-compass.png', import.meta.url).href);
    const W = canvas.width, H = canvas.height, tile = 48, keys = {};
    await ctx.loadHeroSheet(new URL('../assets/decoraciones/nocturna.png', import.meta.url).href, 'floorSheet');
    const [north, south, west, east, fountain, shieldDecoration] = await Promise.all(['norte', 'sur', 'oeste', 'este', 'fuente', 'escudo'].map(name => loadDecoration(ctx, name)));
    const gates = { n: north, s: south, w: west, e: east };
    const gateTimes = new Map();
    const basin = { x: W / 2 - 110, y: H / 2 - 65, rx: 51, ry: 22 };
    // hands: 1 = una mano (permite escudo en la mano izquierda), 2 = dos manos (ocupa ambas).
    const WEAPONS = {
        espada_corta: { n: 'Espada corta', hands: 1, reach: 62, arc: 1.7, as: 2.4, dmg: 12, crit: .08 },
        espada: { n: 'Espada', hands: 2, reach: 74, arc: 1.8, as: 2.0, dmg: 18, crit: .10 },
        lanza: { n: 'Lanza', hands: 2, reach: 118, arc: .7, as: 1.65, dmg: 20, crit: .05 },
        martillo: { n: 'Martillo', hands: 2, reach: 62, arc: 6.3, as: 1.05, dmg: 32, crit: .05 },
        baston: { n: 'Bastón', hands: 2, reach: 365, arc: 0, as: 1.5, dmg: 11, crit: .06, proj: 1, pspd: 470 },
        varita: { n: 'Varita', hands: 1, reach: 300, arc: 0, as: 2.1, dmg: 10, crit: .07, proj: 1, pspd: 430 },
        arco: { n: 'Arco', hands: 2, reach: 420, arc: 0, as: 2, dmg: 13, crit: .08, proj: 1, pspd: 560 }
    };
    const ELEMS = { fuego: { n: 'Fuego', c: '#ff484f' }, agua: { n: 'Agua', c: '#38d9ff' }, tierra: { n: 'Tierra', c: '#ffc15b' }, aire: { n: 'Aire', c: '#39f5ab' } };
    const swords = ['espada_corta', 'espada'], heavy = ['martillo', 'lanza'], mage = ['varita', 'baston'], bows = ['arco'];
    // Each upgrade replaces named properties and remains active at higher ranks.
    // damage is the base total for a persistent field, divided among its ticks.
    const SPELLS = {
        fireball: { n: 'Bola de fuego', element: 'fuego', weapons: mage, kind: 'projectile', mana: 20, cd: 5, damage: 30, range: 400, speed: 360, radius: 70, desc: 'Proyectil mágico que explota al impactar o agotar alcance.', up: [{ burn: 3, burnDps: 5 }, { radius: 90 }, { field: 3, fieldDamage: 12 }, { chain: 1 }] },
        fire_spin: { n: 'Torbellino ígneo', element: 'fuego', weapons: swords, kind: 'circle', mana: 20, cd: 5, damage: 24, range: 90, radius: 90, burn: 2, burnDps: 4, desc: 'Corte circular que quema.', up: [{ burn: 3 }, { radius: 110, range: 110 }, { burnDps: 7 }, { field: 3, fieldDamage: 12 }] },
        volcanic: { n: 'Impacto volcánico', element: 'fuego', weapons: heavy, kind: 'leap', mana: 30, cd: 8, damage: 32, range: 200, radius: 82, duration: 0, tick: 1, desc: 'Salto al objetivo y golpe de fuego. Desde poco común deja lava que quema.', up: [{ duration: 3, burn: 2, burnDps: 4, radius: 90 }, { duration: 4, radius: 100 }, { burn: 3, burnDps: 5 }, { duration: 5, radius: 115, stun: .6 }] },
        fire_arrow: { n: 'Flecha incendiaria', element: 'fuego', weapons: bows, kind: 'projectile', mana: 20, cd: 5, damage: 26, range: 430, speed: 580, radius: 58, burn: 2, burnDps: 4, desc: 'Flecha explosiva con quemadura.', up: [{ burn: 3 }, { radius: 78 }, { range: 520, speed: 680 }, { field: 3, fieldDamage: 15 }] },
        frost_cut: { n: 'Corte acuático', element: 'agua', weapons: swords, kind: 'cone', mana: 15, cd: 4, damage: 22, range: 95, radius: 0, arc: 1.75, slow: 2, slowFactor: .45, frozenBonus: .25, desc: 'Corte de espada con salpicaduras de agua que amplían el alcance; daño adicional contra ralentizados.', up: [{ slow: 3 }, { range: 120, arc: 2.1 }, { frozenBonus: .5 }, { stun: .65 }] },
        polar_thrust: { n: 'Estocada polar', element: 'agua', weapons: ['lanza'], kind: 'line', mana: 25, cd: 7, damage: 30, range: 180, radius: 25, stun: 1, desc: 'Estocada lineal que inmoviliza.', up: [{ range: 220 }, { stun: 1.5 }, { radius: 38, slow: 2, slowFactor: .5 }, { stun: 2.1 }] },
        ice_rain: { n: 'Lluvia de hielo', element: 'agua', weapons: bows, kind: 'ground', mana: 30, cd: 9, damage: 36, range: 430, radius: 85, duration: 3, tick: .5, slow: 1.25, slowFactor: .45, desc: 'Flechas heladas sobre el área elegida.', up: [{ radius: 105 }, { duration: 4 }, { slowFactor: .65 }, { stun: .35, tick: .4 }] },
        healing_spring: { n: 'Fuente vital', element: 'agua', weapons: mage, kind: 'heal', mana: 35, cd: 12, damage: 0, range: 320, radius: 90, duration: 4, tick: 1, heal: 32, desc: 'Fuente que cura a quienes permanecen en su área.', up: [{ radius: 110 }, { duration: 5 }, { heal: 44 }, { shield: 22, shieldTime: 3 }] },
        stone_armor: { n: 'Coraza pétrea', element: 'tierra', weapons: swords, kind: 'shield', mana: 25, cd: 10, damage: 0, range: 0, radius: 0, shield: 45, shieldTime: 4, desc: 'Escudo temporal que absorbe daño.', up: [{ shieldTime: 5 }, { shield: 58 }, { shieldTime: 7 }, { thorns: .3 }] },
        earthquake: { n: 'Terremoto', element: 'tierra', weapons: heavy, kind: 'circle', mana: 30, cd: 8, damage: 32, range: 115, radius: 115, stun: .8, desc: 'Onda circular que aturde.', up: [{ radius: 140, range: 140 }, { stun: 1.2 }, { weaken: 4, weakenFactor: .2 }, { stun: 1.8, push: 50 }] },
        obsidian_arrow: { n: 'Flecha de obsidiana', element: 'tierra', weapons: bows, kind: 'pierce', mana: 20, cd: 6, damage: 27, range: 460, speed: 570, radius: 0, pierce: 3, weaken: 3, weakenFactor: .15, desc: 'Flecha perforante que debilita las defensas.', up: [{ pierce: 4 }, { weaken: 5 }, { weakenFactor: .25 }, { pierce: 8, range: 560 }] },
        wind_step: { n: 'Paso del viento', element: 'aire', weapons: swords, kind: 'dash', mana: 15, cd: 5, damage: 24, range: 145, radius: 28, moveBoost: .30, moveTime: 1.5, desc: 'Avance con daño y aumento de velocidad durante 1,5 s. No otorga invulnerabilidad.', up: [{ range: 185 }, { radius: 38 }, { moveBoost: .40 }, { cd: 4, range: 230, moveBoost: .50 }] },
        cyclone: { n: 'Barrido ciclónico', element: 'aire', weapons: heavy, kind: 'cone', mana: 20, cd: 6, damage: 26, range: 120, radius: 0, arc: 2.5, push: 70, desc: 'Barrido amplio que empuja a los enemigos.', up: [{ push: 100 }, { range: 150, arc: 3.2 }, { slow: 2, slowFactor: .45 }, { push: 145, stun: .6 }] },
        arrow_fan: { n: 'Abanico de flechas', element: 'aire', weapons: bows, kind: 'fan', mana: 20, cd: 5, damage: 26, range: 410, speed: 620, radius: 0, count: 5, arc: 1.0, pierce: 1, desc: 'Cada flecha inflige el daño completo a un solo objetivo.', up: [{ count: 7 }, { range: 480 }, { speed: 760, arc: 1.25 }, { count: 9 }] },
    };
    const SPELL_IDS = Object.keys(SPELLS), spellKeys = () => SPELL_IDS;
    const SPELL_DEFAULTS = { damage: 0, range: 0, radius: 0, speed: 0, mana: 0, cd: 0, duration: 0, tick: 1, burn: 0, burnDps: 0, slow: 0, slowFactor: 0, stun: 0, push: 0, pull: 0, shield: 0, shieldTime: 0, heal: 0, weaken: 0, weakenFactor: 0, field: 0, fieldDamage: 0, chain: 0, arc: 0, count: 1, pierce: 1, frozenBonus: 0, invuln: 0, thorns: 0, moveBoost: 0, moveTime: 0 };
    let labMode = false, labOverrides = {}, labSpell = 'fireball', labRank = 1, labFree = true, labGuide = true, labLog = [], labTotal = 0, labLast = 0, labLastAt = 0, labReposition = false, labHitCount = 0, spellAim = null, spellZones = [], spellWalls = [], spellTexts = [], spellMotion = null, spellTrails = [], fallingFx = [];
    function spellSpec(id, rank = 1) { const base = SPELLS[id]; if (!base)
        return null; rank = 1; const a = { ...SPELL_DEFAULTS, ...base }; for (let j = 0; j < rank - 1; j++)
        Object.assign(a, base.up[j]); const mult = 1 + .25 * (rank - 1); for (const k of ['damage', 'heal', 'shield', 'burnDps', 'fieldDamage'])
        a[k] = Math.round(a[k] * mult * 10) / 10; a.rank = rank; a.id = id; if (id === 'arrow_fan') {
        a.damage = spellSpec('fire_arrow', rank).damage;
        a.pierce = 1;
    } if (labMode)
        Object.assign(a, labOverrides[id + ':' + rank] || {}); return a; }
    const spellWeapons = a => a.weapons.map(w => WEAPONS[w].n).join(' / ');
    const spellRankText = (id, rank) => { const a = spellSpec(id, rank); return a.desc + ' · ' + spellWeapons(a); };
    const RANKS = TIERS;
    let learned = {}, spellSlots = Array(5).fill(null), spellCd = {}, elementStock = null, selectedScroll = null, fusionIds = [], bookSlot = 0;
    const rankPower = r => 1 + .25 * (r - 1);
    const primary = () => elems[0];
    const attackElement = () => equip.arma.element ?? primary();
    const weaponBaseDamage = (type, tier) => WEAPONS[type].dmg * (1 + .20 * (tier - 1));
    function basicDamage() {
        const base = stats().dmg, elements = Object.keys(equip.arma.st.edmg ?? {});
        if (!elements.length)
            return base * (primary() ? 1.10 * ed(primary()) : 1);
        return elements.reduce((damage, element, index) => damage + base * (elements.length === 1 ? 1 : index === 0 ? .75 : .25) * ed(element), 0);
    }
    let running = false, last = 0, elapsed = 0, attackTimer = 0, attackCooldown = 0, shake = 0, attackAnim = null, bowHold = 0, zoom = 1;
    let GT, el = {}, runXp = 0, toast = null, chest = [], loot = [], bag = [], zone = 'aldea', WW = W, WH = H, cam = { x: 0, y: 0 }, fade = { a: 0, dir: 0, cb: null }, holdAtk = false, rollCd = 0, near = null, potions = 0, stash = 0, mouse = { x: 0, y: 0, on: false }, map, cx = 0, cy = 0, equip, menu = null, player, enemies, particles, projectiles, fx, xp, level, room, gold, wpn = 'espada', wLv, elems, cd, atkFx = null;
    const $ = id => document.getElementById(id);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const heal = n => { player.hp = clamp(player.hp + n, 0, player.maxHp); }; // nunca supera maxHp
    function reset(w) {
        characterName = 'Aventurero';
        marketIds = [];
        marketBought = [];
        selectedEquipSlot = null;
        spellAim = null;
        spellZones = [];
        spellWalls = [];
        spellTexts = [];
        spellMotion = null;
        spellTrails = [];
        fallingFx = [];
        zoom = 1;
        wpn = 'espada_corta'; // siempre se empieza con espada corta
        player = { x: W / 2, y: H / 2 + 80, r: 13, hp: 100, maxHp: 100, speed: 210, mana: 100, maxMana: 100, faceX: 0, faceY: -1, invuln: 0, shield: 0 };
        equip = { arma: startWeapon(), torso: null, pantalones: null, botas: null };
        bag = [];
        loot = [];
        el = { fuego: 0, agua: 0, tierra: 0, aire: 0 };
        runXp = 0;
        toast = null;
        chest = [];
        particles = [];
        projectiles = [];
        fx = [];
        xp = 0;
        level = 1;
        room = 1;
        gold = 0;
        potions = 0;
        stash = 0;
        wLv = 0;
        elems = [null, null];
        cd = [0, 0];
        learned = {};
        spellSlots = Array(5).fill(null);
        spellCd = {};
        elementStock = null;
        selectedScroll = null;
        fusionIds = [];
        bookSlot = 0;
        attackTimer = 0;
        attackCooldown = 0;
        shake = 0;
        atkFx = null;
        attackAnim = null;
        bowHold = 0;
        fade.a = 0;
        fade.dir = 0;
        if (TESTER) {
            level = 5;
            player.speed = 230;
            for (const t of Object.keys(WEAPONS))
                bag.push(genItem('arma', 1, 'comun', t));
            for (const slot of Object.keys(GEAR))
                bag.push(genItem(slot));
            for (let i = 0; i < 3; i++)
                bag.push(scrollItem('fireball', 1));
            gold = 250;
        } // modo tester
        rollCd = 0;
        recalc();
        player.hp = player.maxHp;
        goZone('aldea');
        updateHud();
    }
    function spawnRoom(n, elite = false) {
        enemies = [];
        for (let i = 0; i < n; i++) {
            let x, y;
            const cells = terrain()?.spawnCells;
            if (cells) {
                const points = cells.map(id => ({ x: 72 + (id % 17 + .5) * 48, y: 84 + (Math.floor(id / 17) + .5) * 48 }));
                const distant = points.filter(p => Math.hypot(p.x - player.x, p.y - player.y) > 150);
                const pool = distant.length ? distant : points;
                ({ x, y } = pool[Math.floor(Math.random() * pool.length)]);
            }
            else
                do {
                    x = 80 + Math.random() * (W - 160);
                    y = 100 + Math.random() * (H - 200);
                } while (Math.hypot(x - player.x, y - player.y) < 200 || !floorClear(x, y, 24));
            const boss = elite && room === MAXFLOORS && curRoom().wave === curRoom().waves && i === n - 1;
            const hp = Math.round((30 + room * 6) * (boss ? 4 : elite ? 1.8 : 1));
            enemies.push({ netId: coopMode ? coopSession + ':' + coopRoomSerial + ':' + (++coopEnemySerial) : null, x, y, r: (boss ? 30 : elite ? 22 : 16) + Math.random() * 3, hp, maxHp: hp, speed: 55 + Math.random() * 20 + room * 2 + (elite ? 12 : 0), phase: Math.random() * 6, burn: 0, slow: 0, elite, boss });
        }
        updateHud();
    }
    function updateHud() { } // el HUD se dibuja cada frame en drawHud()
    function spawnBurst(x, y, color, n = 8) {
        for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2, s = 35 + Math.random() * 110;
            particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: .35 + Math.random() * .35, max: .7, color, size: 3 + Math.random() * 3 });
        }
    }
    function impactVisual(e, element, critical = false, angle = null, weapon = wpn, rank = 1) { const a = Number.isFinite(angle) ? angle : Math.atan2(e.y - player.y, e.x - player.x); ctx.impacts.emit(e.x, e.y - 5, a, { element, critical, weapon, rank }); ctx.impacts.mark(e.netId || e); }
    function hit(e, d, c, element, angle = null, weapon = wpn, rank = 1) { if (!Number.isFinite(d) || d <= 0)
        return; impactVisual(e, element, c, angle, weapon, rank); if (labMode && e.dummy) {
        d *= 1 + (e.weaken > 0 ? e.weakenFactor || 0 : 0);
        labRecord(d, element, false, e);
        e.lastHit = elapsed;
        e.hp = Math.max(1, e.hp - d);
        return;
    } if (coopMode && !coopHost) {
        if (e.netId && coopEvents.length < 24)
            coopEvents.push({ seq: ++coopSeq, key: coopWorldKey, enemy: e.netId, damage: d });
        return;
    } sfx(c ? 'crit' : 'hit'); e.hp -= d * (1 + (e.weaken > 0 ? e.weakenFactor || 0 : 0)); }
    function killCheck() {
        if (labMode || coopMode && !coopHost)
            return;
        const dead = enemies.filter(e => e.hp <= 0);
        if (!dead.length)
            return;
        enemies = enemies.filter(e => e.hp > 0);
        for (const e of dead) {
            spawnBurst(e.x, e.y, '#80c58c', 14);
            runXp += e.elite ? 14 : 8;
            dropLoot(e);
            gold += 3 + (Math.random() * 4 | 0) + room;
        }
        if (!enemies.length && zone === 'dungeon') {
            const rr = curRoom();
            if (rr.wave < rr.waves) {
                rr.wave++;
                spawnRoom(rr.n + rr.wave - 1, rr.type === 'final');
                note('Oleada ' + rr.wave + '/' + rr.waves);
            }
            else {
                rr.state = 'completada';
                rr.cleared = true;
                rr.rewarded = true;
                gold += 5 + room;
            }
        }
        updateHud();
        checkFlow();
    }
    // Animación de ataque separada de su resolución: un impacto por ciclo.
    const ATTACK_STYLE = {
        espada_corta: { duration: .24, hit: .37, swing: 1.55 }, espada: { duration: .35, hit: .44, swing: 2.05 },
        lanza: { duration: .34, hit: .48, swing: 0 }, martillo: { duration: .64, hit: .56, swing: 2.6 },
        arco: { duration: .42, hit: .56, swing: 0 }, varita: { duration: .25, hit: .44, swing: 0 }, baston: { duration: .40, hit: .55, swing: 0 }
    };
    function cancelAttack() { spellMotion = null; attackAnim = null; attackTimer = 0; atkFx = null; bowHold = 0; holdAtk = false; }
    const bowChargeTime = () => 1 / Math.max(.1, stats().as);
    const bowFactors = q => { q = clamp(q, 0, 1); const perfect = q >= 1 - 1e-8; return { damage: (.20 + .80 * q) * (perfect ? 1.25 : 1), speed: .45 + .55 * q, range: .35 + .65 * q, perfect }; };
    // El rearme es más largo con carga baja. La recuperación mínima limita clics ultrarrápidos.
    const bowRecovery = (q, as) => Math.max(.14, (.24 + .46 * (1 - q) ** 2 + .20 * Math.max(0, 1 - q / .20)) / Math.max(.1, as));
    function attack(charge = 0) {
        if (!running || fade.dir || player.roll || spellMotion || attackCooldown > 0 || attackAnim || zone !== 'dungeon')
            return false;
        const w = WEAPONS[wpn], S = stats(), ang = Math.atan2(player.faceY, player.faceX), style = ATTACK_STYLE[wpn];
        const duration = Math.min(style.duration, .94 / S.as), strike = duration * style.hit;
        if (wpn === 'arco') {
            const q = clamp(charge / bowChargeTime(), 0, 1), b = bowFactors(q), recovery = bowRecovery(q, S.as);
            attackCooldown = recovery;
            attackAnim = { weapon: wpn, ang, t: 0, duration: recovery, strike: 0, hit: false, reach: S.reach * b.range, arc: w.arc, dmg: basicDamage() * b.damage, crit: S.crit, pspd: S.pspd * b.speed, element: attackElement(), critPower: S.critPower, swing: 0, charge: q, perfect: b.perfect };
            resolveAttack(attackAnim);
            return true;
        }
        attackCooldown = 1 / S.as;
        attackAnim = { weapon: wpn, ang, t: 0, duration, strike, hit: false, reach: S.reach, arc: w.arc, dmg: basicDamage(), crit: S.crit, pspd: S.pspd, element: attackElement(), critPower: S.critPower, swing: style.swing };
        return true;
    }
    function resolveAttack(a) {
        if (a.hit)
            return;
        a.hit = true;
        sfx('atk');
        const w = WEAPONS[a.weapon], crit = () => Math.random() < a.crit, col = a.element ? ELEMS[a.element].c : '#e4e6ed';
        if (w.proj) {
            const c = crit(), dx = Math.cos(a.ang), dy = Math.sin(a.ang), offset = 19;
            projectiles.push({ x: player.x + dx * offset, y: player.y + dy * offset, vx: dx * a.pspd, vy: dy * a.pspd, life: Math.max(1, a.reach - offset) / a.pspd, dmg: a.dmg * (c ? a.critPower : 1), c, element: a.element, magic: a.weapon !== 'arco', arrow: a.weapon === 'arco', perfect: !!a.perfect });
            spawnBurst(player.x + dx * offset, player.y + dy * offset, col, 4);
            return;
        }
        for (const e of enemies) {
            const dx = e.x - player.x, dy = e.y - player.y, d = Math.hypot(dx, dy);
            let da = Math.abs(Math.atan2(dy, dx) - a.ang);
            if (da > Math.PI)
                da = 2 * Math.PI - da;
            if (d < a.reach + e.r && (a.arc >= 6 || da <= a.arc / 2)) {
                const c = crit();
                hit(e, a.dmg * (c ? a.critPower : 1), c, a.element, a.ang, a.weapon);
            }
        }
        hitProps(player.x, player.y, a.ang, a.reach, a.arc);
        shake = a.weapon === 'martillo' ? 4 : 2;
        killCheck();
    }
    function tickAttack(dt) {
        if (holdAtk && wpn === 'arco' && !player.roll && attackCooldown <= 0 && !attackAnim)
            bowHold = Math.min(bowChargeTime(), bowHold + dt);
        if (!attackAnim)
            return;
        const a = attackAnim;
        if (a.weapon !== wpn || player.roll) {
            cancelAttack();
            return;
        }
        a.t += dt;
        if (!a.hit && a.t >= a.strike)
            resolveAttack(a);
        if (a.bufferedDodge && a.hit && (a.t >= a.strike + dodge.inputBufferTime / 2 || a.t >= a.duration)) {
            attackAnim = null;
            roll();
            return;
        }
        if (a.t >= a.duration)
            attackAnim = null;
    }
    function spellReason(id) {
        const a = SPELLS[id];
        if (!a || !learned[id])
            return 'No aprendido';
        if (!labMode && !el[a.element])
            return 'Requiere elegir ' + ELEMS[a.element].n;
        if (!a.weapons.includes(wpn))
            return 'Requiere ' + spellWeapons(a);
        return '';
    }
    const spellDamage = a => a.damage * spellScale(a);
    const spellScale = a => labMode ? 1 : (a.remoteScale ?? ed(a.element));
    const targetKinds = new Set(['ground', 'heal', 'leap']);
    function spellTarget(a) { const ax = mouse.on ? mouse.x / zoom + cam.x : player.x + player.faceX * a.range, ay = mouse.on ? mouse.y / zoom + cam.y : player.y + player.faceY * a.range; const dx = ax - player.x, dy = ay - player.y, d = Math.hypot(dx, dy) || 1, m = Math.min(d, a.range); return { x: clamp(player.x + dx / d * m, 48, W - 48), y: clamp(player.y + dy / d * m, 48, H - 40) }; }
    function useSkill(i) {
        const id = spellSlots[i], a = spellSpec(id, learned[id]);
        if (!running || menu || fade.dir || player.roll || spellMotion || !a)
            return;
        const why = spellReason(id);
        if (why)
            return note(why);
        if (zone !== 'dungeon')
            return note('Solo podés lanzar hechizos en la mazmorra');
        if (!(labMode && labFree) && (spellCd[id] || 0) > 0)
            return note('Hechizo en enfriamiento');
        if (!(labMode && labFree) && player.mana < a.mana)
            return note('Maná insuficiente');
        if (targetKinds.has(a.kind)) {
            spellAim = { id };
            holdAtk = false;
            bowHold = 0;
            note('Clic para lanzar · clic derecho / Esc para cancelar');
            return;
        }
        castSpell(id);
    }
    function spellPulse(x, y, r, color, kind = 'ring', rank = 1) { fx.push({ x, y, rmax: Math.max(1, r), life: .42, max: .42, color, kind, rank, seed: Math.random() * 1000 }); if (SPELLS[kind]?.element === 'fuego' && fx.length < 96)
        fx.push({ kind: 'element_smoke', element: 'fuego', x, y, rmax: Math.max(12, r), life: .85, max: .85, color: '#75616f', rank }); spawnBurst(x, y, color, 10); }
    function spellEffect(e, a, x, y, dmg, impactAngle = null) {
        if (e.hp <= 0)
            return;
        if (dmg > 0 && fx.length < 96)
            fx.push({ kind: 'element_impact', element: a.element, spell: a.id, x: e.x, y: e.y - 4, rmax: 14 + a.rank * 2, rank: a.rank, life: .23, max: .23, color: ELEMS[a.element].c });
        if (coopMode && !coopHost) {
            if (e.netId && coopEvents.length < 24)
                coopEvents.push({ seq: ++coopSeq, key: coopWorldKey, enemy: e.netId, damage: dmg, spell: a.id, rank: a.rank, x, y, scale: spellScale(a), noBurn: a.burn === 0 });
            if (dmg > 0)
                impactVisual(e, a.element, false, impactAngle ?? Math.atan2(e.y - y, e.x - x), wpn, a.rank);
            return;
        }
        const bonus = e.slow > 0 ? a.frozenBonus : 0;
        if (dmg > 0)
            hit(e, dmg * (1 + bonus), false, a.element, impactAngle ?? Math.atan2(e.y - y, e.x - x), wpn, a.rank);
        if (a.burn > 0) {
            e.burn = Math.max(e.burn || 0, a.burn);
            e.burnDps = Math.max(e.burnDps || 0, a.burnDps * spellScale(a));
        }
        if (a.slow > 0) {
            e.slow = Math.max(e.slow || 0, a.slow);
            e.slowFactor = Math.max(e.slowFactor || 0, a.slowFactor);
        }
        if (a.stun > 0)
            e.stun = Math.max(e.stun || 0, a.stun);
        if (a.weaken > 0) {
            e.weaken = Math.max(e.weaken || 0, a.weaken);
            e.weakenFactor = Math.max(e.weakenFactor || 0, a.weakenFactor);
        }
        if (a.push > 0)
            displaceEnemy(e, x, y, a.push);
        if (a.chain && (e.hp <= 0 || labMode && e.dummy && e.hp <= 1) && !e.chained) {
            e.chained = true;
            spellPulse(e.x, e.y, a.radius * .8, ELEMS[a.element].c);
            for (const other of enemies)
                if (other !== e && other.hp > 0 && Math.hypot(other.x - e.x, other.y - e.y) < a.radius * .8 + other.r)
                    hit(other, dmg * .4, false, a.element);
        }
    }
    function displaceEnemy(e, x, y, amount) { const dx = e.x - x, dy = e.y - y, d = Math.hypot(dx, dy); if (d < .01)
        return; const m = amount < 0 ? Math.max(amount, -d) : amount; e.x = clamp(e.x + dx / d * m, 70, W - 70); e.y = clamp(e.y + dy / d * m, 85, H - 65); if (e.dummy)
        e.returnAt = elapsed + 1.1; }
    function areaSpell(a, x, y, damage = spellDamage(a)) { hitProps(x, y, 0, a.radius, Math.PI * 2); ctx.impacts.emit(x, y, Math.atan2(y - player.y, x - player.x), { element: a.element }); spellPulse(x, y, a.radius, ELEMS[a.element].c, a.id || a.kind, a.rank); for (const e of enemies)
        if (Math.hypot(e.x - x, e.y - y) <= a.radius + e.r)
            spellEffect(e, a, x, y, damage); }
    function addSpellZone(a, x, y, kind = a.kind, duration = a.duration, damage = spellDamage(a)) { const ticks = Math.max(1, Math.ceil(duration / Math.max(.05, a.tick))); spellZones.push({ a: { ...a }, x, y, kind, life: duration, max: duration, interval: duration / ticks, next: 0, ticks, damage: damage / ticks, heal: a.heal * spellScale(a) / ticks, dirX: player.faceX, dirY: player.faceY }); }
    function lineHit(e, x, y, dx, dy, len, width) { const px = e.x - x, py = e.y - y, t = clamp(px * dx + py * dy, 0, len); return Math.hypot(px - dx * t, py - dy * t) <= width + e.r; }
    function castSpell(id, target = null) {
        const a = spellSpec(id, learned[id]);
        if (!a || !running || menu || fade.dir || player.roll || spellMotion || zone !== 'dungeon' || spellReason(id))
            return false;
        if (!(labMode && labFree) && ((spellCd[id] || 0) > 0 || player.mana < a.mana))
            return false;
        spellAim = null;
        cancelAttack();
        if (!(labMode && labFree)) {
            player.mana -= a.mana;
            spellCd[id] = a.cd;
        }
        else
            spellCd[id] = 0;
        sfx('skill');
        const x = player.x, y = player.y, ang = Math.atan2(player.faceY, player.faceX), dx = Math.cos(ang), dy = Math.sin(ang), damage = spellDamage(a), col = ELEMS[a.element].c;
        ctx.impacts.emit(x, y, ang, { element: a.element, weapon: wpn });
        fx.push({ kind: 'cast_gesture', spell: id, weapon: wpn, element: a.element, angle: ang, x, y, rmax: 24, life: .28, max: .28, color: col, rank: a.rank });
        if (labMode) {
            labLast = 0;
            labHitCount = 0;
            labLastAt = elapsed;
            labLog.unshift(a.n + ' · ' + RARITY[RANKS[a.rank - 1]].n);
            labLog = labLog.slice(0, 8);
        }
        if (['projectile', 'pierce', 'fan'].includes(a.kind)) {
            const n = a.kind === 'fan' ? Math.max(1, Math.round(a.count)) : 1;
            for (let j = 0; j < n; j++) {
                const v = ang + (n > 1 ? a.arc * (j / (n - 1) - .5) : 0), speed = Math.max(1, a.speed);
                projectiles.push({ x, y, vx: Math.cos(v) * speed, vy: Math.sin(v) * speed, life: a.range / speed, dmg: damage, element: a.element, spell: id, spec: a, arrow: a.weapons.includes('arco'), pierce: a.kind === 'projectile' ? 0 : a.kind === 'fan' ? 1 : Math.max(1, Math.round(a.pierce)), seen: [] });
            }
        }
        else if (a.id === 'fire_spin' || a.id === 'frost_cut' || a.id === 'polar_thrust' || a.id === 'earthquake' || a.id === 'cyclone' || a.kind === 'leap') {
            const t = a.kind === 'leap' ? (target || spellTarget(a)) : { x, y };
            const dd = Math.hypot(t.x - x, t.y - y) || 1, m = Math.min(1, a.range / dd);
            spellMotion = { a, x, y, tx: clamp(x + (t.x - x) * m, 70, W - 70), ty: clamp(y + (t.y - y) * m, 85, H - 65), ang, t: 0, duration: a.kind === 'leap' ? .54 : a.id === 'fire_spin' ? .5 : .34, hit: new Set(), resolved: false, weapon: wpn };
        }
        else if (a.kind === 'circle') {
            areaSpell(a, x, y);
            if (a.field > 0)
                addSpellZone({ ...a, burn: 0, heal: 0 }, x, y, 'ground', a.field, a.fieldDamage * spellScale(a));
        }
        else if (a.kind === 'cone' || a.kind === 'line' || a.kind === 'dash') {
            hitProps(x, y, ang, a.range, a.arc, a.kind === 'cone' ? 0 : a.radius);
            for (const e of enemies) {
                const vx = e.x - x, vy = e.y - y, d = Math.hypot(vx, vy), diff = Math.abs(Math.atan2(Math.sin(Math.atan2(vy, vx) - ang), Math.cos(Math.atan2(vy, vx) - ang)));
                if (a.kind === 'cone' ? d <= a.range + e.r && diff <= a.arc / 2 : lineHit(e, x, y, dx, dy, a.range, a.radius))
                    spellEffect(e, a, x, y, damage);
            }
            fx.push({ x, y, rmax: a.range, life: .36, max: .36, color: col, kind: a.id, element: a.element, angle: ang, arc: a.arc, width: a.radius, rank: a.rank });
            if (a.kind === 'dash') {
                moveP(dx * a.range, dy * a.range);
                player.windBoost = a.moveBoost;
                player.windUntil = elapsed + a.moveTime;
            }
        }
        else if (a.kind === 'shield') {
            player.shield = Math.max(player.shield, a.shield * spellScale(a));
            player.shieldT = Math.max(player.shieldT || 0, a.shieldTime);
            player.thorns = a.thorns;
            spellPulse(x, y, 45, col, 'stone_armor', a.rank);
            if (labMode)
                labLog.unshift('Escudo: ' + Math.round(player.shield) + ' PV');
        }
        else if (a.kind === 'wall') {
            const t = target || spellTarget(a);
            spellWalls.push({ a, x: t.x, y: t.y, ang: Math.atan2(t.y - y, t.x - x) + Math.PI / 2, life: a.duration, hit: new Set() });
            spellPulse(t.x, t.y, a.radius, col, 'wall');
            if (coopMode && !coopHost && coopEvents.length < 24)
                coopEvents.push({ seq: ++coopSeq, key: coopWorldKey, kind: 'wall', spell: id, rank: a.rank, x: t.x, y: t.y, scale: spellScale(a) });
        }
        else if (targetKinds.has(a.kind)) {
            const t = target || spellTarget(a);
            addSpellZone(a, t.x, t.y, a.kind, a.duration, damage + a.fieldDamage * spellScale(a));
            spellPulse(t.x, t.y, a.radius, col, a.id, a.rank);
        }
        killCheck();
        return true;
    }
    function explode(p) { const a = p.spec || spellSpec(p.spell, learned[p.spell] || 1); areaSpell(a, p.x, p.y, p.dmg); if (a.field > 0)
        addSpellZone({ ...a, burn: 0 }, p.x, p.y, 'ground', a.field, a.fieldDamage * spellScale(a)); }
    function applySpellHeal(amount, shield = 0, time = 0) { const old = player.hp; heal(amount); if (shield > 0) {
        player.shield = Math.max(player.shield, shield);
        player.shieldT = Math.max(player.shieldT || 0, time);
    } if (labMode && player.hp > old) {
        labLog.unshift('Curación: +' + (player.hp - old).toFixed(1));
        labLog = labLog.slice(0, 8);
    } }
    function shareSpellHeal(x, y, r, amount, shield, time, except) { for (const peer of coopPeers) {
        const p = peer.pose;
        if (peer.id === except || p.zone !== 'dungeon' || p.key !== coopKey() || Math.hypot(p.x - x, p.y - y) > r || coopAwards.length >= 160)
            continue;
        coopAwards.push({ id: crypto.randomUUID(), user: peer.id, session: p.session, kind: 'heal', amount, shield, time });
    } }
    function tickSpellMotion(dt) {
        const m = spellMotion;
        if (!m)
            return;
        if (m.weapon !== wpn || zone !== 'dungeon') {
            spellMotion = null;
            return;
        }
        const a = m.a, old = m.t / m.duration;
        m.t = Math.min(m.duration, m.t + dt);
        const q = m.t / m.duration, col = ELEMS[a.element].c;
        if (a.kind === 'leap') {
            moveP(m.x + (m.tx - m.x) * q - player.x, m.y + (m.ty - m.y) * q - player.y);
            if (q >= 1 && !m.resolved) {
                m.resolved = true;
                areaSpell({ ...a, burn: 0 }, player.x, player.y);
                shake = 5;
                if (a.duration > 0)
                    addSpellZone({ ...a, damage: 0 }, player.x, player.y, 'ground', a.duration, 0);
            }
        }
        else if (a.id === 'fire_spin') {
            hitProps(m.x, m.y, m.ang - Math.PI + q * Math.PI * 2, a.radius, .5);
            const from = m.ang - Math.PI + old * Math.PI * 2, to = m.ang - Math.PI + q * Math.PI * 2;
            for (const e of enemies) {
                if (m.hit.has(e.netId || e) || e.hp <= 0 || Math.hypot(e.x - m.x, e.y - m.y) > a.radius + e.r)
                    continue;
                const ang = Math.atan2(e.y - m.y, e.x - m.x);
                let d = ang - from;
                while (d < 0)
                    d += Math.PI * 2;
                while (d >= Math.PI * 2)
                    d -= Math.PI * 2;
                if (d <= to - from + .32 || d >= Math.PI * 2 - .32 || q >= 1) {
                    m.hit.add(e.netId || e);
                    spellEffect(e, a, m.x, m.y, spellDamage(a));
                }
            }
            if (q >= 1 && a.field > 0)
                addSpellZone({ ...a, burn: 0 }, m.x, m.y, 'ground', a.field, a.fieldDamage * spellScale(a));
        }
        else if (q >= .45 && !m.resolved) {
            m.resolved = true;
            if (a.kind === 'circle') {
                areaSpell(a, m.x, m.y);
                shake = 4;
            }
            else {
                hitProps(m.x, m.y, m.ang, a.range, a.arc, a.kind === 'cone' ? 0 : a.radius);
                const dx = Math.cos(m.ang), dy = Math.sin(m.ang);
                for (const e of enemies) {
                    const vx = e.x - m.x, vy = e.y - m.y, d = Math.hypot(vx, vy), diff = Math.abs(Math.atan2(Math.sin(Math.atan2(vy, vx) - m.ang), Math.cos(Math.atan2(vy, vx) - m.ang)));
                    if (a.kind === 'cone' ? d <= a.range + e.r && diff <= a.arc / 2 : lineHit(e, m.x, m.y, dx, dy, a.range, a.radius))
                        spellEffect(e, a, m.x, m.y, spellDamage(a));
                }
                fx.push({ x: m.x, y: m.y, rmax: a.range, life: .36, max: .36, color: col, kind: a.id, angle: m.ang, arc: a.arc, width: a.radius, rank: a.rank, seed: Math.random() * 1000 });
            }
        }
        if (q >= 1)
            spellMotion = null;
    }
    function tickSpellZones(dt) {
        for (const z of spellZones) {
            const a = z.a;
            if (z.kind === 'vortex') {
                z.x = clamp(z.x + z.dirX * a.speed * dt, 70, W - 70);
                z.y = clamp(z.y + z.dirY * a.speed * dt, 85, H - 65);
                if (!coopMode || coopHost)
                    for (const e of enemies)
                        if (Math.hypot(e.x - z.x, e.y - z.y) <= a.radius + e.r)
                            displaceEnemy(e, z.x, z.y, -a.pull * dt);
            }
            z.life -= dt;
            z.next -= dt;
            if (z.a.id === 'ice_rain' || z.kind === 'heal') {
                z.fxTimer = (z.fxTimer || 0) - dt;
                while (z.fxTimer <= 0) {
                    z.fxTimer += z.a.id === 'ice_rain' ? .065 : .105;
                    const theta = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * z.a.radius * .92;
                    fallingFx.push({ x: z.x + Math.cos(theta) * rr, y: z.y + Math.sin(theta) * rr, t: 0, duration: .22 + Math.random() * .12, kind: z.kind === 'heal' ? 'water' : 'ice', rank: z.a.rank });
                }
            }
            while (z.next <= 0 && z.ticks > 0) {
                z.next += z.interval;
                z.ticks--;
                if (z.kind === 'heal') {
                    const shield = a.shield * spellScale(a);
                    if (Math.hypot(player.x - z.x, player.y - z.y) <= a.radius)
                        applySpellHeal(z.heal, shield, a.shieldTime);
                    if (coopMode) {
                        if (coopHost)
                            shareSpellHeal(z.x, z.y, a.radius, z.heal, shield, a.shieldTime, null);
                        else if (coopEvents.length < 24)
                            coopEvents.push({ seq: ++coopSeq, key: coopWorldKey, kind: 'heal', spell: a.id, rank: a.rank, x: z.x, y: z.y, amount: z.heal, scale: spellScale(a) });
                    }
                }
                else {
                    hitProps(z.x, z.y, 0, a.radius, Math.PI * 2);
                    for (const e of enemies)
                        if (Math.hypot(e.x - z.x, e.y - z.y) <= a.radius + e.r)
                            spellEffect(e, a, z.x, z.y, z.damage);
                }
                spawnBurst(z.x, z.y, ELEMS[a.element].c, 4);
            }
        }
        spellZones = spellZones.filter(z => z.life > 0 || z.ticks > 0);
        for (const w of spellWalls) {
            w.life -= dt;
            if (coopMode && !coopHost)
                continue;
            for (const e of enemies) {
                const dx = Math.cos(w.ang), dy = Math.sin(w.ang), p = (e.x - w.x) * dx + (e.y - w.y) * dy, q = (e.x - w.x) * (-dy) + (e.y - w.y) * dx;
                if (Math.abs(p) > w.a.radius + e.r || Math.abs(q) > e.r + 12)
                    continue;
                const side = q >= 0 ? 1 : -1;
                const shift = (e.r + 13 - Math.abs(q)) * side;
                e.x = clamp(e.x - dy * shift, 70, W - 70);
                e.y = clamp(e.y + dx * shift, 85, H - 65);
                if (e.dummy)
                    e.returnAt = elapsed + 1.1;
                if (!w.hit.has(e)) {
                    w.hit.add(e);
                    spellEffect(e, w.a, w.x, w.y, spellDamage(w.a));
                }
            }
        }
        spellWalls = spellWalls.filter(w => w.life > 0);
        spellTexts = spellTexts.filter(t => (t.life -= dt) > 0);
        spellTrails = spellTrails.filter(t => (t.life -= dt) > 0);
        for (const f of fallingFx) {
            f.t += dt;
            if (f.t >= f.duration && !f.hit) {
                f.hit = true;
                fx.push({ x: f.x, y: f.y, rmax: 9 + f.rank, life: .19, max: .19, color: f.kind === 'water' ? '#65d9ed' : '#addef8', kind: 'splash', rank: f.rank });
            }
        }
        fallingFx = fallingFx.filter(f => f.t < f.duration);
    }
    function modal(t, txt, opts, html) {
        spellAim = null;
        hideDropMenu();
        dragItem = null;
        holdAtk = false;
        bowHold = 0;
        if (menu === 'inv')
            cancelAttack();
        Object.keys(keys).forEach(k => keys[k] = false);
        hideTip();
        $('modal-controls').hidden = !!menu || t !== 'Elementum';
        $('bottom').hidden = true;
        $('mdl').classList.toggle('wide', menu === 'inv' || menu === 'shop' || menu === 'book' || menu === 'pas' || menu === 'lab' || menu === 'settings');
        $('mdl').classList.toggle('inventory-panel', menu === 'inv');
        $('mdl').classList.toggle('trade-panel', menu === 'shop');
        $('mdl').classList.toggle('settings-panel', menu === 'settings');
        const info = $('info');
        info.onclick = null;
        info.onkeydown = null;
        info.ondragstart = null;
        info.ondragend = null;
        info.onpointerover = null;
        info.oncontextmenu = null;
        $('overlay').ondragover = null;
        $('overlay').ondrop = null;
        $('modal-title').textContent = t;
        $('modal-text').textContent = txt;
        $('info').innerHTML = html || '';
        const c = $('choices');
        c.innerHTML = '';
        for (const o of opts) {
            const b = document.createElement('button');
            b.textContent = o.l;
            b.disabled = !!o.off;
            b.onclick = o.f;
            c.appendChild(b);
        }
        $('overlay').classList.remove('hidden');
        running = menu === 'inv';
        bindTips();
    }
    function close() { hideDropMenu(); hideTip(); $('overlay').classList.add('hidden'); $('bottom').hidden = false; running = true; updateHud(); }
    function showStart() { showAccount('Iniciá sesión, creá una cuenta o jugá sin cuenta.'); }
    function checkFlow() { if (zone === 'dungeon' && !enemies.length && floorDone())
        note('Salida abierta · F junto a la escalera'); } // la tienda aparece solo al despejar el piso
    const note = t => { toast = { txt: t, until: performance.now() + 3500 }; };
    const pts = () => level - 1 - Object.values(el).reduce((a, b) => a + b, 0); // puntos de elemento sin gastar
    const startWeapon = () => ({ slot: 'arma', type: 'espada_corta', name: 'Espada corta', rarity: 'comun', tier: 1, st: {} });
    // La XP de la run se cobra al terminarla. Al morir: 50% de la XP de la run y se pierden los objetos obtenidos en ella.
    function applyXp(n) {
        xp += n;
        let up = 0;
        while (level < MAXLVL && xp >= xpNeed(level)) {
            xp -= xpNeed(level);
            level++;
            up++;
            player.speed += 5;
        }
        if (level >= MAXLVL)
            xp = 0; // nivel máximo: las stats ya no suben
        if (up) {
            recalc();
            heal(25);
            sfx('lvl');
            note(`¡Nivel ${level}! Tenés ${pts()} punto(s) de elemento disponible(s) · Pasivas (U)`);
        }
    }
    function endRun(dead) {
        const g = dead ? Math.floor(runXp / 2) : runXp;
        runXp = 0;
        if (coopMode && coopHost)
            coopXpTotal += g;
        if (dead) {
            bag = bag.filter(i => !i.run);
            for (const k in equip)
                if (equip[k] && equip[k].run)
                    equip[k] = k === 'arma' ? startWeapon() : null;
            wpn = equip.arma.type;
        }
        else {
            bag.forEach(i => delete i.run);
            for (const k in equip)
                if (equip[k])
                    delete equip[k].run;
        }
        recalc();
        applyXp(g);
    }
    // Fin de piso: reasignar elementos, descender (máx. 5 pisos por zona) o volver cobrando la XP.
    function shop() {
        if (coopMode && !coopHost) {
            note('El anfitrión decide cuándo avanzar.');
            return;
        }
        if (zone !== 'dungeon' || curRoom().type !== 'final' || !floorDone() || exitDistance() >= 65)
            return;
        menu = 'exit';
        const last = room >= MAXFLOORS;
        modal(last ? 'Zona 1 completada' : `Piso ${room} completado`, `Oro: ${gold} · XP de la run: ${runXp} (se cobra al volver)`, [
            ...(last ? [] : [{ l: 'Descender al piso ' + (room + 1), f: () => { resume(); transition(() => { room++; heal(20); newFloor(); }); } }]),
            { l: 'Volver a la Pre-dungeon (cobrar XP)', f: () => { resume(); transition(() => { endRun(false); room = 1; goZone('pre', 'dungeon'); }); } }
        ]);
    }
    const CHEST_MAX = 24, sellPrice = it => 15 * it.tier + 5; // el precio de venta depende del tier
    const grid = (arr, act, total, price) => Array.from({ length: total }, (_, i) => cellH(arr[i], act + ':' + i, '', arr[i] && price ? price(arr[i]) : null));
    const twoGrids = (lt, lc, rt, rc) => '<div class="inv npc-inv">' + [[lt, lc], [rt, rc]].map(([t, c]) => '<section class="npc-pane"><h3 class="npc-title">' + t + '</h3><div class="bag npc-grid">' + c.join('') + '</div></section>').join('') + '</div>';
    const clickA = fn => { $('info').onclick = e => { const t = e.target.closest('[data-a]'); if (t) {
        const [k, i] = t.dataset.a.split(':');
        fn(k, +i);
    } }; };
    // Three-column inventory: container, equipment, player. Selection and drag share atomic transfer rules.
    let tradeSelection = null, tradeDrag = null;
    function equipSlotFor(it, target) { return it && Object.hasOwn(equip, it.slot) && (!target || target === it.slot) ? it.slot : null; }
    function transferItem(from, index, to, target = null) {
        if (from === to || !['bag', 'chest', 'eq'].includes(from) || !['bag', 'chest', 'eq'].includes(to))
            return false;
        const source = from === 'eq' ? equip : from === 'bag' ? bag : chest, dest = to === 'eq' ? equip : to === 'bag' ? bag : chest, it = source[index];
        if (!it)
            return false;
        if (from === 'eq' && index === 'arma')
            return false; // a weapon is always required by the combat engine
        if (to === 'eq') {
            const slot = equipSlotFor(it, target);
            if (!slot || slot === 'mano2' && WEAPONS[equip.arma.type].hands === 2)
                return false;
            const old = equip[slot], shield = slot === 'arma' && WEAPONS[it.type].hands === 2 ? equip.mano2 : null;
            // Swapped equipment returns to the source; a released shield needs a real free backpack slot.
            if (shield && bag.length - (from === 'bag' && !old ? 1 : 0) >= BAG_MAX)
                return false;
            if (old)
                source[index] = old;
            else
                source.splice(index, 1);
            equip[slot] = it;
            if (shield) {
                bag.push(shield);
            }
            if (slot === 'arma') {
                cancelAttack();
                wpn = it.type;
            }
            recalc();
            return true;
        }
        const cap = to === 'bag' ? BAG_MAX : CHEST_MAX;
        if (dest.length >= cap)
            return false;
        if (from === 'eq') {
            equip[index] = null;
            recalc();
        }
        else
            source.splice(index, 1);
        dest.push(it);
        return true;
    }
    function portrait() { let pixels = ''; const art = HERO_FRONT; for (const band of characterLayout(art, 14, 23))
        for (let j = band.start; j < band.end; j++)
            for (let i = 0; i < art[j].length; i++) {
                const c = HERO_COL[art[j][i]];
                if (c)
                    pixels += '<rect x="' + (22 + (i - band.center) * band.scale).toFixed(2) + '" y="' + (j * 1.5 + 3) + '" width="' + band.scale.toFixed(2) + '" height="1.5" fill="' + c + '"/>';
            } return '<svg class="character-art" viewBox="0 0 44 53" shape-rendering="crispEdges" aria-label="Personaje">' + pixels + '</svg><div class="portrait-weapon">' + itemIcon(equip.arma) + '</div>'; }
    function gearButton(k) { const it = equip[k], blocked = k === 'mano2' && WEAPONS[equip.arma.type].hands === 2; return '<button class="gear-slot ' + (!it ? 'empty ' : '') + (blocked ? 'blocked ' : '') + '" data-a="eq:' + k + '" data-target="eq:' + k + '" ' + (it ? 'data-tip="' + tipRegister(it) + '" style="border-color:' + RARITY[it.rarity].c + '"' : '') + ' aria-label="' + escHtml(SLOT_N[k] + (it ? ' · ' + it.name : blocked ? ' · Bloqueada' : ' · Vacío')) + '">' + (it ? itemIcon(it) : slotIcon(k)) + '<span>' + SLOT_N[k] + '</span></button>'; }
    function characterPanel() { return '<section class="vault-pane character-pane"><h3>Equipamiento</h3><div class="character-grid"><div>' + ['casco', 'torso', 'guantes', 'arma', 'botas'].map(gearButton).join('') + '</div><div class="portrait">' + portrait() + '</div><div>' + ['amuleto', 'anillo1', 'anillo2', 'mano2', 'pantalones'].map(gearButton).join('') + '</div></div><div class="character-summary"><span>Nivel ' + level + '</span><span>Vida ' + player.maxHp + '</span><span>Daño ' + basicDamage().toFixed(1) + '</span></div></section>'; }
    function vaultGrid(arr, type, total, price) { return '<div class="vault-grid" data-target="' + type + '">' + Array.from({ length: total }, (_, i) => { const it = arr[i]; return it ? cellH(it, type + ':' + i, '', price ? price(it) : null).replace('class="cell', 'class="cell vault-cell') : '<div class="cell empty vault-cell" aria-label="Vacío"></div>'; }).join('') + '</div>'; }
    function tradeTabs(active) { return '<div class="rpg-tabs" role="group" aria-label="Elementalista"><button data-a="tab:teach" ' + (active === 'teach' ? 'class="active" aria-current="true"' : '') + '>Descifrar</button><button data-a="tab:trade" ' + (active === 'trade' ? 'class="active" aria-current="true"' : '') + '>Comerciar</button></div>'; }
    function tradeLayout(leftTitle, left, kind, top = '') { return top + '<div class="vault-layout"><section class="vault-pane"><h3>' + leftTitle + '</h3>' + left + '</section>' + characterPanel() + '<section class="vault-pane"><h3>Inventario</h3>' + vaultGrid(bag, 'bag', 24) + '</section></div><div class="trade-feedback" role="status" id="trade-feedback">Seleccioná un objeto para ver sus acciones.</div><div class="trade-actions" id="trade-actions"></div>'; }
    function bindTrade(kind, again, buy = null, stock = null) {
        const info = $('info'), feedback = $('trade-feedback'), actions = $('trade-actions');
        tradeSelection = null;
        tradeDrag = null;
        const parse = a => { const [k, v] = a.split(':'); return { k, i: k === 'eq' ? v : Number(v) }; };
        const get = p => p?.k === 'eq' ? equip[p.i] : p?.k === 'bag' ? bag[p.i] : p?.k === 'chest' ? chest[p.i] : p?.k === 'buy' ? stock?.[p.i] : null;
        function action(text, fn) { const b = document.createElement('button'); b.textContent = text; b.onclick = fn; actions.appendChild(b); }
        function move(p, to, target) { if (kind !== 'chest' && (p.k === 'chest' || to === 'chest'))
            return; if (transferItem(p.k, p.i, to, target))
            again();
        else
            feedback.textContent = 'No se puede mover: revisá la ranura, el arma y el espacio disponible.'; }
        function select(p, cell) {
            const it = get(p);
            if (!it) {
                if (tradeSelection && p.k === 'eq')
                    move(tradeSelection, 'eq', p.i);
                return;
            }
            tradeSelection = p;
            for (const c of info.querySelectorAll('.chosen'))
                c.classList.remove('chosen');
            cell.classList.add('chosen');
            feedback.textContent = it.name;
            actions.innerHTML = '';
            if (p.k === 'buy') {
                action('Comprar · ' + it.price + ' oro', () => { if (gold < it.price) {
                    feedback.textContent = 'Oro insuficiente.';
                    return;
                } if (!it.potion && bag.length >= BAG_MAX) {
                    feedback.textContent = 'Inventario lleno.';
                    return;
                } buy(p.i); });
                return;
            }
            if (p.k === 'bag') {
                if (equipSlotFor(it))
                    action('Equipar', () => move(p, 'eq'));
                if (kind === 'chest')
                    action('Guardar en cofre', () => move(p, 'chest'));
                else
                    action('Vender · ' + sellPrice(it) + ' oro', () => { if (bag[p.i] !== it)
                        return; gold += sellPrice(it); bag.splice(p.i, 1); again(); });
            }
            if (p.k === 'chest') {
                action('Retirar', () => move(p, 'bag'));
                if (equipSlotFor(it))
                    action('Equipar', () => move(p, 'eq'));
            }
            if (p.k === 'eq' && p.i !== 'arma') {
                action('Desequipar', () => move(p, 'bag'));
                if (kind === 'chest')
                    action('Guardar en cofre', () => move(p, 'chest'));
            }
        }
        info.onclick = e => { const c = e.target.closest('[data-a]'); if (!c)
            return; const a = c.dataset.a; if (a.startsWith('tab:')) {
            elementalista(a.split(':')[1]);
            return;
        } const p = parse(a); if (p.k === 'eq' && tradeSelection && ['bag', 'chest'].includes(tradeSelection.k)) {
            move(tradeSelection, 'eq', p.i);
            return;
        } select(p, c); };
        info.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-a]:not(button)')) {
            e.preventDefault();
            e.target.click();
        } };
        for (const c of info.querySelectorAll('[data-a^="bag:"],[data-a^="chest:"],[data-a^="eq:"]'))
            if (get(parse(c.dataset.a)))
                c.draggable = true;
        info.ondragstart = e => { const c = e.target.closest('[data-a]'); if (!c)
            return; const p = parse(c.dataset.a); if (!get(p) || p.k === 'buy')
            return; tradeDrag = p; e.dataTransfer?.setData('text/plain', 'elementum-transfer'); hideTip(); };
        info.ondragend = () => { tradeDrag = null; };
        $('overlay').ondragover = e => { const c = e.target.closest('[data-target]'); if (tradeDrag && c && (c.dataset.target !== 'chest' || kind === 'chest'))
            e.preventDefault(); };
        $('overlay').ondrop = e => { const c = e.target.closest('[data-target]'); if (!tradeDrag || !c)
            return; e.preventDefault(); const p = tradeDrag; tradeDrag = null; const [to, target] = c.dataset.target.split(':'); move(p, to, target); };
    }
    function vendor(title, stock, total, buy, again, extra = [], top = '') {
        menu = 'shop';
        tips.clear();
        modal(title, 'Oro: ' + gold, [...extra, { l: 'Cerrar', f: resume }], tradeLayout('A la venta', vaultGrid(stock, 'buy', 24, x => x.price), 'vendor', top));
        bindTrade('vendor', again, buy, stock);
    }
    function herrero() {
        const staged = { iron: 0, branches: 0, element: '', gem: false };
        let selected = '';
        const count = type => bag.filter(it => it.slot === 'material' && it.type === type).length;
        function consume(ingredients, cost) {
            if (gold < cost || Object.entries(ingredients).some(([type, amount]) => count(type) < amount))
                return false;
            const remaining = { ...ingredients };
            bag = bag.filter(it => {
                if (it.slot !== 'material' || !(remaining[it.type] > 0))
                    return true;
                remaining[it.type]--;
                return false;
            });
            gold -= cost;
            return true;
        }
        function render(tab = 'craft') {
            menu = 'shop';
            tips.clear();
            staged.iron = Math.min(staged.iron, count('ingot'));
            staged.branches = Math.min(staged.branches, count('branch'));
            if (staged.element && !count('shard_' + staged.element))
                staged.element = '';
            staged.gem = staged.gem && count('supreme') > 0;
            const buttons = [{ l: 'Fabricar', off: tab === 'craft', f: () => render('craft') }, { l: 'Mejorar', off: tab === 'upgrade', f: () => render('upgrade') }, { l: 'Cerrar', f: resume }];
            if (tab === 'upgrade') {
                const targets = [
                    ...bag.filter(it => it.slot === 'arma' || Object.hasOwn(GEAR, it.slot)).map(it => ['bag:' + it.id, it]),
                    ...Object.entries(equip).filter(([, it]) => it).map(([slot, it]) => ['equip:' + slot, it]),
                ].filter(([, it]) => it.tier < 5);
                const item = targets.find(([key]) => key === selected)?.[1];
                const cost = item ? upgradeGold[item.tier - 1] : 0;
                const html = '<div class="forge-fields"><label>Equipamiento<select id="forge-target"><option value="">Elegí una pieza</option>' + targets.map(([key, it]) => '<option value="' + key + '"' + (key === selected ? ' selected' : '') + '>' + escHtml(it.name) + ' · ' + RARITY[it.rarity].n + (key.startsWith('equip:') ? ' · Equipado' : '') + '</option>').join('') + '</select></label>' +
                    (item ? '<div>' + tipHtml(item) + '<p>' + RARITY[item.rarity].n + ' → ' + RARITY[RANKS[item.tier]].n + ' · 1 Gema Suprema · ' + cost + ' oro</p></div>' : '') + '<p>Gemas Supremas en mochila: ' + count('supreme') + '</p></div>';
                modal('Herrero · Mejora', gold + ' oro', [
                    ...buttons.slice(0, 2), { l: 'Subir un tier', off: !item || !count('supreme') || gold < cost, f: () => {
                            if (!item || !consume({ supreme: 1 }, cost))
                                return;
                            const tier = item.tier + 1;
                            const base = item.forged ? item : normalizeEquipment(item);
                            Object.assign(item, { tier, rarity: RANKS[tier - 1], forged: true, element: base.element,
                                name: base.name, st: equipmentStats(item.slot, tier, base.element, base.st) });
                            recalc();
                            sfx('pick');
                            render('upgrade');
                        } }, buttons[2]
                ], html);
                $('forge-target').onchange = e => { selected = e.target.value; render('upgrade'); };
                return;
            }
            const quantity = (id, label, total, value) => '<label>' + label + ' (' + total + ' en mochila)<select id="' + id + '">' + Array.from({ length: Math.min(2, total) + 1 }, (_, n) => '<option' + (value === n ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label>';
            const recipes = forgeRecipes(Object.keys(WEAPONS), staged.element, staged.iron, staged.branches, staged.gem);
            const html = '<div class="forge-fields">' + quantity('forge-iron', 'Hierro', count('ingot'), staged.iron) + quantity('forge-branch', 'Ramas Bastionarias', count('branch'), staged.branches) +
                '<label>Esquirla<select id="forge-element"><option value="">Vacío</option>' + Object.keys(ELEMS).filter(e => count('shard_' + e)).map(e => '<option value="' + e + '"' + (e === staged.element ? ' selected' : '') + '>' + MATERIALS['shard_' + e].name + '</option>').join('') + '</select></label>' +
                '<label><input id="forge-gem" type="checkbox" ' + (staged.gem ? 'checked ' : '') + (!count('supreme') ? 'disabled ' : '') + '> Añadir Gema Suprema (' + count('supreme') + ' en mochila)</label></div>' +
                (recipes.length ? '<div class="forge-recipes">' + recipes.map((r, i) => {
                    const w = WEAPONS[r.weapon], name = w ? w.n + ' de ' + ELEMS[r.element].n : GEAR[r.slot].n;
                    const preview = w ? weaponBaseDamage(r.weapon, r.tier).toFixed(1) + ' de ' + ELEMS[r.element].n + ' · ' + (w.as * (1 + .05 * (1 + .25 * (r.tier - 1)))).toFixed(2) + ' ataques/s · alcance ' + w.reach + (r.tier > 1 ? ' · resistencia aleatoria' : '') :
                        'Bonos aleatorios de armadura: ' + r.tier;
                    const ingredients = Object.entries(r.ingredients).map(([id, n]) => n + ' × ' + MATERIALS[id].name).join(' · ');
                    return '<section class="vault-pane"><strong>' + escHtml(name) + ' · ' + RARITY[RANKS[r.tier - 1]].n + '</strong><p>' + escHtml(preview) + '</p><p>' + escHtml(ingredients) + '</p><button data-a="craft:' + i + '"' + (gold < r.gold ? ' disabled' : '') + '>Fabricar · ' + r.gold + ' oro</button></section>';
                }).join('') + '</div>' : '<p>Colocá ingredientes para ver las recetas disponibles.</p>');
            modal('Herrero · Forja', gold + ' oro', buttons, html);
            $('forge-iron').onchange = e => { staged.iron = Number(e.target.value); render(); };
            $('forge-branch').onchange = e => { staged.branches = Number(e.target.value); render(); };
            $('forge-element').onchange = e => { staged.element = e.target.value; render(); };
            $('forge-gem').onchange = e => { staged.gem = e.target.checked; render(); };
            clickA((action, index) => {
                const recipe = recipes[index];
                if (action !== 'craft' || !recipe || !consume(recipe.ingredients, recipe.gold))
                    return;
                bag.push(genItem(recipe.slot, recipe.tier, RANKS[recipe.tier - 1], recipe.weapon, recipe.element));
                sfx('pick');
                render();
            });
        }
        render();
    }
    function tienda() {
        vendor('Mercader', [{ name: 'Poción de vida', potion: 1, price: 15, rarity: 'comun', tier: 1, st: {} }], 12, () => { if (gold >= 15) {
            gold -= 15;
            potions++;
            sfx('pick');
            tienda();
        } }, tienda);
    }
    function cofre() {
        menu = 'shop';
        tips.clear();
        modal('Cofre', 'Oro en mano: ' + gold + ' · Guardado: ' + stash, [
            { l: 'Guardar todo el oro', off: !gold, f: () => { stash += gold; gold = 0; cofre(); } },
            { l: 'Retirar todo el oro', off: !stash, f: () => { gold += stash; stash = 0; cofre(); } }, { l: 'Cerrar', f: resume }
        ], tradeLayout('Cofre', vaultGrid(chest, 'chest', CHEST_MAX), 'chest'));
        bindTrade('chest', cofre);
    }
    function scrollItem(id, rank = 1) { return { id: ++itemId, slot: 'scroll', spell: id, name: 'Pergamino: ' + SPELLS[id].n, rarity: RANKS[rank - 1], tier: rank, st: {} }; }
    const scrollInfo = (id, rank) => { const a = spellSpec(id, rank); return a.n + ' · ' + RARITY[RANKS[rank - 1]].n + ' | ' + (a.damage ? 'Daño base ' + a.damage : a.heal ? 'Curación ' + a.heal : a.shield ? 'Escudo ' + a.shield : 'Control') + ' | ' + a.mana + ' maná | ' + a.cd + ' s | ' + spellRankText(id, rank); };
    // Four common scrolls per character, once each, persisted alongside the existing checkpoint.
    let characterName = 'Aventurero', marketIds = [], marketBought = [];
    function ensureMarket() { if (marketIds.length !== 4)
        marketIds = Object.keys(ELEMS).map(el => { const ids = SPELL_IDS.filter(id => SPELLS[id].element === el && SPELLS[id].kind !== 'heal'); return ids[Math.floor(Math.random() * ids.length)]; }); }
    function elementalista(tab = 'teach') {
        menu = 'shop';
        tips.clear();
        ensureMarket();
        if (tab === 'trade') {
            const stock = marketIds.map(id => marketBought.includes(id) ? null : { slot: 'scroll', spell: id, name: 'Pergamino: ' + SPELLS[id].n, rarity: 'comun', tier: 1, st: {}, price: 30 });
            vendor('Elementalista', stock, 24, i => { const it = stock[i]; if (!it || gold < 30 || bag.length >= BAG_MAX || marketBought.includes(it.spell))
                return; gold -= 30; bag.push(scrollItem(it.spell, 1)); marketBought.push(it.spell); elementalista('trade'); }, () => elementalista('trade'), [], tradeTabs('trade'));
            return;
        }
        const valid = bag.filter(it => it.slot === 'scroll');
        selectedScroll = valid.some(it => it.id === selectedScroll) ? selectedScroll : null;
        fusionIds = fusionIds.filter(id => valid.some(it => it.id === id));
        const selected = valid.find(it => it.id === selectedScroll), chosen = fusionIds.map(id => valid.find(it => it.id === id)), fusionOK = chosen.length === 3 && chosen[0].tier < 5 && chosen.every(it => it.spell === chosen[0].spell && it.tier === chosen[0].tier), teachOK = selected && (!learned[selected.spell] || learned[selected.spell] < selected.tier);
        modal('Elementalista', 'Descifrá o fusioná pergaminos en la misma ventana.', [{ l: 'Cerrar', f: resume }], tradeTabs('teach') + '<div class="decode-layout"><section class="vault-pane"><h3>Aprender o mejorar</h3><div class="decode-slots">' + cellH(selected, 'remove:0', 'Pergamino') + '</div><p>' + escHtml(selected ? scrollInfo(selected.spell, selected.tier) : 'Seleccioná un pergamino del inventario.') + '</p><button data-a="learn:0" ' + (teachOK ? '' : 'disabled') + '>Descifrar</button><hr><h3>Fusionar</h3><div class="decode-slots">' + Array.from({ length: 3 }, (_, i) => cellH(chosen[i], 'unfuse:' + i, 'Pergamino')).join('') + '</div><p>Tres pergaminos idénticos de la misma rareza → uno superior.</p><button data-a="fuse:0" ' + (fusionOK ? '' : 'disabled') + '>Fusionar</button></section><section class="vault-pane"><h3>Pergaminos del inventario</h3>' + vaultGrid(bag.map(it => it.slot === 'scroll' ? it : null), 'pick', 24) + '<p>Seleccioná para descifrar; añadí a fusión con el botón.</p><button data-a="add:0" ' + (selected && !fusionIds.includes(selected.id) && fusionIds.length < 3 ? '' : 'disabled') + '>Añadir seleccionado a fusión</button></section></div>');
        clickA((k, i) => { if (k === 'remove')
            selectedScroll = null;
        else if (k === 'unfuse')
            fusionIds.splice(i, 1);
        else if (k === 'pick' && bag[i]?.slot === 'scroll')
            selectedScroll = bag[i].id;
        else if (k === 'add' && selected && !fusionIds.includes(selected.id) && fusionIds.length < 3)
            fusionIds.push(selected.id);
        else if (k === 'learn' && teachOK) {
            learned[selected.spell] = selected.tier;
            bag = bag.filter(it => it.id !== selected.id);
            selectedScroll = null;
        }
        else if (k === 'fuse' && fusionOK) {
            const out = scrollItem(chosen[0].spell, chosen[0].tier + 1);
            bag = bag.filter(it => !fusionIds.includes(it.id));
            bag.push(out);
            fusionIds = [];
            selectedScroll = out.id;
        } elementalista('teach'); });
        const old = $('info').onclick;
        $('info').onclick = e => { const c = e.target.closest('[data-a]'); if (c?.dataset.a.startsWith('tab:'))
            elementalista(c.dataset.a.split(':')[1]);
        else
            old(e); };
        $('info').onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-a]:not(button)')) {
            e.preventDefault();
            e.target.click();
        } };
    }
    function bookMenu() {
        menu = 'book';
        tips.clear();
        const spTip = id => id ? ' data-tip="' + tipRegister({ spellTip: true, spell: id, tier: learned[id] }) + '"' : '';
        const ids = Object.keys(learned), slots = spellSlots.map((id, i) => '<div class="cell" data-a="slot:' + i + '"' + spTip(id) + ' style="border-color:' + (i === bookSlot ? '#e7bd72' : id ? RARITY.comun.c : '#46515b') + ';height:55px;flex-direction:column"><b>' + String(i + 1) + '</b>' + (id ? SPELLS[id].n : 'Vacío') + '</div>');
        const list = ids.map((id, i) => '<div class="spellcard"' + spTip(id) + ' style="border-color:' + RARITY.comun.c + '"><span>' + pixelIcon(id) + '</span><div><b style="color:' + RARITY.comun.c + '">' + SPELLS[id].n + '</b><small>' + escHtml(scrollInfo(id, learned[id])) + '</small><small>' + escHtml(spellReason(id) || 'Compatible con el equipo actual') + '</small><button data-a="learned:' + i + '">Equipar en ' + (bookSlot + 1) + '</button></div></div>');
        modal('Libro elemental', '', [], navHead() + spellTabs('book') + '<div class="bag" style="grid-template-columns:repeat(5,1fr)">' + slots.join('') + '</div><div class="uitabs"><button data-a="move:-1">← Mover</button><button data-a="unequip:0">Desequipar ' + (bookSlot + 1) + '</button><button data-a="move:1">Mover →</button></div><div style="overflow:auto">' + (list.join('') || 'Todavía no aprendiste hechizos. Visitá al elementalista.') + '</div>');
        clickA((k, i) => { if (k === 'nav') {
            return;
        } if (k === 'slot')
            bookSlot = i;
        else if (k === 'learned' && ids[i]) {
            spellSlots = spellSlots.map(x => x === ids[i] ? null : x);
            spellSlots[bookSlot] = ids[i];
        }
        else if (k === 'unequip')
            spellSlots[bookSlot] = null;
        else if (k === 'move') {
            const j = bookSlot + i;
            if (j >= 0 && j < 5) {
                [spellSlots[bookSlot], spellSlots[j]] = [spellSlots[j], spellSlots[bookSlot]];
                bookSlot = j;
            }
        } bookMenu(); });
        const old = $('info').onclick;
        $('info').onclick = e => { const t = e.target.closest('[data-a]'); if (t?.dataset.a.startsWith('nav:'))
            nav(t.dataset.a.split(':')[1]);
        else
            old(e); };
    }
    function die() {
        menu = 'death';
        sfx('die');
        modal('Has caído', 'Despertás en tu casa. Perdés los objetos de la run y la mitad de la XP ganada en ella.', [
            { l: 'Despertar', f: () => { player.shield = 0; player.roll = null; resume(); transition(() => { endRun(true); room = 1; goZone('aldea'); player.hp = player.maxHp; }); } }
        ]);
    }
    // ---- Zonas. Aldea y Pre-dungeon son mapas amplios y seguros (sin enemigos) con cámara; la dungeon es de una pantalla.
    const HUBS = {
        aldea: { w: 1500, h: 900,
            bld: [[100, 90, 220, 160, '#6b4a3a', 'Tu casa (respawn)'], [560, 90, 240, 190, '#4a4f66', 'Herrero'], [1000, 90, 240, 160, '#5a4a6b', 'Mercader'], [620, 610, 240, 150, '#77503c', 'Casa del elementalista']],
            npcs: [{ id: 'herrero', x: 680, y: 207, interactX: 680, interactY: 306, c: '#b98a4f', n: 'Herrero' }, { id: 'tienda', x: 1120, y: 300, c: '#8a6fb0', n: 'Mercader' }, { id: 'cofre', x: 400, y: 330, c: '#a87945', n: 'Cofre' }, { id: 'elementalista', x: 740, y: 790, c: '#d06c43', n: 'Elementalista' }] },
        pre: { w: 1400, h: 450, bld: [], npcs: [] }
    };
    const PRE_GATES = [{ x: 210, y: 220 }, { x: 1190, y: 220 }, { x: 440, y: 130 }, { x: 960, y: 130 }, { x: 700, y: 35 }]; // Zonas 1–5, solo la primera disponible.
    const nearPreGate = (g) => Math.abs(player.x - g.x) < 44 && player.y >= g.y + 52 && player.y <= g.y + 85;
    function goZone(z, from) {
        ctx.impacts.clear();
        spellAim = null;
        spellZones = [];
        spellWalls = [];
        spellTexts = [];
        spellMotion = null;
        spellTrails = [];
        fallingFx = [];
        zone = z;
        const h = HUBS[z];
        WW = h ? h.w : W;
        WH = h ? h.h : H;
        enemies = [];
        projectiles = [];
        fx = [];
        particles = [];
        loot = [];
        player.roll = null;
        cancelAttack();
        if (z === 'dungeon')
            newFloor();
        else if (z === 'aldea') {
            player.x = from === 'pre' ? WW - 90 : 210;
            player.y = from === 'pre' ? 450 : 300;
        }
        else {
            player.x = from === 'dungeon' ? PRE_GATES[0].x : WW / 2;
            player.y = from === 'dungeon' ? PRE_GATES[0].y + 100 : WH - 48;
        }
    }
    // Salidas de los mapas seguros. Cada cruce usa transición en negro.
    function tryHub() {
        if (coopMode && !coopHost) {
            if (zone === 'pre' && nearPreGate(PRE_GATES[0])) {
                if (!toast || performance.now() >= toast.until)
                    note('El anfitrión inicia la mazmorra.');
                return;
            }
        }
        if (fade.dir)
            return;
        if (zone === 'aldea' && player.x >= WW - 34 && player.y > 400 && player.y < 500)
            transition(() => goZone('pre', 'aldea'));
        else if (zone === 'pre') {
            if (player.y >= WH - 34 && Math.abs(player.x - WW / 2) < 60)
                transition(() => goZone('aldea', 'pre'));
            else if (nearPreGate(PRE_GATES[0]))
                enterCloudDungeon();
        }
    }
    // Transición: fundido a negro → ejecuta cb (cambio de zona) → fundido de vuelta.
    function transition(cb, speed = 2.5) { if (fade.dir)
        return; cancelAttack(); fade.dir = 1; fade.cb = cb; fade.speed = speed; }
    // Movimiento con límites según la zona (y edificios sólidos en la Aldea).
    const terrainCache = new WeakMap();
    function terrain() {
        if (zone !== 'dungeon' || !map?.[cy]?.[cx])
            return null;
        const rr = curRoom();
        if (!terrainCache.has(rr)) {
            const seed = rr.seed ?? (room * 179 + cx * 31 + cy);
            const preview = labMode && new URLSearchParams(location.search).has('sala');
            const catalog = TESTER && !coopMode && Array.isArray(window.privateRoomMaps) ? window.privateRoomMaps : publishedRooms;
            const exits = doors();
            const custom = (preview || rr.type !== 'start') ? customTerrain(catalog, seed, preview ? null : Object.keys(exits).filter(k => exits[k]), rr.type) : null;
            terrainCache.set(rr, custom ?? generateTerrain(seed, rr.type === 'start'));
        }
        return terrainCache.get(rr);
    }
    function floorClear(x, y, r = 10) {
        const layout = terrain();
        if (layout && curRoom().type === 'start' && Math.hypot((x - basin.x) / (basin.rx + r), (y - basin.y) / (basin.ry + r)) < 1)
            return false;
        return !layout || clearAt(layout, x, y, r);
    }
    function breakProps(test, angle) {
        const layout = terrain();
        if (!layout)
            return;
        const rr = curRoom();
        for (const prop of layout.props) {
            const broken = Array.isArray(rr.broken) ? rr.broken : layout.props.filter(p => p.id < 32 && (rr.broken & (1 << p.id))).map(p => p.id);
            if (broken.includes(prop.id) || !test(prop))
                continue;
            if (coopMode && !coopHost) {
                if (!coopEvents.some(e => e.kind === 'prop' && e.id === prop.id && e.key === coopWorldKey) && coopEvents.length < 24)
                    coopEvents.push({ seq: ++coopSeq, key: coopWorldKey, kind: 'prop', id: prop.id });
                else
                    continue;
            }
            rr.broken = [...broken, prop.id];
            ctx.impacts.emit(prop.x, prop.y, angle, { gradient: ['#eed5a8', '#b99163', '#728293', '#394759'] });
            sfx('hit');
            shake = Math.max(shake, 2);
        }
    }
    function hitProps(x, y, angle, range, arc, width = 0) {
        breakProps(p => {
            const dx = p.x - x, dy = p.y - y, along = dx * Math.cos(angle) + dy * Math.sin(angle);
            if (width)
                return along >= -8 && along <= range + 8 && Math.abs(dy * Math.cos(angle) - dx * Math.sin(angle)) <= width + 8;
            return Math.hypot(dx, dy) <= range + 8 && (arc >= Math.PI * 2 - .1 || Math.cos(Math.atan2(dy, dx) - angle) >= Math.cos(arc / 2));
        }, angle);
    }
    function moveP(dx, dy) {
        const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 12);
        if (steps > 1) {
            for (let i = 0; i < steps; i++)
                moveP(dx / steps, dy / steps);
            return;
        }
        const B = zone === 'dungeon' ? [70, W - 70, 85, H - 65] : [30, WW - 30, 70, WH - 30];
        const ox = player.x, oy = player.y, blocked = (xx, yy) => zone === 'dungeon' ? !floorClear(xx, yy) : (HUBS[zone].bld.some(([x, y, w, h]) => xx > x - 10 && xx < x + w + 10 && yy > y - 10 && yy < y + h + 10) || (zone === 'pre' && PRE_GATES.some(g => Math.abs(xx - g.x) < 62 && yy > g.y - 8 && yy < g.y + 58)));
        const nx = clamp(ox + dx, B[0], B[1]), ny = clamp(oy + dy, B[2], B[3]);
        if (!blocked(nx, oy))
            player.x = nx;
        if (!blocked(player.x, ny))
            player.y = ny;
    }
    // Voltereta: invulnerable. Velocidad 1.5x→0.5x (lineal), media = 1x ⇒ misma distancia que caminar en ROLL_T.
    const dodge = { rollSpeed: 3.8, rollDuration: .52, cooldown: .82, dropHeight: 13, squash: .68, iFrameStart: 0, iFrameEnd: 1, inputBufferTime: .09 };
    const ROLL_T = dodge.rollDuration, ROLL_CD = dodge.cooldown;
    function dodgeInvulnerable() { const r = player.roll; return !!r && r.t >= ROLL_T * dodge.iFrameStart && r.t <= ROLL_T * dodge.iFrameEnd; }
    // Impulso fuerte, caída lenta y recuperación gradual.
    function rollIntegral(t) {
        const u = clamp(t / ROLL_T, 0, 1);
        return dodge.rollSpeed * ROLL_T * (1 - (1 - u) ** 3) / 3;
    }
    function roll() {
        if (!running || menu || fade.dir || spellMotion || player.roll || rollCd > 0)
            return;
        if (attackAnim && Math.abs(attackAnim.t - attackAnim.strike) < dodge.inputBufferTime / 2) {
            attackAnim.bufferedDodge = true;
            return;
        }
        cancelAttack();
        let dx = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0), dy = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
        if (!dx && !dy) {
            dx = player.faceX;
            dy = player.faceY;
        }
        const l = Math.hypot(dx, dy) || 1;
        player.roll = { t: 0, x: dx / l, y: dy / l };
        rollCd = ROLL_CD;
        sfx('roll');
    }
    // Controles reasignables: cada acción tiene una lista de códigos ('mouse0' = clic izq.). Un futuro menú solo edita BIND.
    const BIND = { attack: ['mouse0', ' '], roll: ['shift'], book: ['k'], pause: ['escape'], inv: ['i', 'tab'], potion: ['r'], interact: ['f'], passives: ['u'], mute: ['m'] };
    function press(code, rep) {
        if ((!cloudReady && !guestMode && !labMode) || entering || authBusy || !$('account-screen').hidden)
            return;
        const is = a => BIND[a].includes(code);
        if (labMode && code === 't' && !rep) {
            if (menu === 'lab') {
                if (readLabFields())
                    resume();
            }
            else
                labMenu();
            return;
        }
        if (labMode && code === 'f' && !rep && !menu) {
            labReposition = true;
            note('Clic en el suelo para recolocar el muñeco');
            return;
        }
        if (spellAim && code === 'escape') {
            spellAim = null;
            return;
        }
        if (menu === 'lab' && code === 'escape') {
            if (readLabFields())
                resume();
            return;
        }
        if (menu === 'death')
            return;
        if (code === 'escape' && menu === 'settings') {
            pauseMenu();
            return;
        }
        if (menu === 'inv') {
            if (!rep) {
                if (is('inv') || is('pause'))
                    resume();
                else if (is('book'))
                    bookMenu();
                else if (is('passives'))
                    passMenu();
            }
            return;
        }
        if (is('attack') && running && !menu && !spellAim && !fade.dir && !rep) {
            holdAtk = true;
            bowHold = 0;
            if (WEAPONS[wpn].proj && wpn !== 'arco')
                attack();
        } // arco: dispara al apretar; melee: ataca al soltar
        if (rep)
            return;
        if (is('roll') && !spellMotion)
            roll();
        if (/^[1-5]$/.test(code))
            useSkill(Number(code) - 1);
        if (is('book')) {
            if (menu === 'book')
                resume();
            else if (running || menu === 'inv' || menu === 'pas')
                bookMenu();
        }
        if (is('pause')) {
            if (menu)
                resume();
            else if (running)
                pauseMenu();
        }
        if (is('inv')) {
            if (menu === 'inv' || menu === 'pas' || menu === 'book')
                resume();
            else if (running)
                invMenu();
        }
        if (is('passives')) {
            if (menu === 'pas')
                resume();
            else if (running || menu === 'inv' || menu === 'book')
                passMenu();
        }
        if (is('mute')) {
            muted = !muted;
            savePrefs();
            note(muted ? 'Sonido: apagado' : 'Sonido: encendido');
        }
        if (is('potion') && running && potions > 0 && player.hp < player.maxHp) {
            potions--;
            heal(40);
        }
        if (is('interact') && running && !fade.dir) {
            if (near)
                ({ herrero, tienda, cofre, elementalista })[near.id]();
            else if (zone === 'dungeon') {
                if (curRoom().type === 'treasure' && chestDistance() < 65)
                    openRewardChest();
                else if (curRoom().type === 'final' && floorDone() && exitDistance() < 65)
                    shop();
            }
        }
    }
    const release = code => { if (!BIND.attack.includes(code))
        return; const was = holdAtk, charge = bowHold; holdAtk = false; bowHold = 0; if (was && running && (!WEAPONS[wpn].proj || wpn === 'arco'))
        attack(charge); }; // soltar = golpe como un clic normal
    // ---- Dibujo de los mapas seguros y del HUD
    const label = (t, x, y) => { ctx.fillStyle = '#d5d0c4'; ctx.font = '12px system-ui'; ctx.textAlign = 'center'; ctx.fillText(t, x, y); };
    const hash2 = (x, y) => ((Math.imul(x + 17, 73856093) ^ Math.imul(y + 31, 19349663)) >>> 0) % 997 / 997;
    // Moonlit environment palette: original pixel motifs, not an image pasted over the map.
    const MOON = { ink: '#101638', shade: '#171e49', grass: ['#192e56', '#1d365e', '#203c68'], stone: ['#343b73', '#39437d', '#414d89', '#373f78'], rim: '#6674ae', deep: '#202853', wood: '#49314d', gold: '#ffbc62', cyan: '#53dfff', leaf: ['#16416d', '#205a91', '#2879b0', '#42a5cb'] };
    function visibleArt(x, y, w, h) { return x + w >= cam.x - 70 && y + h >= cam.y - 70 && x <= cam.x + W / zoom + 70 && y <= cam.y + H / zoom + 70; }
    function stoneBlock(x, y, w, h, seed = 0) { if (w < 5 || h < 5)
        return; const q = hash2(x + seed, y - seed), c = MOON.stone[Math.floor(q * 4)]; rect(x, y, w, h, MOON.ink); rect(x + 1, y + 1, w - 2, h - 2, c); rect(x + 3, y + 1, w - 6, 2, MOON.rim); rect(x + 2, y + h - 4, w - 4, 2, MOON.deep); rect(x + w - 4, y + 4, 2, h - 7, MOON.deep); if (w > 18 && h > 12) {
        rect(x + 5, y + 5, 4, 2, '#53639a');
        rect(x + w - 10, y + h - 8, 3, 2, '#2b3265');
        if (q < .18) {
            pixelLine(x + 9, y + 7, x + 13, y + 11, MOON.deep);
            pixelLine(x + 13, y + 11, x + 10, y + 15, MOON.deep);
        }
    } }
    function groundPath(x, y, w, h) { if (w <= 0 || h <= 0 || !visibleArt(x, y, w, h))
        return; rect(x, y, w, h, '#393044'); rect(x + 2, y + 2, w - 4, h - 4, '#4b3b47'); for (let yy = Math.max(y + 3, y + Math.floor((cam.y - y - 70) / 16) * 16); yy < Math.min(y + h - 3, cam.y + H / zoom + 70); yy += 16)
        for (let xx = x + 4; xx < x + w - 4; xx += 22) {
            if (!visibleArt(xx, yy, 22, 16))
                continue;
            const q = hash2(xx, yy), ww = Math.min(12, x + w - xx - 3);
            rect(xx, yy, ww, 2, q > .5 ? '#5a4650' : '#3e3445');
            if (q > .75)
                rect(xx + 3, yy + 4, 3, 2, '#76605d');
            if (q < .18)
                rect(xx, yy + 7, 4, 2, '#343045');
        } }
    function treeSprite(x, y) {
        if (!visibleArt(x - 44, y - 54, 88, 84))
            return;
        const p = hash2(x, y) > .77 ? ['#322455', '#593778', '#8654aa', '#ca82d9'] : MOON.leaf;
        rect(x - 25, y + 15, 50, 7, '#152347');
        rect(x - 7, y - 14, 13, 35, '#38294a');
        rect(x - 4, y - 8, 5, 25, '#835065');
        rect(x + 2, y + 2, 3, 18, '#bd806c');
        pixelLine(x - 3, y + 11, x - 13, y + 20, '#563c58', 3);
        for (let i = 0; i < 5; i++) {
            const xx = x + (i % 3 - 1) * 13, yy = y - 25 - Math.floor(i / 3) * 12;
            for (let j = -4; j <= 4; j++) {
                const w = 2 * Math.round(Math.sqrt(1 - (j / 5) ** 2) * 20);
                rect(xx - w / 2 - 2, yy + j * 4, w + 4, 4, MOON.ink);
                rect(xx - w / 2, yy + j * 4, w, 4, p[0]);
                rect(xx - w / 2 + 3, yy + j * 4, w - 9, 3, j < 0 ? p[2] : p[1]);
            }
        }
        for (let i = 0; i < 38; i++) {
            const dx = Math.round(hash2(i, x) * 60) - 30, dy = Math.round(hash2(y, i) * 37) - 42;
            if (dx * dx / 1000 + (dy + 24) ** 2 / 420 > 1)
                continue;
            const c = i % 8 === 0 ? '#e4ad70' : i % 3 === 0 ? p[3] : p[2];
            rect(x + dx, y + dy, 5, 3, c);
            if (i % 4 === 0)
                rect(x + dx - 2, y + dy + 3, 3, 2, p[1]);
        }
    }
    function flowerSprite(x, y, c) { rect(x, y, 2, 7, '#287b81'); rect(x - 3, y + 3, 4, 2, '#3aa5a0'); rect(x + 1, y + 1, 4, 2, '#368e96'); rect(x - 2, y - 2, 6, 4, c); rect(x, y - 3, 2, 6, c); rect(x, y - 1, 2, 2, '#ffe7a2'); }
    function lantern(x, y, post = true) { if (post) {
        rect(x - 3, y, 6, 27, '#392b4a');
        rect(x - 1, y, 2, 27, '#9b6163');
        rect(x - 3, y - 2, 15, 4, '#81505a');
        x += 10;
    } rect(x - 6, y - 2, 12, 16, '#30213d'); rect(x - 4, y, 8, 11, '#eb8948'); rect(x - 2, y + 1, 4, 8, '#ffe5a0'); rect(x - 6, y - 3, 12, 3, '#b17b62'); rect(x - 5, y + 12, 10, 3, '#714a56'); }
    function woodBarrel(x, y) { rect(x - 10, y - 12, 20, 25, '#24203f'); rect(x - 8, y - 10, 16, 21, '#82546a'); rect(x - 5, y - 9, 3, 18, '#a46b73'); rect(x - 9, y - 7, 18, 3, '#4e4169'); rect(x - 9, y + 5, 18, 3, '#4e4169'); rect(x - 6, y - 13, 12, 4, '#c38b77'); }
    function roofHouse(x, y, w, h, c, l, back) {
        if (!visibleArt(x - 20, y - 40, w + 40, h + 80))
            return;
        const roofBase = y - 8, roofH = Math.floor(h * .45);
        back = false;
        rect(x + 7, y + 11, w + 6, h + 6, '#131d3e');
        rect(x, y + 20, w, h - 20, '#3c294b');
        rect(x + 5, y + 24, w - 10, h - 29, '#776080');
        for (let j = Math.floor(h * .45); j < h - 10; j += 15) {
            rect(x + 6, y + j, w - 12, 2, '#5f4c72');
        }
        for (const xx of [x + 6, x + w - 15]) {
            rect(xx, y + 22, 9, h - 26, '#49324d');
            rect(xx + 2, y + 25, 2, h - 30, '#ae7580');
        }
        rect(x - 8, roofBase, w + 16, roofH, MOON.ink);
        rect(x - 5, roofBase + 3, w + 10, roofH - 6, '#263b82');
        for (let yy = roofBase + 5; yy < roofBase + roofH - 3; yy += 10)
            for (let xx = x - 3; xx < x + w + 3; xx += 19) {
                const off = ((yy - roofBase) / 10 | 0) % 2 ? 8 : 0, px = xx + off;
                if (px + 15 > x + w + 4)
                    continue;
                const q = hash2(px, yy);
                rect(px, yy, 17, 8, q > .6 ? '#3e5aaf' : q > .3 ? '#344b9e' : '#293b83');
                rect(px, yy, 15, 2, '#5e7bc9');
                rect(px, yy + 7, 17, 1, '#192653');
            }
        rect(x - 9, roofBase, w + 18, 5, '#b47768');
        rect(x - 9, roofBase + 1, w + 18, 2, '#f1ae72');
        rect(x - 9, roofBase + roofH - 4, w + 18, 5, '#222143');
        rect(x - 5, roofBase + roofH - 2, w + 10, 2, '#9a6473');
        const doorY = back ? y + 4 : y + h - 48;
        rect(x + w / 2 - 20, doorY - 4, 40, 47, '#25203c');
        rect(x + w / 2 - 15, doorY, 30, 42, '#71435d');
        for (let i = -12; i < 15; i += 7)
            rect(x + w / 2 + i, doorY + 2, 1, 39, '#492d50');
        rect(x + w / 2 - 10, doorY + 5, 20, 12, '#d58c63');
        rect(x + w / 2 - 1, doorY + 5, 2, 12, '#5a3b56');
        rect(x + w / 2 + 7, doorY + 23, 4, 4, '#ffd77f');
        stoneBlock(x + w / 2 - 23, back ? y - 5 : y + h - 2, 46, 8);
        for (const xx of [x + 22, x + w - 49]) {
            const wy = back ? y + 16 : y + h - 57;
            rect(xx - 2, wy - 2, 31, 28, '#33213d');
            rect(xx + 2, wy + 2, 23, 20, '#eb9954');
            rect(xx + 5, wy + 4, 17, 16, '#ffd885');
            rect(xx + 12, wy + 2, 3, 20, '#75445c');
            rect(xx + 2, wy + 11, 23, 3, '#75445c');
            rect(xx - 2, wy + 24, 31, 7, '#4e3455');
            for (let i = 0; i < 5; i++)
                flowerSprite(xx + 3 + i * 5, wy + 23, i % 2 ? '#cc88e4' : '#55c8d8');
        }
        if (!back) {
            rect(x + w - 42, y - 23, 17, 30, '#424d82');
            rect(x + w - 46, y - 25, 25, 7, '#7c83ad');
            rect(x + w - 40, y - 16, 13, 3, '#242955');
            for (let i = 0; i < 3; i++) {
                const t = (elapsed * .5 + i * .33) % 1;
                ctx.save();
                ctx.globalAlpha = (1 - t) * .35;
                rect(x + w - 36 + t * 14, y - 28 - t * 22, 9 + t * 6, 5, '#a6aad3');
                ctx.restore();
            }
        }
        lantern(x + w / 2 - 33, back ? y + 4 : y + h - 38, false);
        lantern(x + w / 2 + 33, back ? y + 4 : y + h - 38, false);
    }
    function forgeDecor(n) {
        const x = 560, y = 90, w = 240, h = 190;
        if (!visibleArt(x - 20, y - 40, w + 40, h + 90))
            return;
        rect(x + 7, y + 10, w + 5, h + 5, '#131d3e');
        rect(x, y, w, h, MOON.ink);
        for (let yy = y + 9; yy < y + h - 8; yy += 14)
            for (let xx = x + 8; xx < x + w - 8; xx += 24)
                stoneBlock(xx, yy, 22, 12, 13);
        rect(x - 5, y - 12, w + 10, 47, '#1c2550');
        for (let j = 0; j < 4; j++)
            for (let i = 0; i < 12; i++) {
                const xx = x + 2 + i * 20 + (j % 2 ? 6 : 0);
                if (xx + 15 > x + w)
                    continue;
                rect(xx, y - 7 + j * 9, 17, 7, '#354e9d');
                rect(xx, y - 7 + j * 9, 15, 2, '#6984c7');
            }
        rect(x - 5, y - 12, w + 10, 3, '#f0ab73');
        for (const xx of [x + 3, x + w - 12]) {
            rect(xx, y + 34, 9, h - 42, '#523451');
            rect(xx + 2, y + 34, 2, h - 42, '#b57973');
        }
        rect(x + 8, y + 36, w - 16, 5, '#4e3652');
        rect(x + 8, y + 38, w - 16, 2, '#a26a73');
        for (let i = 0; i < 5; i++)
            stoneBlock(x + 18, y + 47 + i * 13, 62, 12, 9);
        rect(x + 28, y + 70, 42, 36, '#21152f');
        rect(x + 33, y + 64, 32, 8, '#32203d');
        rect(x + 31, y + 101, 36, 3, '#ffb35a');
        for (let i = 0; i < 7; i++) {
            const t = (elapsed * 3 + i * .18) % 1;
            ember(x + 49 + (i % 4 - 2) * 5, y + 98 - t * 27, 3 + Math.floor((1 - t) * 3), FX_PALETTES.fuego);
        }
        rect(x + 37, y + 34, 24, 16, '#3d477c');
        rect(x + 34, y + 33, 30, 5, '#8794c2');
        rect(x + 155, y + 47, 64, 5, '#62415e');
        rect(x + 155, y + 78, 64, 5, '#62415e');
        for (let i = 0; i < 4; i++) {
            rect(x + 160 + i * 13, y + 40, 11, 6, '#7e94be');
            rect(x + 162 + i * 13, y + 41, 7, 2, '#d2ebff');
        }
        rect(x + 143, y + 113, 43, 9, '#292747');
        rect(x + 148, y + 111, 32, 5, '#adbeda');
        rect(x + 156, y + 122, 15, 15, '#596797');
        rect(x + 145, y + 136, 36, 6, '#393c63');
        const strike = (Math.sin(elapsed * 5) + 1) / 2;
        if (n) {
            npcSprite(n, true);
            const pal = NPC_COLORS.herrero, ang = .28 - strike * 1.65, hx = n.x + 16 + Math.cos(ang) * 7, hy = n.y - 9 + Math.sin(ang) * 10, sx = n.x + 11, sy = n.y - 12, ex = sx + (hx - sx) * .56, ey = sy + (hy - sy) * .56 + 3;
            pixelLine(sx, sy, ex, ey, pal.k, 7);
            pixelLine(ex, ey, hx, hy, pal.k, 6);
            pixelLine(sx + 1, sy + 1, ex, ey, pal.B, 4);
            pixelLine(ex + 1, ey, hx, hy, pal.D, 3);
            worldSprite('martillo', hx, hy, ang + Math.PI / 4, .7, 8, 16);
            rect(hx - 2, hy - 2, 5, 5, pal.k);
            rect(hx - 1, hy - 2, 3, 4, pal.p);
            rect(hx - 1, hy + 1, 3, 1, pal.t);
        }
        if (strike < .17)
            for (let i = 0; i < 6; i++)
                rect(x + 154 + hash2(i, 17) * 21 - 10, y + 111 - hash2(i, 34) * 13, 2, 2, i % 2 ? '#fff5b4' : '#ff9b47');
        rect(x + 15, y + 151, w - 30, 31, '#4c3050');
        rect(x + 15, y + 181, w - 30, 5, '#2c2342');
        rect(x + 11, y + 146, w - 22, 12, '#996071');
        rect(x + 13, y + 147, w - 26, 3, '#e1a47c');
        for (let i = 0; i < 7; i++)
            rect(x + 18 + i * 29, y + 158, 2, 22, '#67405c');
        rect(x + 28, y + 142, 19, 4, '#a9c5e0');
        rect(x + 174, y + 140, 20, 6, '#9bb2d4');
    }
    function gardenDecor() { const x = 1215, y = 295; for (let i = 0; i < 2; i++) {
        rect(x, y + i * 38, 110, 31, '#684665');
        rect(x + 3, y + 3 + i * 38, 104, 25, '#30284b');
        for (let j = 0; j < 7; j++) {
            const xx = x + 10 + j * 14, yy = y + 13 + i * 38;
            rect(xx, yy, 3, 11, '#288a9b');
            rect(xx - 4, yy - 3, 10, 6, '#43b9b5');
            flowerSprite(xx, yy - 5, i ? '#c880ea' : '#ffc36d');
        }
    } woodBarrel(x - 18, y + 57); }
    // Original profession-specific sprites, with the same pixel density and proportions as the hero.
    const NPC_ART = {
        herrero: [
            '.......kkkkkkk.......', '.....kkhhahahkk.....', '....khhhahhahahk....', '...khahhhahahhhak...', '...khhhaaahhhhhak...', '...khhtpppppthhk....', '...khtpppppppthk....', '...ktpppeppepttk....', '...ktppipppiptkk....', '...kttppptppttk.....', '....kDttttttDk......', '....kDDmmmmDDk......', '.....kDDmmDDk.......', '.....kkDDDDkk.......',
            '...kkBBBBBBBkk......', '..kbBBbgBgbBBbk.....', '..kBBbMnmnbBBk......', '..kDbMMnnMMbDk......', '..kDbMnnnnMbDk......', '..kDbMnnnnMbDk......', '..kpkkMggMkkpk......', '..ktkMMmmMMktk......', '...kkMMMMMMkk.......',
            '....kDDDDDk.........', '....kDDdDDk.........', '....kDdkdDk.........', '....kDdkdDk.........', '....kDdkdDk.........', '...kkddkddkk........', '...kDDkkDDkk........', '...kkkk.kkkk........'
        ],
        tienda: [
            '.......kkkkkkk.......', '......kqqqqqqqk......', '.....kqggggggqk......', '....kqqqqqqqqqqk.....', '...kqqqccccqqqqqk....', '..kkqqggggggqqqkk....', '..kkkkkkkkkkkkkkk....', '....khptpppthk.......', '....ktpppppptk.......', '....ktpeppeptk.......', '....kppipppipk.......', '.....ktppptk.........', '.....ktttttk.........', '....kkRRRRRkk........',
            '...kkBBBBBBBkk.......', '..kBBbgggggbBBk......', '..kBbbMgggMbbBk......', '..kDbMbbbbMbDk.......', '..kDbMggggMbDk.......', '..kDbMmmmmMbDk.......', '..kpkMcggqMkpk.......', '..ktkMMgMMMktk.......', '...kkMMMMMMkk........',
            '....kOOOOOk..........', '....kOooOOk..........', '....kOokOOk..........', '....kOokook..........', '....kDdkDdk..........', '...kkddkddkk.........', '...kDDkkDDkk.........', '...kkkk.kkkk.........'
        ],
        elementalista: [
            '..........k..........', '.........kqk.........', '........kqgqk........', '.......kqqgqqk.......', '......kqqqqqqqk......', '.....kqqccgqqqqk.....', '....kqqqqqqqqqqqk....', '...kqqgqqqqgqqqqqk...', '...kqkkpppppkkqqqk...', '...kqktppppptkqqqk...', '...kqktpeppeptkqqk...', '....kqkpppppkqqk.....', '....kqqktttkqqqk.....', '.....kkqqgqqkk.......',
            '...kkqqgqqgqqkk......', '..kqqqqgMgqqqqk......', '..kBqgqgMgqgqBk......', '..kBqqqgMgqqqBk......', '..kDqgqgMgqgqDk......', '..kDqqqgMgqqqDk......', '..kpqccgggccqpk......', '..ktkqqgggqqktk......', '...kkqqqqqqqkk.......',
            '....kqqqqqqqk........', '....kqqgggqqk........', '...kqqqqgqqqqk.......', '...kqqqkgkqqqk.......', '...kqqqkgkqqqk.......', '..kkgggkgkgggkk......', '..kDDkkkkkDDkk.......', '..kkkk...kkkk........'
        ]
    };
    function npcSprite(n, working = false) {
        const x = Math.round(n.x), y = Math.round(n.y), art = NPC_ART[n.id] || NPC_ART.tienda, pal = NPC_COLORS[n.id] || NPC_COLORS.tienda, bob = Math.round(Math.sin(elapsed * 2.4 + n.x * .03) * .65);
        ctx.save();
        ctx.globalAlpha = .55;
        ctx.fillStyle = '#11182c';
        ctx.beginPath();
        ctx.ellipse(x, y + 12, 20, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        if (hoveredHub()?.n === n) {
            const outline = Object.fromEntries(Object.keys(pal).map(k => [k, '#ffd479']));
            for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]])
                drawCharacterArt(art, outline, x + dx, y + dy, { bob });
        }
        drawCharacterArt(art, pal, x, y, { bob });
        if (n.id === 'herrero') {
            const q = (1 + Math.sin(elapsed * 5)) * .5;
            rect(x - 9, y - 12 + bob, 5, 2, '#ac866f');
            rect(x + 5, y - 12 + bob, 5, 2, '#ac866f');
        }
        if (n.id === 'tienda') {
            const xx = x + 17, yy = y - 2 + bob;
            rect(xx - 4, yy - 5, 8, 11, '#1c263f');
            rect(xx - 3, yy - 3, 6, 8, '#258d9a');
            rect(xx - 2, yy - 1, 4, 5, '#5bdece');
            rect(xx - 1, yy - 6, 3, 3, '#ecba80');
            ctx.emissiveRect(xx - 2, yy - 1, 1, 3, '#d7fff1');
        }
        if (n.id === 'elementalista') {
            const xx = x + 20, yy = y - 5;
            rect(xx - 2, yy - 23, 5, 39, '#30243e');
            rect(xx, yy - 21, 2, 36, '#aa7d79');
            pixelDiamond(xx, yy - 26, 5, 8, ['#27467e', '#3d8fbc', '#53ddff', '#e4ffff']);
            ctx.glow(xx, yy - 26, 24, '#53dfff', .25);
            sparkPixel(xx, yy - 29, '#80eaff', 1);
        }
    }
    function moonPool(x, y, w, h) { if (!visibleArt(x, y, w, h))
        return; rect(x, y, w, h, '#151c43'); rect(x + 3, y + 3, w - 6, h - 6, '#194d87'); rect(x + 7, y + 7, w - 14, h - 14, '#226ca7'); for (let j = 0; j < 14; j++) {
        const xx = x + 8 + hash2(j, x) * (w - 26), yy = y + 7 + hash2(j, y) * (h - 14), q = (elapsed * .7 + j * .19) % 1;
        ctx.save();
        ctx.globalAlpha = .35 + .4 * Math.sin(q * Math.PI);
        rect(xx, yy, 8 + Math.round(q * 10), 2, '#63dcf0');
        ctx.restore();
    } rect(x + 4, y + 3, w - 8, 2, '#67d9f3'); }
    function ancientFloor(x, y, w, h, seed = 0, outside = false) { const base = outside ? '#1a2543' : '#191b32', patch = outside ? ['#1b2948', '#202b49', '#1c2745'] : ['#1d2039', '#20223c', '#1b1e35']; rect(x, y, w, h, base); for (let yy = y; yy < y + h; yy += 76)
        for (let xx = x; xx < x + w; xx += 112) {
            if (!visibleArt(xx, yy, 112, 76))
                continue;
            const q = hash2(xx + seed, yy - seed), ww = Math.min(112, x + w - xx), hh = Math.min(76, y + h - yy);
            if (q > .48 && ww > 24 && hh > 24) {
                const a = Math.floor(ww * .65), b = Math.floor(hh * .6);
                rect(xx + 4, yy + 8, a, b, patch[Math.floor(q * 3)]);
                rect(xx + 12, yy + 4, a - 12, 6, patch[Math.floor(q * 3)]);
                rect(xx + 8, yy + b + 8, a - 8, 5, patch[Math.floor(q * 3)]);
            }
            if (q < .24 && ww > 32 && hh > 28) {
                pixelLine(xx + 14, yy + 12, xx + 25, yy + 17, '#12182c', 1);
                pixelLine(xx + 25, yy + 17, xx + 23, yy + 28, '#12182c', 1);
                rect(xx + 25, yy + 17, 3, 1, '#30344d');
            }
            for (let j = 0; j < 3; j++) {
                const a = xx + Math.floor(hash2(xx + j * 17, yy + seed) * Math.max(1, ww - 3)), b = yy + Math.floor(hash2(yy + j * 19, xx - seed) * Math.max(1, hh - 3));
                rect(a, b, 2 + j % 2, 1, j === 0 ? '#2a3049' : '#171d33');
            }
        } }
    function ruinTorch(x, y) { ctx.glow(x, y - 8, 40, '#ffb35a', .26); rect(x - 5, y + 5, 10, 6, '#17192e'); rect(x - 3, y - 1, 6, 13, '#6a4a51'); rect(x - 7, y - 3, 14, 5, '#9b7156'); for (let i = 0; i < 5; i++) {
        const t = (elapsed * 3.1 + i * .21) % 1;
        ember(x + (i % 3 - 1) * 3, y - 4 - t * 14, 2 + Math.floor((1 - t) * 3), FX_PALETTES.fuego);
    } ctx.emissiveRect(x - 2, y - 5, 4, 3, '#ffec9c'); }
    function caveRock(x, y, w, h, seed) { const shades = ['#11182f', '#202941', '#303951', '#414962']; for (let j = 0; j < h; j += 8) {
        const q = hash2(x + seed, y + j), inset = Math.round(q * 7);
        rect(x + inset, y + j, Math.max(1, w - inset * 2), Math.min(8, h - j), shades[Math.min(3, Math.floor(q * 4))]);
        if (j % 24 === 0) {
            rect(x + inset + 3, y + j, Math.max(1, w - inset * 2 - 6), 2, '#515468');
        }
    } }
    function ruinEntrance(g, i) {
        const { x, y } = g, open = i === 0;
        caveRock(x - 84, y - 10, 168, 77, 13 + i);
        // Stepped silhouette: a cavern mouth, not a rectangular metal gate.
        for (let j = 0; j < 7; j++) {
            const half = j === 0 ? 18 : j === 1 ? 27 : j === 2 ? 34 : 39;
            rect(x - half - 9, y + j * 8, 2 * (half + 9), 9, '#17192e');
            rect(x - half, y + j * 8 + 2, half * 2, 9, '#0b1326');
        }
        rect(x - 39, y + 55, 78, 10, '#0b1326');
        rect(x - 39, y + 64, 78, 3, '#45495c');
        for (const side of [-1, 1]) {
            for (let j = 0; j < 4; j++) {
                const xx = x + side * (42 - (3 - j) * 4) - 8, yy = y + j * 15 + 4;
                rect(xx, yy, 17, 14, '#32374b');
                rect(xx + 2, yy + 1, 11, 2, '#535468');
            }
            ruinTorch(x + side * 64, y + 51);
        }
        for (let j = 0; j < 8; j++) {
            const xx = x - 64 + Math.floor(hash2(i, j) * 128), yy = y + Math.floor(hash2(j, i + 6) * 18);
            rect(xx, yy, 5, 2, '#28515b');
            rect(xx + 2, yy + 2, 2, 4, '#26434e');
        }
        if (open) {
            rect(x - 27, y + 62, 54, 2, '#427e92');
            runeDiamond(x, y + 36, '#477f94', 7);
        }
        else {
            rect(x - 37, y + 30, 74, 34, '#22283c');
            for (let j = 0; j < 5; j++) {
                const xx = x - 34 + j * 14;
                rect(xx, y + 34, 13, 28, '#36374c');
                rect(xx + 2, y + 35, 9, 2, '#555366');
            }
            runeDiamond(x, y + 48, '#97637b', 7);
        }
    }
    function stairway(x, y, w, steps) { for (let j = 0; j < steps; j++) {
        const yy = y + j * 9;
        rect(x - w / 2 - 4, yy, w + 8, 9, '#12182c');
        rect(x - w / 2, yy, w, 6, j % 2 ? '#353b55' : '#3b405a');
        rect(x - w / 2, yy, w, 1, '#686478');
        rect(x - w / 2, yy + 6, w, 2, '#232a42');
    } }
    function drawPreRuins() {
        caveRock(0, 0, WW, 30, 51);
        caveRock(0, 20, 45, WH - 45, 17);
        caveRock(WW - 45, 20, 45, WH - 45, 23);
        rect(95, 298, WW - 190, 98, '#21283e');
        rect(330, 206, 740, 83, '#242b43');
        rect(540, 112, 320, 85, '#283047');
        stairway(440, 206, 126, 9);
        stairway(960, 206, 126, 9);
        stairway(700, 280, 174, 9);
        stairway(700, 111, 160, 11);
        for (const g of PRE_GATES) {
            rect(g.x - 60, g.y + 67, 120, 14, '#262d43');
        }
        PRE_GATES.forEach((g, i) => { if (visibleArt(g.x - 90, g.y - 15, 180, 112))
            ruinEntrance(g, i); });
        for (let i = 0; i < 30; i++) {
            const x = 40 + Math.floor(hash2(i, 91) * (WW - 80)), y = 110 + Math.floor(hash2(i, 27) * (WH - 140));
            if (!visibleArt(x, y, 12, 8) || Math.abs(x - 700) < 100 || PRE_GATES.some(g => Math.abs(x - g.x) < 90 && Math.abs(y - g.y) < 90))
                continue;
            rect(x, y, 8, 3, '#2b354c');
            rect(x + 2, y - 1, 4, 2, '#394258');
        }
        rect(WW / 2 - 60, WH - 30, 120, 30, '#242b43');
        rect(WW / 2 - 56, WH - 28, 112, 2, '#456677');
    }
    function hoveredHub() {
        if (!mouse.on || menu || zone === 'dungeon')
            return null;
        const x = mouse.x / zoom + cam.x, y = mouse.y / zoom + cam.y;
        if (zone === 'aldea') {
            for (const n of HUBS.aldea.npcs) {
                const smith = n.id === 'herrero', cx = smith ? n.interactX : n.x, cy = smith ? n.interactY : n.y;
                if (Math.abs(x - n.x) < 25 && y > n.y - 40 && y < n.y + 14 || smith && Math.abs(x - cx) < 82 && Math.abs(y - cy) < 23)
                    return { type: 'npc', n, x: n.x, y: n.y, name: n.n };
            }
            if (x > WW - 85 && y > 400 && y < 500)
                return { type: 'exit', x: WW - 35, y: 450, name: 'Entrada a las ruinas' };
        }
        else {
            const g = PRE_GATES[0];
            if (Math.abs(x - g.x) < 54 && y >= g.y && y <= g.y + 85)
                return { type: 'gate', x: g.x, y: g.y, name: 'Zona 1' };
            if (Math.abs(x - WW / 2) < 60 && y > WH - 42)
                return { type: 'exit', x: WW / 2, y: WH - 15, name: 'Aldea' };
        }
        return null;
    }
    function drawHubHighlight() {
        const h = hoveredHub();
        if (!h)
            return;
        const c = '#ffd479';
        if (h.type === 'npc') {
            if (h.n.id === 'cofre') {
                ctx.strokeStyle = c;
                ctx.lineWidth = 2;
                ctx.strokeRect(h.x - 21, h.y - 17, 42, 33);
            }
            label(h.name, h.x, h.y - 47);
        }
        else if (h.type === 'gate') {
            for (let j = 0; j < 7; j++) {
                const half = j === 0 ? 18 : j === 1 ? 27 : j === 2 ? 34 : 39;
                rect(h.x - half - 2, h.y + j * 8, 2, 9, c);
                rect(h.x + half, h.y + j * 8, 2, 9, c);
            }
            rect(h.x - 39, h.y + 64, 78, 2, c);
            label(h.name, h.x, h.y + 85);
        }
        else {
            ctx.strokeStyle = c;
            ctx.lineWidth = 2;
            ctx.strokeRect(h.x - 32, h.y - 14, 64, 28);
            label(h.name, h.x, h.y - 22);
        }
    }
    function drawHub() {
        const h = HUBS[zone], pre = zone === 'pre';
        rect(0, 0, WW, Math.max(WH, H / zoom), pre ? '#11182c' : MOON.shade);
        if (pre)
            ancientFloor(0, 0, WW, WH, 53, true);
        const step = 32;
        for (let y = Math.max(0, Math.floor((cam.y - 70) / step) * step); y < Math.min(WH, cam.y + H / zoom + 70); y += step)
            for (let x = Math.max(0, Math.floor((cam.x - 70) / step) * step); x < Math.min(WW, cam.x + W / zoom + 70); x += step) {
                const q = hash2(x, y), w = Math.min(step, WW - x), hh = Math.min(step, WH - y);
                if (pre)
                    continue;
                rect(x, y, w, hh, MOON.grass[Math.floor(q * 3)]);
                for (let j = 0; j < 3; j++) {
                    const xx = x + 4 + hash2(x + j * 13, y) * 22, yy = y + 4 + hash2(y + j * 17, x) * 22;
                    rect(xx, yy, 3, 2, j % 2 ? '#285b83' : '#172b53');
                    if (q > .75)
                        rect(xx + 1, yy - 2, 2, 2, '#387e9f');
                }
            }
        if (!pre) {
            groundPath(0, 394, WW, 112);
            for (const [x, y, w, hh, c, l] of h.bld)
                if (y < 394)
                    groundPath(x + w / 2 - 24, y + hh, 48, 400 - y - hh);
            groundPath(882, 498, 54, 324);
            groundPath(716, 780, 220, 42);
            groundPath(716, 760, 48, 24);
            // A flat mosaic plaza: walkable decoration, not a new obstacle.
            groundPath(598, 350, 164, 204);
            ctx.save();
            ctx.globalAlpha = .8;
            for (let i = 0; i < 64; i++) {
                const a = i * Math.PI / 32;
                rect(680 + Math.cos(a) * 62, 450 + Math.sin(a) * 62, 4, 3, '#638eac');
            }
            runeDiamond(680, 450, '#4cd5e6', 23);
            ctx.restore();
            for (let i = 0; i < 94; i++) {
                const x = 30 + (hash2(i, 41) * 1430 | 0), y = 30 + (hash2(i, 72) * 810 | 0);
                if (!visibleArt(x, y, 10, 10) || y > 380 && y < 525 || h.bld.some(([a, b, w, hh]) => x > a - 15 && x < a + w + 15 && y > b - 35 && y < b + hh + 20))
                    continue;
                flowerSprite(x, y, ['#d991db', '#fbc877', '#65c6e8'][i % 3]);
            }
            for (const [x, y] of [[48, 85], [370, 120], [470, 220], [930, 120], [1420, 130], [55, 630], [160, 780], [370, 720], [495, 850], [1000, 790], [1110, 630], [1380, 780], [1450, 560]])
                treeSprite(x, y);
            for (const [x, y] of [[340, 370], [565, 370], [810, 370], [1165, 370], [250, 514], [940, 514], [1360, 514]])
                lantern(x, y);
            // Water stays in the already inaccessible outer rim.
            moonPool(0, 530, 24, 340);
            moonPool(WW - 24, 560, 24, 310);
            groundPath(WW - 60, 400, 60, 100);
        }
        for (const [x, y, w, hh, c, l, back] of h.bld)
            if (l !== 'Herrero')
                roofHouse(x, y, w, hh, c, l, back);
        if (!pre) {
            forgeDecor(h.npcs.find(n => n.id === 'herrero'));
            gardenDecor();
            woodBarrel(315, 262);
            woodBarrel(1248, 248);
            woodBarrel(865, 825);
        }
        for (const n of h.npcs) {
            if (n.id === 'herrero' || !visibleArt(n.x - 30, n.y - 45, 60, 90))
                continue;
            if (n.id === 'cofre')
                chestSprite(n.x, n.y);
            else
                npcSprite(n);
        }
        if (pre)
            drawPreRuins();
        drawHubHighlight();
        ctx.strokeStyle = '#4f6397';
        ctx.lineWidth = 6;
        ctx.strokeRect(0, 0, WW, WH);
        if (!pre)
            for (let i = 0; i < 24; i++) {
                const x = hash2(i, 84) * WW, y = hash2(i, 59) * WH, q = (elapsed * .45 + i * .31) % 1;
                if (visibleArt(x, y, 4, 4)) {
                    ctx.save();
                    ctx.globalAlpha = Math.sin(q * Math.PI) * .7;
                    rect(x + Math.sin(q * 6.28) * 5, y - q * 9, 2, 2, i % 3 ? '#75d9e8' : '#ffd78b');
                    ctx.restore();
                }
            }
    }
    function drawHud() {
        ctx.textAlign = 'left';
        rect(14, 12, 206, 20, '#1d0f11');
        rect(17, 15, Math.max(0, 200 * player.hp / player.maxHp), 14, '#c8443c'); // vida
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 11px system-ui';
        ctx.fillText(Math.ceil(player.hp) + ' / ' + player.maxHp, 22, 26);
        rect(14, 36, 156, 12, '#0f1d25');
        const nd = xpNeed(level), mx = level >= MAXLVL;
        rect(17, 39, mx ? 150 : Math.min(150, 150 * (xp + runXp) / nd), 6, '#3a7f99');
        rect(17, 39, mx ? 150 : 150 * xp / nd, 6, '#5cc3e8'); // oscuro = XP de la run (sin cobrar)                                    // experiencia
        ctx.fillStyle = '#e8e2d4';
        ctx.font = 'bold 15px system-ui';
        ctx.fillText(level >= MAXLVL ? level + ' MAX' : level, 178, 48); // nivel
        rect(14, 54, 156, 12, '#101d35');
        rect(17, 57, 150 * player.mana / player.maxMana, 6, '#688af0');
        ctx.fillStyle = '#c9d9ff';
        ctx.font = '10px system-ui';
        ctx.fillText(Math.floor(player.mana) + ' / ' + player.maxMana, 22, 64);
        const g = String(gold);
        ctx.font = 'bold 16px system-ui';
        ctx.textAlign = 'right';
        ctx.fillStyle = '#e7bd72';
        ctx.fillText(g, W - 16, 28); // oro
        const ix = W - 16 - ctx.measureText(g).width - 20;
        for (const [p, q] of [[ix - 6, 25], [ix, 20]]) {
            ctx.fillStyle = '#b8862f';
            ctx.beginPath();
            ctx.arc(p, q, 8, 0, 7);
            ctx.fill();
            ctx.fillStyle = '#f3cf7a';
            ctx.beginPath();
            ctx.arc(p, q, 5.5, 0, 7);
            ctx.fill();
        }
        if (potions) {
            ctx.font = '12px system-ui';
            ctx.fillStyle = '#d5d0c4';
            ctx.fillText('R · Pociones ×' + potions, W - 16, 48);
        }
        ctx.textAlign = 'center';
        ctx.fillStyle = '#d5d0c4';
        ctx.font = '13px system-ui';
        if (zone === 'dungeon') {
            ctx.fillText(labMode ? 'LABORATORIO ELEMENTAL' : 'BASTIÓN · PISO ' + room, W / 2, 24);
            if (!labMode)
                drawMinimap();
        }
        if (labMode) {
            ctx.fillStyle = '#e7bd72';
            ctx.font = '12px system-ui';
            ctx.fillText('MODO TESTER · T: editar hechizo · 1: lanzar · F: recolocar objetivo', W / 2, 42);
        }
        if (coopMode) {
            ctx.fillStyle = '#e7bd72';
            ctx.font = '11px system-ui';
            ctx.fillText('COOPERATIVO DE PRUEBA · ' + (coopPeers.length + 1) + '/4 · ' + (coopHost ? 'Anfitrión' : 'Invitado') + (coopRtt ? ' · ' + Math.round(coopRtt) + ' ms' : ''), W / 2, 42);
        }
    }
    // ---- Sonido: sintetizado con WebAudio (sin archivos). M = silenciar.
    let AC = null, muted = false;
    const lastS = {};
    function sfx(n) {
        if (muted || volume <= 0)
            return;
        const t = performance.now();
        if (lastS[n] && t - lastS[n] < 50)
            return;
        lastS[n] = t;
        const P = { atk: [300, 150, .08, 'square'], hit: [200, 90, .07, 'sawtooth'], crit: [520, 180, .12, 'square'], skill: [200, 700, .25, 'sine'], roll: [400, 150, .12, 'triangle'],
            pick: [600, 1000, .12, 'triangle'], hurt: [160, 60, .2, 'sawtooth'], lvl: [400, 900, .5, 'square'], door: [110, 70, .3, 'triangle'], die: [300, 50, .6, 'sawtooth'] }[n];
        try {
            AC = AC || new (window.AudioContext || window.webkitAudioContext)();
            if (AC.state === 'suspended')
                AC.resume();
            const o = AC.createOscillator(), g = AC.createGain(), T = AC.currentTime;
            o.type = P[3];
            o.frequency.setValueAtTime(P[0], T);
            o.frequency.exponentialRampToValueAtTime(P[1], T + P[2]);
            g.gain.setValueAtTime(Math.max(.001, .1 * volume), T);
            g.gain.exponentialRampToValueAtTime(.0001, T + P[2]);
            o.connect(g);
            g.connect(AC.destination);
            o.start();
            o.stop(T + P[2]);
        }
        catch (e) { }
    }
    // Sprites cuadrados sin antialiasing: 11x9, paleta de fuego y núcleo brillante.
    const FIRE_PIX = ['....rrr....', '..rrroor...', '.rroooyyr..', 'rrroywyyrr.', 'rooywwwyor.', '.roywwyor..', '..rooyor...', '...rror....', '....r......'];
    const FIRE_COL = { r: '#cf2451', o: '#ff493d', y: '#ffbf42', w: '#fff5af' };
    function fireSprite(x, y, scale = 2) { for (let j = 0; j < FIRE_PIX.length; j++)
        for (let i = 0; i < FIRE_PIX[j].length; i++) {
            const c = FIRE_COL[FIRE_PIX[j][i]];
            if (c)
                rect(x + (i - 5) * scale, y + (j - 4) * scale, scale, scale, c);
        } }
    function drawSpells() {
        const x0 = W / 2 - 126, y0 = H - 60;
        let hovered = null;
        for (let i = 0; i < 5; i++) {
            const x = x0 + i * 52, id = spellSlots[i], a = SPELLS[id];
            rect(x, y0, 44, 44, '#0f1418');
            ctx.strokeStyle = a ? RARITY.comun.c : '#3a444c';
            ctx.lineWidth = 2;
            ctx.strokeRect(x + 1, y0 + 1, 42, 42);
            if (a) {
                worldSprite(id, x + 22, y0 + 23, 0, 1.35);
                if (spellReason(id) || player.mana < spellSpec(id, learned[id]).mana || zone !== 'dungeon') {
                    ctx.globalAlpha = .6;
                    rect(x, y0, 44, 44, '#000');
                    ctx.globalAlpha = 1;
                }
                if (spellCd[id] > 0) {
                    ctx.globalAlpha = .65;
                    rect(x, y0, 44, 44 * spellCd[id] / Math.max(.01, spellSpec(id, learned[id]).cd), '#000');
                    ctx.globalAlpha = 1;
                    ctx.font = 'bold 13px system-ui';
                    ctx.fillStyle = '#fff';
                    ctx.textAlign = 'center';
                    ctx.fillText(spellCd[id].toFixed(1), x + 22, y0 + 28);
                }
            }
            ctx.fillStyle = '#ddd';
            ctx.font = '11px system-ui';
            ctx.textAlign = 'left';
            ctx.fillText(String(i + 1), x + 4, y0 + 12);
            if (running && !menu && mouse.on && mouse.x >= x && mouse.x <= x + 44 && mouse.y >= y0 && mouse.y <= y0 + 44 && a)
                hovered = id;
            if (false) {
                const L = a ? [a.n + ' · ' + RARITY.comun.n, 'Daño: ' + Math.round(a.damage * rankPower(learned[id]) * ed(a.element)) + ' · Maná: ' + a.mana + ' · CD: ' + a.cd + ' s', 'Explota en círculo al impactar o agotar alcance', spellReason(id) || 'Varita / Bastón · Solo mazmorra'] : ['Ranura libre', 'K: equipar hechizos aprendidos'];
                const bx = clamp(x - 130, 6, W - 336), by = y0 - 16 * L.length - 12;
                rect(bx, by, 330, 16 * L.length + 6, '#171d23');
                ctx.strokeStyle = '#59616a';
                ctx.strokeRect(bx, by, 330, 16 * L.length + 6);
                ctx.font = '12px system-ui';
                ctx.fillStyle = '#eee';
                L.forEach((v, j) => ctx.fillText(v, bx + 8, by + 15 + j * 16));
            }
        }
        if (running && !menu) {
            if (hovered) {
                const b = canvas.getBoundingClientRect();
                placeTip(spellTip(hovered, learned[hovered]), b.left + mouse.x * b.width / W, b.top + mouse.y * b.height / H);
            }
            else
                hideTip();
        }
    }
    // Mochila (abajo a la izquierda): clic o Tab abre el inventario. Punto dorado = hay puntos de elemento por gastar.
    function drawBagIcon() {
        const x = 14, y = H - 62;
        rect(x + 6, y + 14, 34, 30, '#8a5a32');
        rect(x + 10, y + 6, 26, 10, '#a87945');
        rect(x + 6, y + 14, 34, 4, '#6b4426');
        rect(x + 20, y + 24, 6, 8, '#e7bd72');
        ctx.fillStyle = '#d5d0c4';
        ctx.font = '10px system-ui';
        ctx.textAlign = 'left';
        ctx.fillText('Tab', x + 14, y + 56);
    }
    function drawToast() {
        if (TESTER && !labMode) {
            ctx.fillStyle = '#e5483e';
            ctx.font = 'bold 11px system-ui';
            ctx.textAlign = 'center';
            ctx.fillText('MODO TESTER', W / 2, 40);
        }
        if (!toast || performance.now() >= toast.until)
            return;
        ctx.font = 'bold 14px system-ui';
        ctx.textAlign = 'center';
        const w = ctx.measureText(toast.txt).width + 30;
        rect(W / 2 - w / 2, 70, w, 30, '#171d23');
        ctx.strokeStyle = '#e7bd72';
        ctx.lineWidth = 2;
        ctx.strokeRect(W / 2 - w / 2, 70, w, 30);
        ctx.fillStyle = '#e7bd72';
        ctx.fillText(toast.txt, W / 2, 90);
    }
    function drawFade() { if (fade.a > 0) {
        ctx.globalAlpha = fade.a;
        rect(0, 0, W, H, '#000');
        ctx.globalAlpha = 1;
    } }
    // Zona 1: grafo ortogonal disperso, generado de forma conectada.
    const DIRS = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
    const curRoom = () => map[cy][cx];
    const roomAt = (x, y) => map?.[y]?.[x] || null;
    const rooms = () => map.flat().filter(Boolean);
    const floorDone = () => rooms().every(r => !['combat', 'final'].includes(r.type) || r.state === 'completada');
    const finalUnlocked = () => rooms().every(r => r.type !== 'combat' || r.state === 'completada');
    const chestDistance = () => Math.hypot(player.x - W / 2, player.y - H / 2);
    const exitDistance = () => Math.hypot(player.x - W / 2, player.y - H / 2);
    function openRewardChest() { if (coopMode && !coopHost)
        return false; const rr = curRoom(); if (rr.type !== 'treasure' || rr.rewarded || chestDistance() >= 65)
        return false; if (bag.length >= BAG_MAX) {
        note('Mochila llena · liberá una ranura');
        return false;
    } if (!rr.prize) {
        const tier = Math.min(3, room);
        rr.prize = rewardItem(Math.min(3, room));
    } rr.prize.run = true; if (coopMode)
        loot.push({ x: W / 2, y: H / 2, item: rr.prize });
    else
        bag.push(rr.prize); rr.rewarded = true; rr.state = 'completada'; rr.cleared = true; sfx('pick'); note('Cofre: ' + rr.prize.name); return true; }
    const doors = () => Object.fromEntries(Object.entries(DIRS).map(([k, [dx, dy]]) => [k, !!roomAt(cx + dx, cy + dy)]));
    function generateFloor(floor) {
        const size = 9, grid = Array.from({ length: size }, () => Array(size).fill(null)), placed = [];
        const add = (x, y, type) => { const r = { x, y, type, seed: Math.random() * 0xffffffff >>> 0, broken: 0, state: type === 'start' ? 'completada' : 'no_visitada', seen: false, cleared: type === 'start', n: 2 + floor + (Math.random() * 2 | 0), wave: 0, waves: floor >= 3 ? 2 : 1, loot: [], rewarded: false }; grid[y][x] = r; placed.push(r); return r; };
        add(4, 4, 'start');
        const target = 6 + Math.min(4, floor - 1);
        while (placed.length < target) {
            const candidates = [];
            for (const p of placed)
                for (const [dx, dy] of Object.values(DIRS)) {
                    const x = p.x + dx, y = p.y + dy;
                    if (x < 1 || y < 1 || x >= size - 1 || y >= size - 1 || grid[y][x])
                        continue;
                    const degree = Object.values(DIRS).filter(([a, b]) => grid[y + b]?.[x + a]).length;
                    if (degree === 1)
                        candidates.push([x, y]);
                }
            if (!candidates.length)
                break;
            const [x, y] = candidates[Math.random() * candidates.length | 0];
            add(x, y, 'combat');
        }
        const degree = p => Object.values(DIRS).filter(([dx, dy]) => grid[p.y + dy]?.[p.x + dx]).length;
        const dist = new Map([[placed[0], 0]]), queue = [placed[0]];
        for (let i = 0; i < queue.length; i++) {
            const p = queue[i];
            for (const [dx, dy] of Object.values(DIRS)) {
                const q = grid[p.y + dy]?.[p.x + dx];
                if (q && !dist.has(q)) {
                    dist.set(q, dist.get(p) + 1);
                    queue.push(q);
                }
            }
        }
        const leaves = placed.filter(p => p.type === 'combat' && degree(p) === 1).sort((a, b) => dist.get(b) - dist.get(a));
        const final = leaves[0];
        final.type = 'final';
        final.waves = 2;
        final.n = Math.max(2, final.n - 1);
        const treasure = leaves[1] || placed.find(p => p.type === 'combat');
        treasure.type = 'treasure';
        treasure.waves = 0;
        return grid;
    }
    function newFloor() { map = generateFloor(room); cx = 4; cy = 4; player.x = W / 2; player.y = H / 2 + 80; enterRoom(); }
    function enterRoom() {
        gateTimes.clear();
        ctx.impacts.clear();
        spellAim = null;
        spellZones = [];
        spellWalls = [];
        spellTexts = [];
        spellMotion = null;
        spellTrails = [];
        fallingFx = [];
        if (coopMode && coopHost)
            coopRoomSerial++;
        const rr = curRoom();
        rr.seen = true;
        if (rr.state === 'no_visitada')
            rr.state = 'visitada';
        sfx('door');
        projectiles = [];
        fx = [];
        particles = [];
        enemies = [];
        loot = rr.loot;
        player.roll = null;
        cancelAttack();
        if (rr.type === 'treasure' && !rr.rewarded)
            note('Sala del cofre · acercate o pulsá F');
        if (['combat', 'final'].includes(rr.type) && rr.state !== 'completada') {
            rr.state = 'activa';
            rr.wave = 1;
            spawnRoom(rr.n, rr.type === 'final');
        }
    }
    function tryDoors(mx, my) {
        if (labMode)
            return;
        if (coopMode && !coopHost)
            return;
        if (fade.dir || enemies.length || curRoom().state === 'activa')
            return;
        const d = doors();
        let k = null;
        if (d.n && my < 0 && player.y <= 87 && Math.abs(player.x - W / 2) < 28)
            k = 'n';
        else if (d.s && my > 0 && player.y >= H - 67 && Math.abs(player.x - W / 2) < 28)
            k = 's';
        else if (d.w && mx < 0 && player.x <= 72 && Math.abs(player.y - H / 2) < 28)
            k = 'w';
        else if (d.e && mx > 0 && player.x >= W - 72 && Math.abs(player.y - H / 2) < 28)
            k = 'e';
        if (!k)
            return;
        const [dx, dy] = DIRS[k];
        const next = roomAt(cx + dx, cy + dy);
        if (next.type === 'final' && !finalUnlocked()) {
            if (!toast || performance.now() >= toast.until)
                note('Derrotá a los enemigos de las demás salas primero');
            return;
        }
        if (gateTimes.get(k) > 0)
            return;
        transition(() => { cx += dx; cy += dy; if (k === 'n') {
            player.x = W / 2;
            player.y = H - 105;
        } if (k === 's') {
            player.x = W / 2;
            player.y = 105;
        } if (k === 'w') {
            player.x = W - 105;
            player.y = H / 2;
        } if (k === 'e') {
            player.x = 105;
            player.y = H / 2;
        } enterRoom(); }, 7.5);
    }
    function drawMinimap() {
        const visible = rooms().filter(r => r.seen || Object.values(DIRS).some(([dx, dy]) => roomAt(r.x + dx, r.y + dy)?.seen));
        if (!visible.length)
            return;
        const xs = visible.map(r => r.x), ys = visible.map(r => r.y), minX = Math.min(...xs), minY = Math.min(...ys), maxX = Math.max(...xs), maxY = Math.max(...ys), step = 24, bw = (maxX - minX + 1) * step + 12, bh = (maxY - minY + 1) * step + 12, ox = W - bw - 12, oy = H - bh - 12;
        rect(ox, oy, bw, bh, '#10151d');
        const pos = r => [ox + 6 + (r.x - minX) * step, oy + 6 + (r.y - minY) * step];
        for (const r of visible) {
            const [x, y] = pos(r);
            for (const [dx, dy] of [[1, 0], [0, 1]]) {
                const q = roomAt(r.x + dx, r.y + dy);
                if (q && visible.includes(q)) {
                    rect(x + 9, y + 8, dx ? step + 2 : 3, dy ? step + 2 : 3, '#647078');
                }
            }
        }
        for (const r of visible) {
            const [x, y] = pos(r);
            rect(x, y, 19, 19, r.seen ? (r.state === 'completada' ? '#66896b' : r.state === 'activa' ? '#b7634b' : '#75848d') : '#313a44');
            if (r.type === 'treasure') {
                rect(x + 3, y + 6, 13, 9, '#b78c44');
                rect(x + 3, y + 5, 13, 3, '#edc16e');
                rect(x + 8, y + 8, 3, 4, '#fff0bb');
            }
            if (r.type === 'final')
                skullSprite(x + 9, y + 9, 1);
            if (r.type === 'start')
                rect(x + 7, y + 7, 5, 5, '#c6d3e2');
            if (r.x === cx && r.y === cy) {
                ctx.strokeStyle = '#fff0bb';
                ctx.lineWidth = 2;
                ctx.strokeRect(x - 1, y - 1, 21, 21);
            }
        }
    }
    function updateDoors(dt) {
        const exits = doors(), rr = curRoom();
        for (const k of Object.keys(gates)) {
            if (!exits[k])
                continue;
            const [dx, dy] = DIRS[k], next = roomAt(cx + dx, cy + dy);
            const sealed = next.type === 'final' && !finalUnlocked();
            const locked = rr.state === 'activa' || sealed;
            const duration = gates[k].closingDuration;
            const current = gateTimes.get(k) ?? (sealed ? duration : 0);
            gateTimes.set(k, clamp(current + (locked ? 1 : -1) * dt * 1000, 0, duration));
        }
    }
    function drawDoors() {
        const exits = doors();
        for (const k of Object.keys(gates)) {
            if (!exits[k])
                continue;
            const atlas = gates[k], t = gateTimes.get(k) ?? 0;
            const index = t <= 0 ? 0 : t >= atlas.closingDuration ? atlas.frames.length - 1 : frameAt(atlas.closing, t) + 1;
            const sprite = atlas.frames[index], w = sprite.width * 1.5, h = sprite.height * 1.5;
            const x = k === 'w' ? 0 : k === 'e' ? W - w : (W - w) / 2;
            const y = k === 'n' ? 0 : k === 's' ? H - h : (H - h) / 2;
            ctx.drawImage(sprite, Math.round(x), Math.round(y), w, h);
        }
    }
    // ---- Nivel máximo 40. XP para pasar de L a L+1: crece x1,7 por nivel hasta el 5 (100, 170, 289, 491, 835…) y luego más suave.
    const MAXFLOORS = 5, MAXLVL = 40;
    const xpNeed = L => L <= 5 ? [32, 56, 96, 160, 260][L - 1] : Math.round(260 * Math.pow(L / 5, 3));
    // Modo de compilación: la rama privada tester habilita las herramientas de prueba.
    const TESTER = false;
    // ---- Rarezas (k = cantidad de estadísticas genéricas). Por ahora SOLO se generan comunes.
    const RARITY = { comun: { n: 'Común', c: '#e8e2d4', k: 2 }, poco_comun: { n: 'Poco común', c: '#6bd16b', k: 3 }, raro: { n: 'Raro', c: '#5f9cf0', k: 4 },
        unico: { n: 'Único', c: '#f0d24a', k: 5 }, legendario: { n: 'Legendario', c: '#e5483e', k: 6 } };
    // Piezas de armadura: `spec` = estadística específica de la pieza (siempre aparece, se suma a las genéricas).
    const GEAR = ARMOR;
    const BAG_MAX = 23; // La celda de consumibles se reserva aparte.
    const STAT_LBL = { ms: 'Vel. de movimiento', as: 'Vel. de ataque', reach: 'Alcance', crit: 'Prob. crítico', critPower: 'Daño crítico', pspd: 'Vel. de proyectil' };
    const rnd = (a, b) => a + Math.random() * (b - a);
    const pickN = (arr, n) => arr.slice().sort(() => Math.random() - .5).slice(0, n);
    const ed = k => (1 + GT.edmg[k]) * (1 + .08 * Math.max(0, el[k] - 1));
    let itemId = 0;
    function normalizeEquipment(item) {
        const type = item.type, slot = item.slot, tier = item.tier;
        const element = slot === 'arma' ? (item.element ?? Object.keys(item.st?.edmg ?? {}).find(key => ELEMENTS.includes(key)) ?? 'fuego') : null;
        let st = {};
        for (let n = 1; n <= tier; n++)
            st = equipmentStats(slot, n, element, st);
        const name = type ? WEAPONS[type].n + ' de ' + ELEMS[element].n : GEAR[slot].n;
        return { ...item, forged: true, element, name, st, rarity: RANKS[tier - 1] };
    }
    function genItem(slot, tier = 1, rar = RANKS[tier - 1], type = null, element = null) {
        if (slot === 'arma') {
            type ??= pickN(Object.keys(WEAPONS), 1)[0];
            element ??= ELEMENTS[Math.floor(Math.random() * ELEMENTS.length)];
        }
        return normalizeEquipment({ id: ++itemId, slot, type, element, tier, rarity: rar });
    }
    function materialItem(type) {
        return { id: ++itemId, slot: 'material', type, name: MATERIALS[type].name, rarity: 'comun', tier: 1, st: {} };
    }
    function rewardItem(tier = 1) {
        const slots = ['arma', ...Object.keys(GEAR), 'scroll'];
        const slot = slots[Math.floor(Math.random() * slots.length)];
        return slot === 'scroll' ? scrollItem(SPELL_IDS[Math.floor(Math.random() * SPELL_IDS.length)], tier) : genItem(slot, tier);
    }
    function dropLoot(enemy) {
        const { x, y, boss } = enemy;
        const tier = monsterTier(Math.random());
        const resource = materialDrop(Math.random());
        if (tier)
            loot.push({ x, y, item: rewardItem(tier) });
        if (resource)
            loot.push({ x: x + 10, y, item: materialItem(resource) });
        if (boss)
            loot.push({ x, y: y + 14, item: materialItem('supreme') });
    }
    function recalc() {
        GT = { hp: 0, ms: 0, as: 0, reach: 0, crit: 0, critPower: 0, pspd: 0, edmg: { fuego: 0, agua: 0, tierra: 0, aire: 0 }, res: { fuego: 0, agua: 0, tierra: 0, aire: 0 } };
        for (const it of Object.values(equip)) {
            if (!it)
                continue;
            for (const k in it.st) {
                if (k === 'edmg' || k === 'res')
                    for (const e in it.st[k])
                        GT[k][e] += it.st[k][e];
                else
                    GT[k] += it.st[k];
            }
        }
        for (const e in GT.res)
            GT.res[e] = Math.min(.75, GT.res[e]); // tope de resistencia 75%
        player.maxHp = 100 + 8 * (level - 1) + GT.hp;
        player.hp = Math.min(player.hp, player.maxHp);
    }
    const pct = b => (b >= 0 ? '+' : '') + Math.round(b * 100) + '%';
    function stats() {
        const w = WEAPONS[wpn], b = { as: GT.as, reach: GT.reach, pspd: GT.pspd };
        return { dmg: weaponBaseDamage(wpn, equip.arma.tier), as: w.as * (1 + b.as), crit: Math.min(1, w.crit + GT.crit), critPower: 1.5 + GT.critPower, reach: w.reach * (1 + b.reach), pspd: (w.pspd || 0) * (1 + b.pspd), b };
    }
    const resume = () => { menu = null; close(); };
    // Pausa (Esc), independiente del inventario.
    function identityHeader() { const max = level >= MAXLVL, ratio = max ? 100 : Math.max(0, Math.min(100, xp / xpNeed(level) * 100)); return '<div class="identity"><strong>' + escHtml(characterName) + '</strong><div><span>Nivel ' + level + '</span><span>' + (max ? 'MAX' : xp + ' / ' + xpNeed(level) + ' XP') + '</span></div><div class="xp-track" role="progressbar" aria-valuenow="' + Math.round(ratio) + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + ratio + '%"></i></div></div>'; }
    const PREF_KEY = 'elementum-ui-settings-v1';
    let volume = 0.7;
    function savePrefs() { try {
        localStorage.setItem(PREF_KEY, JSON.stringify({ volume, muted, lighting: ctx.lighting, bloom: ctx.bloomEnabled, immersive: document.body.classList.contains('immersive') }));
    }
    catch { } }
    function setImmersive(on) { document.body.classList.toggle('immersive', on); savePrefs(); }
    function restorePrefs() { try {
        const p = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
        if (Number.isFinite(p.volume))
            volume = clamp(p.volume, 0, 1);
        if (typeof p.muted === 'boolean')
            muted = p.muted;
        if (typeof p.lighting === 'boolean')
            ctx.lighting = p.lighting;
        if (typeof p.bloom === 'boolean' && ctx.composer)
            ctx.bloomEnabled = p.bloom;
        document.body.classList.toggle('immersive', !!p.immersive);
    }
    catch { } }
    const CONTROL_ROWS = [['W / ↑', 'Caminar hacia arriba'], ['A / ←', 'Caminar hacia la izquierda'], ['S / ↓', 'Caminar hacia abajo'], ['D / →', 'Caminar hacia la derecha'], ['Ratón', 'Apuntar'], ['Clic izquierdo / Espacio', 'Atacar (arco: mantener y soltar)'], ['Clic derecho', 'Cancelar objetivo de hechizo'], ['Shift', 'Voltereta'], ['1, 2, 3, 4, 5', 'Lanzar hechizo de la ranura'], ['F', 'Interactuar'], ['R', 'Poción de vida'], ['I / Tab', 'Inventario'], ['K', 'Libro de hechizos'], ['U', 'Pasivas'], ['M', 'Silenciar sonido'], ['Esc', 'Cerrar / Atrás / Pausa'], ['Rueda del ratón', 'Zoom'], ['F7', 'Bloom'], ['F8', 'Iluminación'], ['F9', 'FPS'], ['T (tester)', 'Laboratorio']];
    function settingsMenu(tab = 'controls') {
        menu = 'settings';
        const tabs = [['controls', 'Controles'], ['graphics', 'Gráficos'], ['audio', 'Sonido'], ['profile', 'Personaje']].map(([id, label]) => '<button data-setting="' + id + '" ' + (tab === id ? 'class="active" aria-current="true"' : '') + '>' + label + '</button>').join('');
        let body = tab === 'controls' ? '<div class="control-list">' + CONTROL_ROWS.map(([k, v]) => '<div><kbd>' + k + '</kbd><span>' + v + '</span></div>').join('') + '</div>' : tab === 'graphics' ? '<div class="settings-fields"><label>Modo de pantalla<select id="display-mode"><option value="window">Ventana</option><option value="immersive">Pantalla completa (ventana del navegador)</option></select></label><label><input id="setting-light" type="checkbox" ' + (ctx.lighting ? 'checked' : '') + '> Iluminación dinámica</label><label><input id="setting-bloom" type="checkbox" ' + (ctx.bloomEnabled ? 'checked' : '') + ' ' + (!ctx.composer ? 'disabled' : '') + '> Bloom HDR</label><label><input id="setting-fps" type="checkbox" ' + (ctx.showStats ? 'checked' : '') + '> Mostrar FPS</label><button id="native-fullscreen">Pantalla completa nativa</button><p>El navegador puede salir del modo nativo al pulsar Esc. El modo de ventana completa conserva Esc para los menús.</p></div>' : tab === 'audio' ? '<div class="settings-fields"><label>Volumen de efectos <output id="vol-label">' + Math.round(volume * 100) + '%</output><input id="setting-volume" type="range" min="0" max="100" value="' + Math.round(volume * 100) + '"></label><label><input type="checkbox" id="setting-mute" ' + (muted ? 'checked' : '') + '> Silenciar</label><button id="sound-test">Probar sonido</button></div>' : '<div class="settings-fields"><label>Nombre del personaje<input id="character-name" maxlength="24" value="' + escHtml(characterName) + '"></label><button id="save-name">Guardar nombre</button><p>Alias del personaje guardado con tu progreso. Las invitaciones todavía funcionan por código privado.</p><p id="name-status" role="status"></p></div>';
        modal('Ajustes', '', [{ l: 'Volver a pausa', f: pauseMenu }], '<div class="rpg-tabs">' + tabs + '</div>' + body);
        $('info').onclick = e => { const c = e.target.closest('[data-setting]'); if (c)
            settingsMenu(c.dataset.setting); };
        if (tab === 'graphics') {
            $('display-mode').value = document.body.classList.contains('immersive') ? 'immersive' : 'window';
            $('display-mode').onchange = e => { setImmersive(e.target.value === 'immersive'); if (e.target.value === 'window' && document.fullscreenElement)
                document.exitFullscreen().catch(() => { }); };
            $('setting-light').onchange = e => { ctx.lighting = e.target.checked; savePrefs(); };
            $('setting-bloom').onchange = e => { ctx.bloomEnabled = e.target.checked; savePrefs(); };
            $('setting-fps').onchange = () => ctx.toggleStats();
            $('native-fullscreen').onclick = () => { const p = document.fullscreenElement ? document.exitFullscreen() : $('game-wrap').requestFullscreen(); p?.catch(() => note('Pantalla completa no disponible')); };
        }
        if (tab === 'audio') {
            $('setting-volume').oninput = e => { volume = Number(e.target.value) / 100; $('vol-label').textContent = e.target.value + '%'; savePrefs(); };
            $('setting-mute').onchange = e => { muted = e.target.checked; savePrefs(); };
            $('sound-test').onclick = () => sfx('pick');
        }
        if (tab === 'profile')
            $('save-name').onclick = () => { if (zone === 'dungeon' || coopMode) {
                $('name-status').textContent = 'Cambiá el alias en una zona segura individual.';
                return;
            } const name = $('character-name').value.trim().replace(/\s+/g, ' '); if (name.length < 2 || name.length > 24 || !/^[\p{L}\p{N} _-]+$/u.test(name)) {
                $('name-status').textContent = 'Usá de 2 a 24 letras, números, espacios o guiones.';
                return;
            } characterName = name; if (guestMode)
                saveGuest();
            else if (cloudReady)
                saveSafe(); $('name-status').textContent = 'Nombre actualizado.'; };
    }
    function pauseMenu() {
        menu = 'pause';
        Object.keys(keys).forEach(k => keys[k] = false); // evita teclas "pegadas" al reanudar
        if (labMode) {
            modal('Pausa del laboratorio', '', [{ l: 'Reanudar', f: resume }, { l: 'Laboratorio de hechizos', f: labMenu }, { l: 'Ajustes', f: () => settingsMenu() }]);
            return;
        }
        if (guestMode) {
            modal('Pausa', zone === 'dungeon' ? 'Salir descarta esta expedición y conserva el último guardado local.' : 'Modo invitado · guardado local en este navegador.', [{ l: 'Reanudar', f: resume }, { l: 'Ajustes', f: () => settingsMenu() }, { l: 'Volver al menú de acceso', f: leaveGuest }]);
            return;
        }
        if (coopMode) {
            modal('Pausa', 'Cooperativo experimental: recompensas temporales. Salir devuelve tu personaje al último guardado individual.', [{ l: 'Reanudar', f: resume }, { l: 'Ajustes', f: () => settingsMenu() }, { l: 'Salir de la prueba cooperativa', f: () => { stopCoop(); resume(); } }]);
            return;
        }
        modal('Pausa', zone === 'dungeon' ? 'Cerrar sesión descarta la expedición actual y recupera el último guardado seguro.' : 'Tu progreso se guarda en la nube.', [
            { l: 'Reanudar', f: resume }, { l: 'Ajustes', f: () => settingsMenu() }, ...(zone !== 'dungeon' ? [{ l: 'Grupo privado (beta)', f: () => openParty() }] : []), { l: 'Guardar y cerrar sesión', f: () => leaveAccount() }
        ]);
    }
    // ---- Inventario (Tab / I): [muñeco de equipo | características y elementos] y debajo la mochila.
    const DOLL = [['arma', 'torso', 'pantalones', 'botas']];
    const SLOT_N = { arma: 'Arma', torso: 'Torso', pantalones: 'Pantalones', botas: 'Botas' };
    const itTxt = it => it.slot === 'scroll' ? scrollInfo(it.spell, it.tier) : Object.entries(it.st).flatMap(([k, v]) => (k === 'edmg' || k === 'res')
        ? Object.entries(v).map(([e, x]) => (k === 'edmg' ? 'Daño de ' : 'Resist. a ') + ELEMS[e].n + ' +' + Math.round(x * 100) + '%')
        : [k === 'hp' ? 'Vida +' + v : STAT_LBL[k] + ' +' + Math.round(v * 100) + '%']).join('\n')
        + (it.type ? '\n' + (it.type === 'escudo' ? 'Escudo (1 mano)' : WEAPONS[it.type].hands + ' mano(s)') : '');
    // Iconos pixel art originales, cada celda de la matriz es un píxel.
    const PIXPAL = { k: '#292630', s: '#6b7789', g: '#abbac5', w: '#e9eef0', b: '#795038', h: '#bc8852', y: '#edc06a', p: '#f3d9a1', r: '#b8533e', o: '#ed842f', v: '#638c68', c: '#88c5d9', d: '#39465c' };
    // Sprites originales de 24x24 inspirados en la referencia: contorno, sombra y brillo.
    const PIX_SIZE = 24, ART = {};
    function itemSprite(key) {
        if (ART[key])
            return ART[key];
        if (Object.hasOwn(MATERIALS, key))
            return ART[key] = materialSprite(key);
        const a = Array.from({ length: 24 }, () => Array(24).fill(null));
        const set = (x, y, c) => { if (x >= 0 && x < 24 && y >= 0 && y < 24)
            a[y][x] = c; };
        const R = (x, y, w, h, c) => { for (let j = y; j < y + h; j++)
            for (let i = x; i < x + w; i++)
                set(i, j, c); };
        const P = (pts, c) => { for (let y = 0; y < 24; y++)
            for (let x = 0; x < 24; x++) {
                let inP = false;
                for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
                    const [xi, yi] = pts[i], [xj, yj] = pts[j];
                    if ((yi > y + .5) !== (yj > y + .5) && x + .5 < (xj - xi) * (y + .5 - yi) / (yj - yi) + xi)
                        inP = !inP;
                }
                if (inP)
                    set(x, y, c);
            } };
        const L = (x, y, xx, yy, c, w = 1) => { const n = Math.max(Math.abs(xx - x), Math.abs(yy - y), 1); for (let i = 0; i <= n; i++) {
            const u = Math.round(x + (xx - x) * i / n), v = Math.round(y + (yy - y) * i / n);
            R(u - Math.floor(w / 2), v - Math.floor(w / 2), w, w, c);
        } };
        const E = (x, y, rx, ry, c) => { for (let j = 0; j < 24; j++)
            for (let i = 0; i < 24; i++)
                if (((i - x) / rx) ** 2 + ((j - y) / ry) ** 2 <= 1)
                    set(i, j, c); };
        const K = '#171127', S = '#655180', M = '#9b9bd4', H = '#e5f4ff', B = '#563051', W = '#b87165', G = '#ffba59', Y = '#fff0a0', D = '#383050';
        const shaft = (x, y, xx, yy) => { L(x, y, xx, yy, K, 5); L(x, y, xx, yy, B, 3); L(x, y - 1, xx, yy - 1, W, 1); };
        if (key === 'espada' || key === 'espada_corta') {
            const long = key === 'espada', x = long ? 22 : 19, y = long ? 1 : 4, z = long ? 5 : 7;
            shaft(3, 21, z + 2, 18 - z / 2 | 0);
            P([[z, 15], [x - 3, y], [x, y], [x, y + 4], [z + 4, 19]], K);
            P([[z + 2, 15], [x - 3, y + 1], [x - 1, y + 1], [x - 1, y + 3], [z + 4, 17]], S);
            L(z + 2, 15, x - 3, y + 2, H, 1);
            L(z + 4, 16, x - 2, y + 3, M, 1);
            L(z + 3, 15, x - 3, y + 2, long ? '#46e6ef' : '#c8a9ff', 1);
            R(z + 2, 16, 2, 2, G);
            L(z - 2, 14, z + 5, 21, K, 4);
            L(z - 2, 14, z + 5, 21, long ? M : W, 2);
            R(2, 20, 3, 3, S);
            R(2, 20, 1, 1, H);
        }
        else if (key === 'lanza') {
            shaft(2, 22, 18, 6);
            P([[15, 3], [22, 1], [23, 2], [21, 9], [18, 10], [14, 7]], K);
            P([[16, 4], [22, 2], [21, 7], [18, 9], [16, 7]], S);
            L(17, 5, 21, 3, H, 1);
            R(18, 6, 2, 2, '#41e8ef');
            R(14, 9, 2, 2, G);
        }
        else if (key === 'martillo') {
            shaft(3, 21, 16, 8);
            P([[9, 2], [14, 1], [23, 10], [21, 15], [17, 17], [7, 7]], K);
            P([[10, 3], [14, 3], [21, 10], [20, 14], [17, 15], [9, 7]], S);
            L(11, 3, 8, 7, M, 2);
            L(21, 10, 17, 14, M, 2);
            R(12, 6, 3, 3, D);
            R(13, 7, 2, 2, '#bd5bff');
            R(11, 4, 1, 1, '#eed0ff');
            R(18, 12, 2, 2, G);
        }
        else if (key === 'baston' || key === 'varita') {
            const staff = key === 'baston';
            shaft(staff ? 2 : 6, staff ? 22 : 19, staff ? 18 : 16, staff ? 5 : 9);
            const x = staff ? 19 : 17, y = staff ? 4 : 7;
            E(x, y, staff ? 4 : 3, staff ? 4 : 3, K);
            E(x, y, staff ? 3 : 2, staff ? 3 : 2, staff ? '#23d6c6' : '#f13f6e');
            R(x - 2, y - 2, 2, 2, staff ? '#d5fff8' : '#ffe6b0');
            if (!staff) {
                R(12, 4, 2, 2, '#44c4bd');
                R(21, 8, 2, 2, '#e76c58');
                R(18, 2, 1, 2, '#44c4bd');
            }
        }
        else if (key === 'arco') {
            const pts = [[3, 21], [8, 20], [13, 17], [17, 12], [19, 7], [20, 2]];
            for (let i = 1; i < pts.length; i++)
                L(...pts[i - 1], ...pts[i], K, 5);
            for (let i = 1; i < pts.length; i++)
                L(...pts[i - 1], ...pts[i], W, 3);
            L(3, 21, 20, 2, K);
            L(4, 20, 19, 3, '#d7cbb0');
            L(13, 17, 16, 14, B, 3);
            L(8, 19, 15, 14, '#4ce6ae', 1);
            R(2, 20, 3, 2, G);
            R(19, 1, 3, 3, G);
        }
        else if (key === 'mano2') {
            E(12, 12, 10, 11, K);
            E(12, 12, 9, 10, S);
            E(12, 12, 7, 8, B);
            for (let x = 6; x < 19; x += 3)
                R(x, 5, 2, 14, W);
            E(12, 12, 3, 3, K);
            E(12, 12, 2, 2, M);
            R(10, 10, 2, 1, H);
            R(6, 4, 5, 1, M);
        }
        else if (key === 'casco') {
            P([[5, 9], [8, 5], [16, 5], [19, 9], [20, 21], [14, 21], [14, 15], [10, 15], [10, 21], [4, 21]], K);
            P([[6, 9], [8, 6], [16, 6], [18, 9], [19, 20], [15, 20], [15, 14], [9, 14], [9, 20], [5, 20]], S);
            R(7, 8, 3, 5, M);
            R(11, 6, 2, 7, H);
            R(6, 13, 12, 2, K);
            P([[6, 5], [7, 2], [12, 0], [17, 2], [18, 5], [15, 5], [12, 3], [9, 5]], '#8f2d34');
            R(10, 1, 4, 2, '#d34b42');
        }
        else if (key === 'torso') {
            P([[2, 5], [6, 2], [10, 4], [14, 4], [18, 2], [22, 5], [23, 10], [18, 12], [18, 21], [6, 21], [6, 12], [1, 10]], K);
            P([[3, 5], [6, 3], [10, 5], [14, 5], [18, 3], [21, 5], [22, 9], [17, 11], [17, 20], [7, 20], [7, 11], [2, 9]], S);
            R(8, 7, 8, 10, M);
            R(11, 6, 2, 12, H);
            R(4, 5, 3, 4, H);
            R(17, 5, 3, 4, M);
            R(8, 18, 8, 2, D);
        }
        else if (key === 'pantalones') {
            R(5, 2, 14, 20, K);
            R(6, 3, 12, 18, B);
            R(6, 5, 12, 8, S);
            R(7, 6, 3, 6, M);
            R(14, 6, 3, 6, M);
            R(11, 12, 2, 10, K);
            R(9, 17, 2, 4, W);
            R(13, 17, 2, 4, W);
            R(6, 3, 12, 2, W);
            R(10, 3, 4, 2, G);
        }
        else if (key === 'botas') {
            for (const [x, y] of [[3, 3], [11, 7]]) {
                P([[x + 2, y], [x + 10, y], [x + 10, y + 10], [x + 12, y + 13], [x + 12, y + 16], [x, y + 16], [x, y + 12], [x + 2, y + 9]], K);
                R(x + 3, y + 1, 6, 11, D);
                R(x + 3, y + 2, 6, 3, S);
                R(x + 1, y + 12, 10, 3, S);
                R(x + 2, y + 12, 4, 1, M);
                R(x + 1, y + 15, 10, 1, B);
            }
        }
        else if (key === 'guantes') {
            for (const x of [3, 13]) {
                P([[x, 9], [x + 2, 9], [x + 2, 3], [x + 4, 3], [x + 4, 1], [x + 6, 1], [x + 6, 3], [x + 8, 3], [x + 8, 12], [x + 7, 15], [x + 7, 21], [x + 1, 21], [x + 1, 15], [x, 13]], K);
                R(x + 2, 8, 5, 7, B);
                R(x + 2, 16, 4, 4, W);
                R(x + 3, 4, 1, 5, W);
                R(x + 5, 3, 1, 6, W);
                R(x + 7, 5, 1, 5, W);
            }
        }
        else if (key === 'anillo1' || key === 'amuleto') {
            const ring = key === 'anillo1', yy = ring ? 14 : 8;
            E(12, yy, ring ? 7 : 9, ring ? 7 : 6, K);
            E(12, yy, ring ? 6 : 8, ring ? 6 : 5, G);
            E(12, yy, ring ? 4 : 6, ring ? 4 : 3, null);
            if (ring) {
                E(12, 5, 5, 4, K);
                E(12, 5, 4, 3, '#328ebf');
                R(10, 3, 3, 2, '#a4f6ff');
                R(13, 5, 2, 1, H);
            }
            else {
                E(12, 18, 5, 5, K);
                E(12, 18, 4, 4, Y);
                E(12, 18, 2, 2, '#c64442');
                R(11, 16, 2, 1, '#ffb276');
            }
        }
        else if (key === 'potion') {
            R(9, 2, 6, 5, B);
            R(8, 7, 8, 2, K);
            P([[8, 8], [16, 8], [20, 15], [19, 21], [5, 21], [4, 15]], K);
            P([[9, 9], [15, 9], [18, 15], [17, 20], [7, 20], [6, 15]], '#ba434d');
            R(8, 12, 3, 6, '#ed8c92');
            R(10, 9, 4, 2, '#d7c8b0');
        }
        else if (typeof key === 'string' && key.startsWith('scroll')) {
            const element = key.split('_')[1] || 'fuego', col = { fuego: '#ce4540', aire: '#58bb63', agua: '#459bde', tierra: '#8d6242' }[element];
            P([[3, 15], [15, 3], [20, 3], [23, 7], [9, 21], [4, 21], [1, 18]], K);
            P([[4, 15], [16, 4], [20, 4], [22, 7], [8, 20], [4, 20], [2, 18]], '#e5ba79');
            L(5, 15, 17, 4, '#ffe0a2', 2);
            L(3, 18, 7, 20, '#9b704b', 2);
            R(4, 16, 2, 3, '#805b43');
            L(10, 10, 15, 15, K, 5);
            L(10, 10, 15, 15, col, 3);
            L(14, 14, 17, 20, col, 3);
            L(15, 14, 20, 16, col, 2);
        }
        else if (key === 'fireball') {
            for (let j = 0; j < FIRE_PIX.length; j++)
                for (let i = 0; i < FIRE_PIX[j].length; i++) {
                    const c = FIRE_COL[FIRE_PIX[j][i]];
                    if (c)
                        R(1 + i * 2, 3 + j * 2, 2, 2, c);
                }
        }
        else if (Object.hasOwn(SPELLS, key)) {
            const sp = SPELLS[key], col = ELEMS[sp.element].c;
            E(12, 12, 11, 11, K);
            E(12, 12, 10, 10, '#29343b');
            if (['projectile', 'pierce', 'fan'].includes(sp.kind)) {
                for (let j = 0; j < (sp.kind === 'fan' ? 3 : 1); j++) {
                    const y = sp.kind === 'fan' ? 5 + j * 6 : 12;
                    L(3, y + 4, 19, y - 3, col, 3);
                    P([[17, y - 6], [22, y - 4], [19, y + 1]], '#e9eedb');
                }
            }
            else if (sp.kind === 'shield' || sp.kind === 'wall') {
                P([[5, 5], [19, 5], [20, 12], [12, 21], [4, 12]], col);
                P([[8, 8], [16, 8], [16, 13], [12, 17], [8, 13]], '#e5ddc8');
                if (sp.kind === 'wall')
                    for (let j = 7; j < 20; j += 5)
                        L(5, j, 19, j, K);
            }
            else if (sp.kind === 'heal') {
                R(10, 4, 4, 16, col);
                R(4, 10, 16, 4, col);
                R(11, 7, 2, 10, '#f1ffff');
            }
            else if (sp.kind === 'vortex' || sp.kind === 'circle' || sp.kind === 'ground') {
                for (let j = 0; j < 3; j++) {
                    const rr = 9 - j * 3;
                    for (let i = 0; i < 22; i++) {
                        const t = i / 22 * Math.PI * 1.7 + j;
                        R(12 + Math.round(Math.cos(t) * rr), 12 + Math.round(Math.sin(t) * rr), 2, 2, col);
                    }
                }
            }
            else {
                L(4, 19, 19, 5, col, 5);
                L(5, 17, 20, 3, '#e7eadc', 1);
                R(3, 18, 4, 3, col);
            }
        }
        ART[key] = a;
        return a;
    }
    function pixelIcon(key, size = 40) { const a = itemSprite(key); let cells = ''; for (let j = 0; j < 24; j++) {
        for (let i = 0; i < 24;) {
            const c = a[j][i];
            if (!c) {
                i++;
                continue;
            }
            let k = i + 1;
            while (k < 24 && a[j][k] === c)
                k++;
            cells += '<rect x="' + i + '" y="' + j + '" width="' + (k - i) + '" height="1" fill="' + c + '"/>';
            i = k;
        }
    } return '<svg aria-hidden="true" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" shape-rendering="crispEdges" style="flex:none">' + cells + '</svg>'; }
    const slotIcon = (slot, type) => pixelIcon(slot === 'material' ? type : slot === 'arma' ? (type || 'espada_corta') : slot === 'anillo2' ? 'anillo1' : slot);
    const itemIcon = it => it.potion ? pixelIcon('potion') : it.slot === 'scroll' ? pixelIcon('scroll_' + SPELLS[it.spell].element) : slotIcon(it.slot, it.type);
    const STAT_ART = { level: ['★', '#e7bd72'], hp: ['♥', '#f08683'], mana: ['✦', '#7aa8f4'], dmg: ['⚔', '#efc48b'], as: ['»', '#e4c080'], crit: ['✹', '#f3ac6f'], reach: ['↔', '#92cddd'], pspd: ['➜', '#b1c6e8'], ms: ['➤', '#9bdaae'], edmg: ['✧', '#e7bd72'], res: ['⛨', '#a9b5d3'], cd: ['◷', '#b5c5df'], type: ['◈', '#c3b9a2'] };
    const statMark = (k, c) => { const v = STAT_ART[k] || STAT_ART.type; return '<i class="statglyph" aria-hidden="true" style="color:' + (c || v[1]) + '">' + v[0] + '</i>'; };
    const statColor = k => (STAT_ART[k] || STAT_ART.type)[1];
    let tips = new Map(), tipId = 0;
    function hideTip() { const t = $('item-tip'); if (t)
        t.hidden = true; }
    const escHtml = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    function tipHeader(icon, name, meta, c) { return '<div class="tiphead">' + icon + '<div><strong style="font-size:14px;color:' + c + '">' + escHtml(name) + '</strong><div class="tipmeta">' + escHtml(meta) + '</div></div></div>'; }
    function tipRow(k, n, v, c) { c = c || statColor(k); return '<div class="tiprow"><span style="color:' + c + '">' + statMark(k, c) + escHtml(n) + '</span><b>' + escHtml(v) + '</b></div>'; }
    const SPELL_FIELDS = { damage: 'Daño base', range: 'Alcance (px)', radius: 'Radio / ancho (px)', speed: 'Velocidad (px/s)', mana: 'Maná', cd: 'Enfriamiento (s)', duration: 'Duración (s)', tick: 'Intervalo de pulso (s)', burn: 'Quemadura (s)', burnDps: 'Quemadura / s', slow: 'Ralentización (s)', slowFactor: 'Factor ralentización', stun: 'Inmovilización (s)', push: 'Empuje (px)', pull: 'Atracción (px/s)', shield: 'Escudo', shieldTime: 'Duración escudo (s)', heal: 'Curación total', weaken: 'Debilidad (s)', weakenFactor: 'Daño recibido adicional', field: 'Área residual (s)', fieldDamage: 'Daño área residual', chain: 'Explosión en cadena', arc: 'Ángulo (rad)', count: 'Cantidad de flechas', pierce: 'Objetivos por flecha', frozenBonus: 'Daño extra en ralentizados', moveBoost: 'Aumento velocidad (factor)', moveTime: 'Duración velocidad (s)', thorns: 'Reflejo de daño' };
    function spellTip(id, rank = 1, scroll = false) {
        rank = 1;
        const a = spellSpec(id, rank), rarity = RARITY.comun, c = ELEMS[a.element].c, scale = scroll ? 1 : spellScale(a);
        const values = Object.entries(SPELL_FIELDS).filter(([k]) => !['mana', 'cd', 'range'].includes(k) && a[k] > 0 && !(k === 'tick' && !a.duration && !a.field) && !(k === 'count' && a.kind !== 'fan') && !(k === 'pierce' && !['fan', 'pierce'].includes(a.kind))).map(([k, label]) => tipRow(k === 'damage' ? 'dmg' : k === 'heal' || k === 'shield' ? 'hp' : 'type', label, Math.round(a[k] * (['damage', 'heal', 'shield', 'burnDps', 'fieldDamage'].includes(k) ? scale : 1) * 100) / 100, c));
        const improvements = a.up.slice(0, rank - 1).map((u, i) => RARITY[RANKS[i + 1]].n + ': ' + Object.entries(u).map(([k, v]) => (SPELL_FIELDS[k] || k) + ' ' + v).join(', '));
        return tipHeader(pixelIcon(id), scroll ? 'Pergamino: ' + a.n : a.n, rarity.n + ' · Tier ' + rank, rarity.c) + '<div class="tipbody">' + tipRow('mana', 'Maná', a.mana) + tipRow('reach', 'Alcance', a.range + ' px') + tipRow('cd', 'Enfriamiento', a.cd + ' s') + tipRow('edmg', 'Elemento', ELEMS[a.element].n, c) + tipRow('type', 'Armas', spellWeapons(a)) + '</div><div class="tipsection">Efectos</div><div class="tipbody">' + values.join('') + '</div><div class="tipdesc">' + escHtml(a.desc) + (improvements.length ? '<br>' + improvements.map(escHtml).join('<br>') : '') + '<br>' + escHtml(scroll ? 'Aprendelo con el elementalista.' : spellReason(id) || 'Solo en mazmorra.') + '</div>';
    }
    function tipHtml(it) {
        if (it.shopPrice != null) {
            const item = { ...it };
            delete item.shopPrice;
            return tipHtml(item) + '<div class="tipdesc">' + escHtml(it.shopAction) + ' · ' + it.shopPrice + ' oro</div>';
        }
        if (it.spellTip)
            return spellTip(it.spell, it.tier, false);
        if (it.slot === 'scroll')
            return spellTip(it.spell, it.tier, true) + (it.run ? '<div class="tipdesc">⚑ Se pierde al morir.</div>' : '');
        if (it.slot === 'material')
            return tipHeader(itemIcon(it), it.name, 'Material común', RARITY.comun.c) + '<div class="tipdesc">' + escHtml(MATERIALS[it.type].description) + (it.run ? ' Se pierde al morir.' : '') + '</div>';
        const rarity = RARITY[it.rarity], w = WEAPONS[it.type];
        let base = [], bonus = [];
        if (w) {
            const damage = weaponBaseDamage(it.type, it.tier), elements = Object.keys(it.st.edmg ?? {});
            if (!elements.length)
                base.push(tipRow('dmg', 'Daño base', damage.toFixed(1)));
            else
                elements.forEach((element, index) => base.push(tipRow('dmg', 'Daño de ' + ELEMS[element].n, (damage * (elements.length === 1 ? 1 : index === 0 ? .75 : .25) * (1 + it.st.edmg[element])).toFixed(1), ELEMS[element].c)));
            base.push(tipRow('reach', 'Alcance', w.reach), tipRow('as', 'Ataques/s', (w.as * (1 + (it.st.as ?? 0))).toFixed(2)));
        }
        for (const [k, v] of Object.entries(it.st || {})) {
            if (k === 'edmg' || k === 'res') {
                for (const [e, n] of Object.entries(v))
                    bonus.push(tipRow(k, (k === 'edmg' ? 'Daño de ' : 'Resist. a ') + ELEMS[e].n, pct(n), ELEMS[e].c));
            }
            else
                bonus.push(tipRow(k, k === 'hp' ? 'Vitalidad' : STAT_LBL[k] || k, k === 'hp' ? '+' + v : pct(v)));
        }
        if (it.potion)
            base.push(tipRow('hp', 'Curación', '40 PV'));
        return tipHeader(itemIcon(it) || pixelIcon('scroll'), it.name, rarity.n + ' · Tier ' + it.tier + ' · ' + (['anillo1', 'anillo2'].includes(it.slot) ? 'Anillo · ambas ranuras' : SLOT_N[it.slot] || 'Consumible'), rarity.c) + (base.length ? '<div class="tipbody">' + base.join('') + '</div>' : '') + '<div class="tipsection">Características</div><div class="tipbody">' + (bonus.join('') || '<span style="color:#a7afba">Sin bonificaciones adicionales</span>') + '</div>' + (it.run ? '<div class="tipdesc">⚑ Obtenido en esta expedición. Se pierde al morir.</div>' : '');
    }
    function tipRegister(it) { const id = ++tipId; tips.set(id, it); return id; }
    function placeTip(html, x, y) { const t = $('item-tip'); if (t.innerHTML !== html)
        t.innerHTML = html; t.hidden = false; const vw = window.innerWidth || W, vh = window.innerHeight || H; t.style.left = Math.max(4, Math.min(x + 15, vw - t.offsetWidth - 8)) + 'px'; t.style.top = Math.max(4, Math.min(y + 15, vh - t.offsetHeight - 8)) + 'px'; }
    function tipCell(it, act, empty, iconsOnly = false) {
        if (!it)
            return '<div class="cell empty" aria-label="' + escHtml(empty || 'Vacío') + '">' + (iconsOnly ? slotIcon(act.split(':')[1]) : empty || '') + '</div>';
        const id = tipRegister(it);
        return '<div class="cell' + (it.run ? ' run' : '') + '" tabindex="0" data-a="' + act + '" data-tip="' + id + '" aria-label="' + escHtml(it.name) + '" style="border-color:' + RARITY[it.slot === 'scroll' ? 'comun' : it.rarity].c + ';color:' + RARITY[it.slot === 'scroll' ? 'comun' : it.rarity].c + '">' + itemIcon(it) + '</div>';
    }
    function bindTips() { const info = $('info'); const show = e => { const cell = e.target.closest('[data-tip]'); if (!cell) {
        hideTip();
        return;
    } const it = tips.get(Number(cell.dataset.tip)); if (!it)
        return; const b = cell.getBoundingClientRect(); placeTip(tipHtml(it), e.clientX ?? b.right, e.clientY ?? b.top); }; info.onpointermove = show; info.onpointerleave = hideTip; info.onfocusin = show; info.onfocusout = hideTip; }
    const navHead = () => '<div class="uihead"><button data-a="nav:inv" aria-label="Inventario">▦</button><button data-a="nav:book" aria-label="Libro de hechizos y pasivas">📖</button><button data-a="nav:close" aria-label="Cerrar">×</button></div>';
    const spellTabs = active => '<div class="uitabs"><button data-a="nav:book" class="' + (active === 'book' ? 'active' : '') + '">Hechizos</button><button data-a="nav:pas" class="' + (active === 'pas' ? 'active' : '') + '">Pasivas</button></div>';
    function nav(v) { if (v === 'inv')
        invMenu();
    else if (v === 'book')
        bookMenu();
    else if (v === 'pas')
        passMenu();
    else
        resume(); }
    const cellH = (it, act, empty, price) => it
        ? '<div class="cell' + (it.run ? ' run' : '') + '" data-a="' + act + '" data-tip="' + tipRegister(price != null ? { ...it, shopPrice: price, shopAction: act.startsWith('buy:') ? 'Comprar' : 'Vender' } : it) + '" tabindex="0" aria-label="' + escHtml(it.name) + '" style="border-color:' + RARITY[it.slot === 'scroll' ? 'comun' : it.rarity].c + ';color:' + RARITY[it.slot === 'scroll' ? 'comun' : it.rarity].c + '">' + itemIcon(it) + '</div>'
        : '<div class="cell empty" aria-label="' + escHtml(empty || 'Vacío') + '">' + (empty ? '📜' : '') + '</div>';
    function equipFrom(i) {
        const it = bag[i];
        if (!it)
            return;
        if (it.slot === 'material')
            return note('Este material se guarda en la mochila.');
        if (it.slot === 'scroll')
            return note('Aprendé el pergamino con el elementalista');
        const slot = equipSlotFor(it, selectedEquipSlot);
        if (!slot)
            return;
        const old = equip[slot];
        equip[slot] = it;
        if (old)
            bag[i] = old;
        else
            bag.splice(i, 1);
        selectedEquipSlot = null;
        if (it.slot === 'arma') {
            cancelAttack();
            wpn = it.type;
        }
        recalc();
    }
    // Subir un elemento (máx. 2 elementos distintos, nivel 1-10). Se usa desde el menú de pasivas.
    function elUp(v) { if (pts() > 0 && el[v] < 10 && (el[v] > 0 || !elems[1])) {
        if (el[v] === 0)
            elems[elems[0] ? 1 : 0] = v;
        el[v]++;
    } }
    function invAct(a) {
        const [t, v] = a.split(':');
        if (t === 'eq') {
            if (v !== 'arma' && equip[v] && bag.length < BAG_MAX) {
                bag.push(equip[v]);
                equip[v] = null;
                recalc();
            }
        }
        else if (t === 'bag')
            equipFrom(+v);
        else if (t === 'pot' && potions > 0 && player.hp < player.maxHp) {
            potions--;
            heal(40);
        }
        invMenu();
    }
    let selectedEquipSlot = null, dragItem = null, invBagCount = -1, invPotionCount = -1, invRefreshAt = 0;
    function hideDropMenu() { const d = $('drop-menu'); if (d)
        d.hidden = true; }
    function dropObject(it) {
        if (coopMode) {
            note('Descarte manual desactivado durante la prueba cooperativa.');
            return false;
        }
        if (zone !== 'dungeon' || menu !== 'inv' || !it)
            return false;
        const i = bag.indexOf(it);
        if (i < 0)
            return false;
        bag.splice(i, 1);
        const x = clamp(player.x + player.faceX * 32, 76, W - 76), y = clamp(player.y + player.faceY * 32, 91, H - 71);
        loot.push({ x, y, item: it, dropped: true, armed: false });
        hideDropMenu();
        invMenu();
        note('Objeto dejado: ' + it.name);
        return true;
    }
    function bindDrop() {
        const info = $('info'), overlay = $('overlay');
        info.oncontextmenu = e => { const cell = e.target.closest('[data-a^="bag:"]'); if (!cell || zone !== 'dungeon' || menu !== 'inv')
            return; const it = bag[Number(cell.dataset.a.split(':')[1])]; if (!it)
            return; e.preventDefault(); hideTip(); const d = $('drop-menu'); d.innerHTML = ''; const b = document.createElement('button'); b.textContent = 'Tirar al suelo'; b.onclick = () => dropObject(it); d.appendChild(b); d.hidden = false; d.style.left = Math.max(4, Math.min(e.clientX, (window.innerWidth || W) - 140)) + 'px'; d.style.top = Math.max(4, Math.min(e.clientY, (window.innerHeight || H) - 45)) + 'px'; };
        if (zone === 'dungeon') {
            for (const cell of info.querySelectorAll('[data-a^="bag:"]'))
                cell.draggable = true;
        }
        info.ondragstart = e => { const c = e.target.closest('[data-a^="bag:"]'); if (zone !== 'dungeon' || !c)
            return; dragItem = bag[Number(c.dataset.a.split(':')[1])] || null; if (dragItem && e.dataTransfer) {
            e.dataTransfer.setData('text/plain', 'elementum-item');
            e.dataTransfer.effectAllowed = 'move';
            hideTip();
        } };
        overlay.ondragover = e => { if (menu === 'inv' && dragItem && (e.target.closest('#drop-zone') || !e.target.closest('#mdl'))) {
            e.preventDefault();
            if (e.dataTransfer)
                e.dataTransfer.dropEffect = 'move';
        } };
        overlay.ondrop = e => { if (menu === 'inv' && dragItem && (e.target.closest('#drop-zone') || !e.target.closest('#mdl'))) {
            e.preventDefault();
            const it = dragItem;
            dragItem = null;
            dropObject(it);
        } };
        info.ondragend = () => { dragItem = null; };
    }
    function invMenu() {
        menu = 'inv';
        invBagCount = bag.length;
        invPotionCount = potions;
        tips.clear();
        const S = stats();
        const row = (k, a, b, c) => { c = c || statColor(k); return '<div style="color:' + c + '"><span>' + statMark(k, c) + a + '</span><b>' + b + '</b></div>'; };
        const doll = DOLL.flat().map(k => { if (!k)
            return '<div></div>'; const it = equip[k], blocked = k === 'mano2' && WEAPONS[equip.arma.type].hands === 2, label = SLOT_N[k]; return '<button class="equip-slot' + (!it ? ' empty' : '') + (blocked ? ' blocked' : '') + (selectedEquipSlot === k ? ' selected' : '') + '" data-slot="' + k + '" data-a="eq:' + k + '" aria-label="' + escHtml(label + (it ? ' · ' + it.name : blocked ? ' · Bloqueada por arma a dos manos' : ' · Vacío')) + '" ' + (it ? 'data-tip="' + tipRegister(it) + '" style="border-color:' + RARITY[it.slot === 'scroll' ? 'comun' : it.rarity].c + '"' : '') + '>' + (it ? itemIcon(it) : slotIcon(k)) + '<span class="slot-label">' + escHtml(label) + '</span></button>'; }).join('');
        const life = row('hp', 'Vida máxima', player.maxHp).replace('<div', '<div class="stat-life"');
        const groups = '<div class="stat-pair"><section class="stat-group"><h4>Daños elementales</h4>' + Object.keys(ELEMS).map(k => row('edmg', ELEMS[k].n, pct(GT.edmg[k]), ELEMS[k].c)).join('') + '</section><section class="stat-group"><h4>Resistencias</h4>' + Object.keys(ELEMS).map(k => row('res', ELEMS[k].n, Math.round(GT.res[k] * 100) + '%', ELEMS[k].c)).join('') + '</section></div>';
        const general = '<section class="stat-group"><h4>Características generales</h4><div class="stat-general">' + [row('mana', 'Maná', Math.floor(player.mana) + ' / ' + player.maxMana), row('dmg', 'Daño básico', basicDamage().toFixed(1), attackElement() ? ELEMS[attackElement()].c : null), row('as', 'Vel. de ataque', pct(S.b.as)), row('crit', 'Prob. crítico', Math.round(S.crit * 100) + '%'), row('crit', 'Daño crítico', Math.round(S.critPower * 100) + '%'), row('reach', 'Alcance', pct(S.b.reach)), row('pspd', 'Vel. de proyectil', S.pspd ? pct(S.b.pspd) : '—'), row('ms', 'Vel. de movimiento', pct(player.speed / 210 * (1 + GT.ms) - 1))].join('') + '</div></section>';
        const rows = life + groups + general;
        const cells = [potions ? '<div class="cell" data-a="pot" title="Poción de vida: cura 40">🧪 ×' + potions + '</div>' : '<div class="cell empty" title="Consumibles">🧪</div>'];
        for (let i = 0; i < BAG_MAX; i++)
            cells.push(tipCell(bag[i], 'bag:' + i, ''));
        modal('Inventario', '', [], navHead() + identityHeader() + '<div class="inventory-layout"><section class="inv-section equip-section"><h3>Equipamiento</h3><div class="equip-grid">' + doll + '</div><p class="equip-status" id="equip-status">' + (selectedEquipSlot ? SLOT_N[selectedEquipSlot] + (equip[selectedEquipSlot] ? ' · ' + escHtml(equip[selectedEquipSlot].name) : ' · Vacío') : 'Seleccioná una ranura') + '</p></section><section class="inv-section"><h3>Mochila · ' + bag.length + '/' + BAG_MAX + '</h3><div class="bag cleanbag">' + cells.join('') + '</div>' + (zone === 'dungeon' ? '<div class="drop-zone" id="drop-zone">Arrastrá aquí o fuera del inventario para tirar</div>' : '') + '</section><section class="inv-section stats-section"><h3>Características</h3><div class="stats compact">' + rows + '</div></section></div>');
        bindTips();
        $('info').onclick = e => { const t = e.target.closest('[data-a]'); if (!t)
            return; const a = t.dataset.a; if (a.startsWith('nav:'))
            nav(a.split(':')[1]);
        else if (a.startsWith('eq:')) {
            selectedEquipSlot = a.split(':')[1];
            if (equip[selectedEquipSlot])
                invAct(a);
            else
                invMenu();
        }
        else
            invAct(a); };
        bindDrop();
        const info = $('info');
        const showSlot = e => { const t = e.target.closest('[data-slot]'), status = $('equip-status'); if (t && status) {
            const k = t.dataset.slot;
            status.textContent = SLOT_N[k] + (equip[k] ? ' · ' + equip[k].name : k === 'mano2' && WEAPONS[equip.arma.type].hands === 2 ? ' · Arma a dos manos' : ' · Vacío');
        } };
        info.onpointerover = showSlot;
        const prior = info.onfocusin;
        info.onfocusin = e => { showSlot(e); prior(e); };
    }
    // Menú aparte de pasivas: 3 franjas (nivel 1, 5 y 10 de cada elemento). Solo la del nivel 1 tiene efecto por ahora.
    function passMenu() {
        menu = 'pas';
        const D = Object.fromEntries(Object.keys(ELEMS).map(k => [k, 'Si es tu primer elemento: convierte ataque básico a ' + ELEMS[k].n + ' y suma +10% de daño.']));
        const ks = Object.keys(ELEMS);
        const head = ks.map(k => `<div style="color:${ELEMS[k].c};font-weight:700;text-align:center;${elems[1] && !el[k] ? 'opacity:.3' : ''}">${ELEMS[k].n} (${el[k]}/10)<br><button class="plus" data-a="el:${k}" ${pts() > 0 && el[k] < 10 && (el[k] > 0 || !elems[1]) ? '' : 'disabled'}>+</button></div>`).join('');
        const body = [1, 5, 10].flatMap(f => ks.map(k => {
            const on = f === 1 && primary() === k;
            return `<div class="cell${on ? '' : ' empty'}" style="height:auto;min-height:56px;padding:6px;${elems[1] && !el[k] ? 'opacity:.3;' : ''}${on ? 'border-color:' + ELEMS[k].c + ';color:' + ELEMS[k].c : ''}">Nv ${f}: ${f === 1 ? D[k] : 'Próximamente'}</div>`;
        })).join('');
        modal('Pasivas por elemento', `Puntos de elemento: ${pts()} · Máximo 2 elementos · El primer elemento convierte el daño básico; el segundo no lo reemplaza`, [...(TESTER ? [{ l: '[TESTER] Reset de elementos gratis', f: () => { el = { fuego: 0, agua: 0, tierra: 0, aire: 0 }; elems = [null, null]; cd = [0, 0]; passMenu(); } }] : []),], navHead() + spellTabs('pas') + `<div class="bag" style="grid-template-columns:repeat(4,1fr)">${head}${body}</div>`);
        $('info').onclick = e => { const t = e.target.closest('[data-a]'); if (t) {
            const [k, v] = t.dataset.a.split(':');
            if (k === 'nav')
                nav(v);
            else if (k === 'el') {
                elUp(v);
                passMenu();
            }
        } };
    }
    function update(dt) {
        // Transición en negro: fade-out → cambio de zona → fade-in. El juego queda congelado mientras dura.
        if (fade.dir) {
            fade.a = clamp(fade.a + fade.dir * dt * (fade.speed || 2.5), 0, 1);
            if (fade.dir > 0 && fade.a >= 1) {
                fade.cb();
                fade.dir = -1;
            }
            else if (fade.dir < 0 && fade.a <= 0)
                fade.dir = 0;
        }
        if (!running || fade.dir)
            return;
        ctx.impacts.tick(dt);
        rollCd = Math.max(0, rollCd - dt);
        elapsed += dt;
        if (zone === 'dungeon')
            updateDoors(dt);
        attackCooldown = Math.max(0, attackCooldown - dt);
        attackTimer = Math.max(0, attackTimer - dt);
        player.invuln = Math.max(0, player.invuln - dt);
        shake = Math.max(0, shake - dt * 20);
        for (const id in spellCd)
            spellCd[id] = Math.max(0, spellCd[id] - dt);
        player.mana = Math.min(player.maxMana, player.mana + (zone === 'dungeon' ? 7 : 30) * dt);
        if (player.shield > 0) {
            player.shieldT -= dt;
            if (player.shieldT <= 0) {
                player.shield = 0;
                player.thorns = 0;
            }
        }
        if (labMode && labFree)
            player.mana = player.maxMana;
        let mx = menu ? 0 : (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
        let my = menu ? 0 : (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
        const len = Math.hypot(mx, my) || 1;
        mx /= len;
        my /= len;
        if (mouse.on && !menu)
            aimAtMouse(); // apunta al mouse
        else if (mx || my) {
            player.faceX = mx;
            player.faceY = my;
        }
        const sp = player.speed * (1 + GT.ms) * (elapsed < (player.windUntil || 0) ? 1 + (player.windBoost || 0) : 1);
        if (spellMotion) {
            tickSpellMotion(dt);
        }
        else if (player.roll) {
            const r = player.roll;
            if (!r.t && zone === 'dungeon') {
                const layout = terrain();
                if (layout)
                    r.jump = jumpTarget(layout, player.x, player.y, r.x, r.y);
            }
            const step = Math.min(dt, ROLL_T - r.t);
            const dist = sp * (rollIntegral(r.t + step) - rollIntegral(r.t));
            const previous = r.t;
            r.t += step;
            if (previous < ROLL_T * (r.jump ? 1 : .62) && r.t >= ROLL_T * (r.jump ? 1 : .62))
                ctx.impacts.emit(r.jump?.tx ?? player.x, (r.jump?.ty ?? player.y) + 9, Math.atan2(-r.y, -r.x), { gradient: ['#dbceb6', '#ab9787', '#746961', '#483e42'] });
            if (r.jump) {
                const q = r.t / ROLL_T;
                player.x = r.jump.x + (r.jump.tx - r.jump.x) * q;
                player.y = r.jump.y + (r.jump.ty - r.jump.y) * q;
            }
            else
                moveP(r.x * dist, r.y * dist);
            if (r.t >= ROLL_T)
                player.roll = null;
        }
        else
            moveP(mx * sp * dt, my * sp * dt);
        near = zone === 'dungeon' ? null : HUBS[zone].npcs.find(n => n.id === 'herrero' ? Math.abs(player.x - n.interactX) < 82 && player.y >= 290 && player.y < 345 : Math.hypot(n.x - player.x, n.y - player.y) < 70) || null;
        if (!menu && !spellMotion) {
            if (zone === 'dungeon')
                tryDoors(player.roll ? player.roll.x : mx, player.roll ? player.roll.y : my);
            else
                tryHub();
        }
        if (fade.dir)
            return;
        tickAttack(dt);
        tickSpellZones(dt);
        if (!labMode && zone === 'dungeon' && curRoom().type === 'treasure' && !curRoom().rewarded && chestDistance() < 24 && bag.length < BAG_MAX)
            openRewardChest();
        for (const e of enemies) {
            e.phase += dt * 2;
            if (!coopMode || coopHost) {
                if (e.burn > 0) {
                    const t = Math.min(dt, e.burn);
                    e.burn -= dt;
                    const dmg = (e.burnDps || 6) * t;
                    if (e.dummy) {
                        e.hp = Math.max(1, e.hp - dmg);
                        e.lastHit = elapsed;
                        labRecord(dmg, 'fuego', true, e);
                    }
                    else
                        e.hp -= dmg;
                    if (e.burn <= 0)
                        e.burnDps = 0;
                }
                if (e.slow > 0) {
                    e.slow -= dt;
                    if (e.slow <= 0)
                        e.slowFactor = 0;
                }
                if (e.stun > 0)
                    e.stun -= dt;
                if (e.weaken > 0) {
                    e.weaken -= dt;
                    if (e.weaken <= 0)
                        e.weakenFactor = 0;
                }
                if (e.dummy) {
                    if (elapsed - (e.lastHit || 0) > 1.2) {
                        e.hp = Math.min(e.maxHp, e.hp + e.maxHp * dt);
                        if (e.hp >= e.maxHp)
                            e.chained = false;
                    }
                    if (elapsed > (e.returnAt || 0)) {
                        const alpha = 1 - Math.exp(-dt * 7);
                        e.x += (e.homeX - e.x) * alpha;
                        e.y += (e.homeY - e.y) * alpha;
                    }
                    continue;
                }
                let target = player, dist = Math.hypot(player.x - e.x, player.y - e.y);
                if (coopMode)
                    for (const peer of coopPeers) {
                        const p = peer.pose;
                        if (p.zone === 'dungeon' && p.key === coopKey()) {
                            const n = Math.hypot(p.x - e.x, p.y - e.y);
                            if (n < dist) {
                                dist = n;
                                target = p;
                            }
                        }
                    }
                const dx = target.x - e.x, dy = target.y - e.y, d = Math.hypot(dx, dy) || 1, sp2 = e.speed * (e.stun > 0 ? 0 : e.slow > 0 ? 1 - clamp(e.slowFactor || .5, 0, .95) : 1);
                if (d > player.r + e.r + 3) {
                    const nx = e.x + dx / d * sp2 * dt, ny = e.y + dy / d * sp2 * dt;
                    if (floorClear(nx, e.y))
                        e.x = nx;
                    if (floorClear(e.x, ny))
                        e.y = ny;
                }
            }
            const d = Math.hypot(player.x - e.x, player.y - e.y);
            if (d < player.r + e.r + 4 && player.invuln <= 0 && !dodgeInvulnerable()) { // invulnerable mientras salta y cae
                let dmg = e.elite ? 16 : 12;
                if (player.shield > 0) {
                    const ab = Math.min(player.shield, dmg);
                    player.shield -= ab;
                    dmg -= ab;
                    if (player.thorns && ab > 0)
                        hit(e, ab * player.thorns, false, 'tierra');
                }
                player.hp -= dmg;
                if (dmg > 0)
                    ctx.impacts.mark(player);
                sfx('hurt');
                player.invuln = .75;
                shake = 7;
                spawnBurst(player.x, player.y, '#d76d62', 8);
                if (player.hp <= 0) {
                    if (coopMode && !coopHost) {
                        player.hp = player.maxHp;
                        player.x = W / 2;
                        player.y = H / 2 + 80;
                        player.invuln = 2;
                        note('Prueba cooperativa: reapareciste en la sala.');
                        return;
                    }
                    player.hp = 0;
                    die();
                    return;
                }
            }
        }
        for (const p of projectiles) {
            const ox = p.x, oy = p.y;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.life -= dt;
            hitProps(ox, oy, Math.atan2(p.vy, p.vx), Math.hypot(p.x - ox, p.y - oy), 0, 4);
            if (p.spell === 'fire_arrow') {
                for (let j = 0; j < 2; j++)
                    spellTrails.push({ x: ox + (p.x - ox) * j / 2, y: oy + (p.y - oy) * j / 2, life: .20, max: .20, rank: p.spec.rank });
            }
            const target = enemies.find(e => e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) < e.r + (p.spell ? 10 : 4));
            const wall = p.x < 42 || p.x > W - 42 || p.y < 42 || p.y > H - 35;
            if (p.spell) {
                if (p.spec && ['pierce', 'fan'].includes(p.spec.kind)) {
                    for (const e of enemies) {
                        if (p.pierce <= 0)
                            break;
                        if (e.hp > 0 && !p.seen.includes(e.netId || e) && lineHit(e, ox, oy, p.vx / Math.hypot(p.vx, p.vy), p.vy / Math.hypot(p.vx, p.vy), Math.hypot(p.x - ox, p.y - oy), 6)) {
                            p.seen.push(e.netId || e);
                            spellEffect(e, p.spec, p.x, p.y, p.dmg, Math.atan2(p.vy, p.vx));
                            p.pierce--;
                            if (p.spell === 'obsidian_arrow')
                                spellPulse(e.x, e.y, 22, '#ac91d3', 'obsidian_hit', p.spec.rank);
                        }
                    }
                    if (!p.pierce || wall || p.life <= 0) {
                        if (p.spell === 'obsidian_arrow' && !p.seen.length)
                            spellPulse(p.x, p.y, 7, '#71687d', 'obsidian_miss', 1);
                        p.life = 0;
                    }
                }
                else if (target || wall || p.life <= 0) {
                    explode(p);
                    p.life = 0;
                }
            }
            else if (target && p.life > 0) {
                hit(target, p.dmg, p.c, p.element, Math.atan2(p.vy, p.vx), p.arrow ? 'arco' : wpn);
                p.life = 0;
            }
            else if (zone === 'dungeon' && wall)
                p.life = 0;
        }
        projectiles = projectiles.filter(p => p.life > 0);
        for (const f of fx)
            f.life -= dt;
        fx = fx.filter(f => f.life > 0);
        for (const p of particles) {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vx *= .92;
            p.vy *= .92;
            p.life -= dt;
        }
        particles = particles.filter(p => p.life > 0);
        if (!coopMode || coopHost)
            for (let i = loot.length - 1; i >= 0; i--) {
                const l = loot[i]; // recoger botín al pasar por encima (si hay lugar en la mochila)
                const distance = Math.hypot(l.x - player.x, l.y - player.y);
                if (l.dropped && !l.armed) {
                    if (distance > 50)
                        l.armed = true;
                    continue;
                }
                if (distance < 26 && bag.length < BAG_MAX) {
                    if (!l.dropped)
                        l.item.run = true;
                    bag.push(l.item);
                    loot.splice(i, 1);
                    sfx('pick');
                }
            } // run=true: se pierde si morís
        killCheck();
    }
    function rect(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); }
    function skullSprite(x, y, k = 2) { const a = ['.wwwww.', 'wwwwwww', 'wwbwbww', 'wwbwbww', '.wwwww.', '..wbw..', '..www..']; for (let j = 0; j < a.length; j++)
        for (let i = 0; i < a[j].length; i++)
            if (a[j][i] !== '.')
                rect(x + (i - 3) * k, y + (j - 3) * k, k, k, a[j][i] === 'w' ? '#f0e5cf' : '#342b36'); }
    function chestSprite(x, y, open = false) { rect(x - 22, y + 13, 44, 5, '#151735'); rect(x - 20, y - 10, 40, 26, '#231b42'); rect(x - 17, y - 8, 34, 22, '#7e4284'); rect(x - 15, y + 3, 30, 9, '#56336f'); for (const dx of [-16, 12]) {
        rect(x + dx, y - 7, 5, 20, '#bd824f');
        rect(x + dx, y - 7, 2, 20, '#ffe1a0');
    } if (open) {
        rect(x - 17, y - 22, 34, 13, '#a66890');
        rect(x - 14, y - 19, 28, 8, '#211737');
        rect(x - 14, y - 5, 28, 7, '#231839');
    }
    else {
        rect(x - 17, y - 14, 34, 12, '#9a579c');
        rect(x - 13, y - 17, 26, 4, '#d38fba');
        rect(x - 16, y - 3, 32, 3, '#e5af67');
        pixelDiamond(x, y + 1, 4, 5, ['#9b6749', '#e6aa61', '#53d8ed', '#e2ffff']);
        const q = (elapsed * .65) % 1;
        ctx.save();
        ctx.globalAlpha = Math.sin(q * Math.PI);
        rect(x + 8, y - 19 - q * 10, 2, 7, '#ffe2a0');
        rect(x + 5, y - 16 - q * 10, 8, 2, '#ffe2a0');
        ctx.restore();
    } }
    function drawRoomFeature() {
        const rr = curRoom();
        if (rr.type === 'treasure') {
            for (let i = 0; i < 4; i++)
                stoneBlock(W / 2 - 46 + i * 23, H / 2 + 20, 22, 10, 17);
            chestSprite(W / 2, H / 2, rr.rewarded);
            if (!rr.rewarded && chestDistance() < 85)
                label('F · Abrir cofre', W / 2, H / 2 - 29);
            if (rr.rewarded)
                label('Cofre abierto', W / 2, H / 2 - 29);
        }
        if (rr.type === 'final') {
            if (!floorDone()) {
                skullSprite(W / 2, 68, 2);
                return;
            }
            const x = W / 2, y = H / 2;
            rect(x - 28, y - 27, 56, 54, '#131936');
            rect(x - 24, y - 23, 48, 46, '#293266');
            for (let i = 0; i < 6; i++)
                rect(x - 20 + i * 2, y - 19 + i * 7, 40 - i * 4, 5, ['#778bc1', '#6679af', '#4f6397', '#3d4c82', '#30376e', '#22264e'][i]);
            rect(x - 28, y - 27, 5, 54, '#d1a16d');
            rect(x + 23, y - 27, 5, 54, '#d1a16d');
            label(room < MAXFLOORS ? 'F · Descender al piso ' + (room + 1) : 'F · Salir de la zona', x, y - 38);
        }
    }
    // Neon Arcana: decorative graphics only; unchanged top-down camera and collision.
    const NEON = { ink: '#101638', stone: ['#313b77', '#35407d', '#3b4585', '#30396e', '#3b427c'], violet: '#9b78da', cyan: '#53dfff', green: '#35b5ad', red: '#f7375e' };
    function pixelDiamond(x, y, w, h, colors) { for (let j = -h; j <= h; j += 2) {
        const n = Math.max(2, Math.round(w * (1 - Math.abs(j) / (h + 2)) / 2) * 2);
        rect(x - n, y + j, n * 2, 2, colors[0]);
        rect(x - n + 2, y + j, Math.max(1, n - 2), 2, colors[1]);
        if (n > 5)
            rect(x + 1, y + j, n - 2, 2, colors[2]);
    } rect(x - 2, y - h + 4, 2, Math.max(2, h - 4), colors[3]); }
    function arcaneCrystal(x, y, kind) { const p = kind === 'cyan' ? ['#164e78', '#168caa', '#2de6ed', '#d5fff9'] : kind === 'green' ? ['#12604f', '#16b57d', '#50f5ac', '#dafff0'] : ['#42206e', '#8034c7', '#bb5cff', '#f7d8ff']; rect(x - 12, y + 7, 24, 4, '#161329'); pixelDiamond(x - 7, y + 1, 4, 8, p); pixelDiamond(x + 8, y + 1, 4, 6, p); pixelDiamond(x, y - 5, 7, 15, p); const t = (elapsed * 1.6 + hash2(x, y)) % 1; ctx.save(); ctx.globalAlpha = (1 - t) * .8; rect(x + 10, y - 12 - t * 14, 2, 2, p[3]); ctx.restore(); }
    function runeDiamond(x, y, c, size = 6) { pixelLine(x, y - size, x + size, y, c, 2); pixelLine(x + size, y, x, y + size, c, 2); pixelLine(x, y + size, x - size, y, c, 2); pixelLine(x - size, y, x, y - size, c, 2); rect(x - 1, y - 1, 2, 2, '#efe5ff'); }
    // UV band 4 selects the nocturnal floor texture in the world shader.
    const floorInk = [1, 1, 1, 1];
    function drawFloorPatch(x, y, col, row, span = 1) {
        const uv = [4 + col / 8, row / 6, 4 + (col + span) / 8, (row + span) / 6];
        ctx.rectColor(x, y, 32 * span, 32 * span, floorInk, uv);
    }
    function drawDungeonFloor(seed) {
        const salt = seed + room * 193;
        for (let y = 0; y < H; y += 32) {
            for (let x = 0; x < W; x += 32) {
                const rare = hash2(x + salt, y + 11) < 0.05;
                const variant = Math.floor(hash2(x + 17, y + salt) * 16) % 16;
                drawFloorPatch(x, y, variant % 8, (rare ? 4 : 0) + Math.floor(variant / 8));
            }
        }
        const layout = terrain(), x = Math.round(W / 64) * 32 - 32, y = Math.round(H / 64) * 32 - 32;
        // Overlay all four quadrants together only on continuous walkable ground.
        for (let dy = 4; dy < 64; dy += 8)
            for (let dx = 4; dx < 64; dx += 8) {
                if (!clearAt(layout, x + dx, y + dy, 1))
                    return;
            }
        drawFloorPatch(x, y, (salt % 2) * 2, 2, 2);
    }
    const shieldRoomsByMap = new WeakMap();
    function drawWallShield(rr) {
        if (!shieldRoomsByMap.has(map)) {
            const candidates = rooms().sort((a, b) => (a.seed ?? 0) - (b.seed ?? 0) || a.y - b.y || a.x - b.x);
            shieldRoomsByMap.set(map, new Set(candidates.slice(0, Math.round(candidates.length * 0.4))));
        }
        if (!shieldRoomsByMap.get(map).has(rr))
            return;
        const x = W / 2 + 142;
        rect(x + 10, 47, 24, 3, '#161b29');
        ctx.drawImage(shieldDecoration.frames[0], x, 10, 40, 40);
    }
    function drawRoom() {
        const rr = curRoom(), accent = rr.type === 'final' ? '#e883aa' : rr.type === 'treasure' ? '#ffc678' : '#58d8eb';
        rect(0, 0, W, H, NEON.ink);
        const seed = cx * 31 + cy * 47;
        drawDungeonFloor(seed);
        drawTerrain(terrain(), rr.broken || 0, rect);
        if (rr.type === 'start') {
            const sprite = fountain.frames[frameAt(fountain.durations, (elapsed * 1000) % fountain.duration)];
            ctx.drawImage(sprite, basin.x - 56, basin.y - 81, 112, 112);
        }
        battlements(rect, W, H, seed);
        drawWallShield(rr);
        if (rr.type === 'treasure' || rr.type === 'final') {
            ctx.save();
            ctx.globalAlpha = .17;
            runeDiamond(W / 2, H / 2, accent, 42);
            ctx.restore();
        }
        drawDoors();
        drawRoomFeature();
    }
    // Original low-resolution character art based on the supplied adventurer reference.
    const HERO_COL = { k: '#21192e', h: '#77799f', a: '#b0b6d7', w: '#e7e8f7', s: '#505375', p: '#f4b39a', t: '#b96e75', e: '#20182b', i: '#fff0df', r: '#981f40', R: '#d63b50', v: '#60172f', b: '#1e3557', B: '#365c83', c: '#42d9d3', g: '#f9c16e', d: '#372637', D: '#79536a', o: '#bb562c', O: '#e48436', m: '#563749', M: '#895a48', n: '#ba8659', N: '#e3ae73', q: '#8655b4' };
    const NPC_COLORS = {
        herrero: { ...HERO_COL, h: '#6b5b69', a: '#b5a2a3', w: '#e2c9b9', D: '#947164', d: '#4d3344', B: '#49617b', b: '#28364c', M: '#70484c', n: '#ad7960', m: '#4e303a', p: '#dba17d', t: '#a36562' },
        tienda: { ...HERO_COL, q: '#247e83', c: '#6ce3c6', g: '#e8ba6a', B: '#427c94', b: '#23516a', R: '#ad3973', M: '#65475b', O: '#9f637d', o: '#70415e', h: '#59435f', a: '#977286' },
        elementalista: { ...HERO_COL, q: '#7352a4', g: '#ddbd83', B: '#4b467e', D: '#58405e', c: '#62e5f4', M: '#433263', p: '#ddbaa7', t: '#966b80' }
    };
    // Three bands share the same central axis, with a wider silhouette and no change to the foot anchor.
    const characterBands = new WeakMap();
    function characterLayout(art, headEnd = 14, bodyEnd = 23) {
        let bands = characterBands.get(art);
        if (bands)
            return bands;
        bands = [[0, headEnd, 33], [headEnd, bodyEnd, 34], [bodyEnd, art.length, 29]].map(([start, end, width]) => {
            let lo = Infinity, hi = -Infinity;
            for (let j = start; j < end; j++)
                for (let i = 0; i < art[j].length; i++)
                    if (art[j][i] !== '.' && art[j][i] !== ' ') {
                        lo = Math.min(lo, i);
                        hi = Math.max(hi, i + 1);
                    }
            if (!Number.isFinite(lo)) {
                lo = 0;
                hi = 1;
            }
            return { start, end, width, center: (lo + hi) / 2, scale: width / (hi - lo) };
        });
        characterBands.set(art, bands);
        return bands;
    }
    function drawCharacterArt(art, palette, x, y, { flip = false, bob = 0, step = 0, headEnd = 14, bodyEnd = 23 } = {}) {
        const bands = characterLayout(art, headEnd, bodyEnd), px = 1.5;
        for (const band of bands)
            for (let j = band.start; j < band.end; j++)
                for (let i = 0; i < art[j].length; i++) {
                    const c = palette[art[j][i]];
                    if (!c)
                        continue;
                    const dx = (flip ? band.center - i - 1 : i - band.center) * band.scale, leg = j >= 24 ? (i < band.center ? step : -step) : 0;
                    const xx = x + dx, yy = y + (j - 24) * px + bob + leg, w = Math.round(xx + band.scale) - Math.round(xx), h = Math.round(yy + px) - Math.round(yy);
                    if (w > 0 && h > 0)
                        rect(xx, yy, w, h, c);
                }
    }
    function heroSprite(x, y, p = player) {
        const moving = p !== player ? !!p.moving : !!(keys.w || keys.a || keys.s || keys.d || keys.arrowup || keys.arrowdown || keys.arrowleft || keys.arrowright);
        const a = p === player && !player.roll ? attackAnim : null;
        let frame = -1;
        if (a) {
            if (a.t < a.strike)
                frame = Math.min(2, Math.floor(3 * a.t / a.strike));
            else
                frame = 3 + Math.min(2, Math.floor(3 * (a.t - a.strike) / Math.max(.001, a.duration - a.strike)));
        }
        else if (p === player && wpn === 'arco' && holdAtk && !player.roll)
            frame = bowHold > bowChargeTime() * .45 ? 2 : 1;
        if (a) {
            const thrust = a.weapon === 'lanza' ? 5 : a.weapon === 'martillo' ? 3 : a.weapon === 'arco' ? -2 : 2;
            const weight = frame === 3 ? 1 : frame === 4 ? .5 : frame === 2 ? -.4 : 0;
            x += Math.cos(a.ang) * thrust * weight;
            y += Math.sin(a.ang) * thrust * weight + (a.weapon === 'martillo' && frame === 2 ? 2 : 0);
        }
        drawHeroSprite(ctx, x, y, a ? Math.cos(a.ang) : p.faceX, a ? Math.sin(a.ang) : p.faceY, moving, elapsed, frame);
    }
    function drawPlayer() {
        const col = elems[0] ? ELEMS[elems[0]].c : '#a8e8d0';
        const x = Math.round(player.x), y = Math.round(player.y);
        const flash = ctx.impacts.flashAmount(player);
        if (!player.roll && !flash && player.invuln > 0 && Math.floor(elapsed * 18) % 2 === 0)
            return;
        if (player.roll) { // salto con giro, aterriza de espaldas (aplastado) y se levanta
            const r = player.roll, q = r.t / ROLL_T, hop = r.jump ? Math.sin(q * Math.PI) * 36 : q < .62 ? Math.sin(q / .62 * Math.PI) * dodge.dropHeight : 0, sy = q < .62 ? 1 - .12 * Math.sin(q / .62 * Math.PI) : dodge.squash + (1 - dodge.squash) * (q - .62) / .38;
            ctx.fillStyle = '#101615';
            ctx.beginPath();
            ctx.ellipse(x, y + 12, 20 - hop * .2, 7, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.save();
            ctx.translate(x, y - hop + (1 - sy) * 10);
            ctx.rotate(!r.jump && q < .62 ? (q / .62) * Math.PI * 2 * (r.x < 0 ? -1 : 1) : 0);
            ctx.scale(1, sy);
            heroSprite(0, 0);
            ctx.restore();
            return;
        }
        ctx.fillStyle = '#10151c42';
        ctx.beginPath();
        ctx.ellipse(x, y + 10, 15, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#10151c50';
        ctx.beginPath();
        ctx.ellipse(x, y + 10, 10, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        const hop = spellMotion?.a.kind === 'leap' ? Math.sin(spellMotion.t / spellMotion.duration * Math.PI) * 48 : 0;
        const flashState = ctx.beginHitFlash(flash);
        heroSprite(x, y - hop);
        ctx.endHitFlash(flashState);
        drawHeld(x, y - hop);
        if (holdAtk && running && wpn !== 'arco') { // mantener el ataque: muestra rango/área del arma (el arco no)
            const w = WEAPONS[wpn], a0 = Math.atan2(player.faceY, player.faceX) - (w.proj ? .08 : w.arc >= 6 ? 0 : w.arc / 2);
            ctx.save();
            ctx.globalAlpha = .25;
            ctx.fillStyle = col;
            ctx.strokeStyle = col;
            ctx.setLineDash([6, 6]);
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.arc(x, y, stats().reach, a0, a0 + Math.min(w.proj ? .16 : w.arc, Math.PI * 2));
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }
        if (wpn === 'arco') { // previsualización del arco: línea hasta el alcance total de la flecha
            const q = holdAtk ? clamp(bowHold / bowChargeTime(), 0, 1) : attackAnim?.weapon === 'arco' ? attackAnim.charge : 1, R = stats().reach * bowFactors(q).range, a = Math.atan2(player.faceY, player.faceX);
            ctx.save();
            ctx.strokeStyle = col;
            ctx.globalAlpha = attackTimer > 0 ? .8 : .3;
            ctx.lineWidth = 2;
            ctx.setLineDash([8, 8]);
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
            ctx.stroke();
            ctx.restore();
            if (holdAtk) {
                const full = bowFactors(q).perfect, bx = x - 23, by = y + 28;
                rect(bx - 1, by - 1, 48, 9, '#171b23');
                rect(bx, by, 46, 7, full ? '#99713c' : '#40505d');
                rect(bx + 1, by + 1, 44, 5, '#26303a');
                rect(bx + 1, by + 1, Math.floor(44 * q), 5, full ? '#f4cb70' : '#a3c4d2');
                if (full) {
                    rect(bx + 2, by + 1, 42, 1, '#fff0b0');
                    rect(bx - 4, by + 2, 2, 2, '#f4cb70');
                    rect(bx + 48, by + 2, 2, 2, '#f4cb70');
                }
            }
        }
        if (player.shield > 0) {
            ctx.strokeStyle = ELEMS.tierra.c;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(x, y, 24, 0, Math.PI * 2);
            ctx.stroke();
        }
        if (false && attackTimer > 0 && atkFx && atkFx.reach) {
            const a = atkFx.arc >= 6 ? 0 : atkFx.ang - atkFx.arc / 2, b = a + Math.min(atkFx.arc, Math.PI * 2);
            ctx.strokeStyle = col;
            ctx.lineWidth = 5;
            ctx.globalAlpha = .85;
            ctx.beginPath();
            ctx.arc(x, y, atkFx.reach, a, b);
            ctx.stroke();
            ctx.globalAlpha = .18;
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.arc(x, y, atkFx.reach, a, b);
            ctx.fill();
            ctx.globalAlpha = 1;
        }
    }
    // Usa los mismos sprites de inventario sobre el héroe, con una pose distinta por arma.
    // Rotar la imagen completa, no los píxeles individuales: sin grietas.
    const spriteGeometry = new Map();
    function spriteCanvas(key) { if (!spriteGeometry.has(key))
        spriteGeometry.set(key, ctx.compileSprite(itemSprite(key))); return spriteGeometry.get(key); }
    function worldSprite(key, x, y, angle, scale = 1, pivotX = 12, pivotY = 12) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(Math.round(x), Math.round(y));
        ctx.rotate(angle);
        ctx.drawImage(spriteCanvas(key), -pivotX * scale, -pivotY * scale, 24 * scale, 24 * scale);
        ctx.restore();
    }
    function pixelLine(x, y, xx, yy, c, w = 1) { const n = Math.max(Math.abs(xx - x), Math.abs(yy - y), 1); for (let i = 0; i <= Math.ceil(n); i++) {
        const t = Math.min(1, i / n);
        rect(x + (xx - x) * t, y + (yy - y) * t, w, w, c);
    } }
    function drawArrow(x, y, a, col = '#c1d5df', len = 16) {
        const dx = Math.cos(a), dy = Math.sin(a), px = -dy, py = dx;
        pixelLine(x - dx * len, y - dy * len, x, y, '#b48455', 2);
        pixelLine(x - dx * 5 + px * 2, y - dy * 5 + py * 2, x, y, col, 2);
        pixelLine(x - dx * 5 - px * 2, y - dy * 5 - py * 2, x, y, col, 2);
        pixelLine(x - dx * (len - 4) + px * 3, y - dy * (len - 4) + py * 3, x - dx * len, y - dy * len, '#e1d6b7', 1);
        pixelLine(x - dx * (len - 4) - px * 3, y - dy * (len - 4) - py * 3, x - dx * len, y - dy * len, '#e1d6b7', 1);
    }
    const FX_PALETTES = { fuego: ['#65153c', '#d32351', '#ff4149', '#ffb43b', '#fff7ad'], agua: ['#252369', '#2454c1', '#1bc8fa', '#69f6ff', '#ebffff'], tierra: ['#193440', '#29564e', '#68ae69', '#a0ef99', '#ffd6f1'], aire: ['#164f59', '#168c7d', '#1be9a1', '#83ffce', '#edfff6'] };
    function ember(x, y, size, pal, phase = 0) { const k = Math.max(1, Math.round(size)); rect(x - k, y - k, 2 * k, 2 * k, pal[0]); rect(x - k + 1, y - k - 2, k + 1, 2 * k, pal[1]); rect(x - 1, y - k - 1, k + 1, k + 2, pal[2]); rect(x, y - k, Math.max(1, k - 1), k, pal[3]); if (k > 2) {
        rect(x, y - k + 1, 2, 2, pal[4]);
        rect(x - k - 2, y - 2, 2, 2, pal[2]);
    } if (k > 3)
        rect(x + k + 2, y - k - 3, 1, 2, pal[3]); }
    function rockPixel(x, y, k, pal) { k = Math.max(2, Math.round(k)); rect(x - k, y - k, k * 2, k * 2, pal[0]); rect(x - k + 1, y - k - 2, k + 1, k * 2, pal[1]); rect(x - k + 2, y - k, k, k, pal[2]); rect(x - k + 2, y - k - 1, k, 2, pal[3]); rect(x + k - 2, y + 1, 2, k - 1, pal[1]); }
    function waterPixel(x, y, k, pal = FX_PALETTES.agua) { k = Math.max(1, Math.round(k)); rect(x, y - k, Math.max(1, k), k, pal[2]); rect(x - 1, y, Math.max(2, k + 2), k + 1, pal[1]); rect(x, y, Math.max(1, k), k, pal[3]); rect(x, y, 1, 1, pal[4]); }
    // Common weapon rig: weapon sprite and hand positions share the exact same transform.
    const GRIP_DATA = { martillo: { pivot: [8, 16], scale: 1.25, second: 7 }, lanza: { pivot: [7, 17], scale: 1.45, second: 7 }, baston: { pivot: [7, 17], scale: 1.45, second: 6 }, varita: { pivot: [7, 18], scale: .8, second: 0 }, espada: { pivot: [6, 18], scale: 1.45, second: -4.5 }, espada_corta: { pivot: [4, 20], scale: 1.1, second: 0 } };
    function gripPose(weapon, x, y, ang, reach = 10, side = 5) {
        const g = GRIP_DATA[weapon] || GRIP_DATA.espada, dx = Math.cos(ang), dy = Math.sin(ang), two = WEAPONS[weapon]?.hands === 2, off = two ? 3 : side;
        const gx = Math.round(x + dx * reach - dy * off), gy = Math.round(y - 7 + dy * reach + dx * off);
        return { gx, gy, dx, dy, g, second: two ? { x: gx + dx * g.second, y: gy + dy * g.second } : null };
    }
    function sleeveArm(x, y, hx, hy, ang, side) {
        const sx = x - Math.sin(ang) * side * 11, sy = y - 10 + Math.cos(ang) * side * 7;
        const ex = sx + (hx - sx) * .58, ey = sy + (hy - sy) * .58;
        pixelLine(sx, sy, ex, ey, HERO_COL.k, 6);
        pixelLine(ex, ey, hx, hy, HERO_COL.k, 5);
        pixelLine(sx + 1, sy, ex, ey, HERO_COL.B, 4);
        pixelLine(ex, ey, hx, hy, HERO_COL.b, 3);
    }
    function drawHand(x, y) { rect(x - 2, y - 2, 5, 5, HERO_COL.k); rect(x - 1, y - 2, 3, 4, HERO_COL.p); rect(x - 1, y + 1, 3, 1, HERO_COL.t); }
    function heldRig(weapon, x, y, ang, reach = 10, side = 5) {
        const p = gripPose(weapon, x, y, ang, reach, side);
        sleeveArm(x, y, p.gx, p.gy, ang, 1);
        if (p.second)
            sleeveArm(x, y, p.second.x, p.second.y, ang, -1);
        worldSprite(weapon, p.gx, p.gy, ang + Math.PI / 4, p.g.scale, ...p.g.pivot);
        drawHand(p.gx, p.gy);
        if (p.second)
            drawHand(p.second.x, p.second.y);
        return p;
    }
    function drawSpellWeapon(x, y, m) {
        const a = m.a, q = clamp(m.t / m.duration, 0, 1), pal = FX_PALETTES[a.element], rank = a.rank, base = m.ang;
        let ang = base, reach = 10, scale = wpn === 'espada_corta' ? 1.1 : wpn === 'martillo' ? 1.25 : 1.45;
        if (a.id === 'fire_spin')
            ang = base - Math.PI + q * Math.PI * 2;
        else if (a.id === 'polar_thrust')
            reach = 8 + Math.sin(q * Math.PI) * Math.min(19, a.range * .16);
        else if (a.kind === 'leap') {
            ang = base - Math.PI * .75 + q * Math.PI * .85;
            reach = 12 + Math.sin(q * Math.PI) * 8;
        }
        else
            ang = base - a.arc / 2 + q * (a.arc || 2.2);
        const dx = Math.cos(ang), dy = Math.sin(ang), rig = gripPose(wpn, x, y, ang, reach), gx = rig.gx, gy = rig.gy, tip = reach + (wpn === 'espada_corta' ? 27 : 42) * scale / 1.45;
        ctx.glow(gx + dx * 15, gy + dy * 15, 26 + rank * 3, pal[2], .38);
        if (a.id === 'fire_spin') {
            const length = .65 + rank * .19;
            for (let i = 0; i < 18 + rank * 5; i++) {
                const t = i / (18 + rank * 5), theta = ang - t * length, rr = tip - 5 + Math.sin(i * 2.7) * 3;
                const xx = x + Math.cos(theta) * rr, yy = y + Math.sin(theta) * rr;
                ember(xx, yy, 2 + rank * .65 * (1 - t), pal);
                if (i % 3 === 0) {
                    const r2 = rr - 4;
                    ctx.emissiveRect(x + Math.cos(theta) * r2, y + Math.sin(theta) * r2, 3, 2, pal[4]);
                }
                if (rank >= 3 && i % 3 === 0)
                    rect(xx + 3, yy - 5, 2, 2, pal[4]);
            }
        }
        else if (a.id === 'frost_cut') {
            for (let i = 0; i < 25; i++) {
                const t = i / 24, theta = ang - t * .58, rr = tip + (a.range - tip) * t;
                waterPixel(x + Math.cos(theta) * rr, y + Math.sin(theta) * rr, 1 + rank * .35 + 2 * (1 - t), pal);
                if (i % 4 === 0)
                    sparkPixel(x + Math.cos(theta) * (rr + 3), y + Math.sin(theta) * (rr + 3), pal[3], 2);
            }
        }
        else if (a.id === 'polar_thrust') {
            for (let i = 0; i < 18; i++) {
                const d = reach + i * a.range / 23 * Math.sin(q * Math.PI), side = Math.sin(i * 2.4) * 4;
                waterPixel(x + dx * d - dy * side, y + dy * d + dx * side, 2, pal);
            }
        }
        else if (a.id === 'cyclone') {
            for (let i = 0; i < 19; i++) {
                const theta = ang - i * .035;
                rect(x + Math.cos(theta) * tip, y + Math.sin(theta) * tip, 4, 2, pal[i % 3 + 2]);
            }
        }
        else if (a.kind === 'leap') {
            for (let i = 0; i < 8; i++) {
                const d = i * 4;
                ember(gx - dx * d, gy - dy * d, 2, pal);
            }
        }
        for (let i = 0; i < 6 + rank; i++) {
            const t = i / (6 + rank), theta = ang - t * .72, xx = x + Math.cos(theta) * (tip - 7 + t * 9), yy = y + Math.sin(theta) * (tip - 7 + t * 9);
            if (a.element === 'fuego') {
                if (i % 3 === 0)
                    smokePixel(xx, yy - 4 - t * 10, 2 + t * 2, .55);
                else
                    sparkPixel(xx, yy, '#ffb55b', 1);
            }
            else if (a.element === 'agua')
                dewPixel(xx, yy, 2);
            else if (a.element === 'aire')
                sparkPixel(xx, yy, '#c7ffed', 1);
            else
                earthSeed(xx, yy, 2, false);
        }
        heldRig(wpn, x, y, ang, reach);
        if (equip.mano2 && WEAPONS[wpn].hands === 1)
            worldSprite('mano2', x + dy * 13, y - dx * 13, 0, .8);
    }
    function drawHeld(x, y) {
        if (spellMotion && spellMotion.weapon === wpn) {
            drawSpellWeapon(x, y, spellMotion);
            return;
        }
        const a = attackAnim, active = a && a.weapon === wpn, gesture = !active ? fx.findLast(f => f.kind === 'cast_gesture' && f.weapon === wpn) : null, ang = active ? a.ang : gesture ? gesture.angle : Math.atan2(player.faceY, player.faceX);
        if (!active && !gesture && !(wpn === 'arco' && holdAtk))
            return;
        const t = active ? clamp(a.t / a.duration, 0, 1) : 0, hitT = active ? a.strike / a.duration : .5;
        const phase = active ? (t < hitT ? t / hitT : 1 - (t - hitT) / (1 - hitT)) : 0;
        const dx = Math.cos(ang), dy = Math.sin(ang), sideX = -dy, sideY = dx;
        let swing = 0, thrust = 0;
        if (active) {
            if (a.swing)
                swing = t < hitT ? -a.swing * .65 * (1 - t / hitT) : a.swing * .55 * Math.sin((t - hitT) / (1 - hitT) * Math.PI);
            if (wpn === 'lanza')
                thrust = 20 * phase;
            if (wpn === 'varita' || wpn === 'baston')
                thrust = 8 * phase;
        }
        else if (gesture) {
            const q = clamp(1 - gesture.life / gesture.max, 0, 1);
            thrust = 5 * Math.sin(q * Math.PI);
            swing = -.18 * Math.sin(q * Math.PI);
        }
        const gripX = x + dx * (8 + thrust) + sideX * 9, gripY = y + dy * (8 + thrust) + sideY * 9;
        if (wpn === 'arco') {
            // Arco curvado, cuerda que se retrae y flecha preparada antes de salir.
            const charge = active ? (a.hit ? 0 : clamp(t / Math.max(.01, hitT), 0, 1)) : gesture ? Math.max(0, gesture.life / gesture.max - .25) : holdAtk ? clamp(bowHold / bowChargeTime(), 0, 1) : 0;
            const bx = x + dx * 13, by = y - 7 + dy * 13, local = (u, v) => [bx + dx * u + sideX * v, by + dy * u + sideY * v];
            sleeveArm(x, y, bx + dx * 8, by + dy * 8, ang, 1);
            sleeveArm(x, y, bx - dx * 12 * charge, by - dy * 12 * charge, ang, -1);
            const curve = [[0, -16], [5, -12], [8, -6], [9, 0], [8, 6], [5, 12], [0, 16]];
            for (let i = 1; i < curve.length; i++) {
                let p = local(...curve[i - 1]), q = local(...curve[i]);
                pixelLine(...p, ...q, '#10131b', 4);
                pixelLine(...p, ...q, '#a86d8d', 2);
                pixelLine(...p, ...q, '#57dcb4', 1);
            }
            const p = local(0, -16), q = local(-12 * charge, 0), z = local(0, 16);
            pixelLine(...p, ...q, '#e5d7ba');
            pixelLine(...q, ...z, '#e5d7ba');
            if (charge > 0 || active && !a.hit) {
                const tip = local(13 - 8 * charge, 0);
                drawArrow(...tip, ang);
            }
            drawHand(bx + dx * 9, by + dy * 9);
            drawHand(bx - dx * 12 * charge, by - dy * 12 * charge);
        }
        else {
            heldRig(wpn, x, y, ang + swing, 8 + thrust);
            if (active && a.hit && t < hitT + .22) {
                const color = a.element ? ELEMS[a.element].c : '#d9e3ed';
                if (wpn === 'espada' || wpn === 'espada_corta' || wpn === 'martillo') {
                    const radius = Math.min(a.reach * .67, wpn === 'martillo' ? 44 : 38);
                    const span = wpn === 'martillo' ? 2.4 : 1.8;
                    for (let i = 0; i < 15; i++) {
                        const theta = ang - span / 2 + span * i / 14;
                        rect(x + Math.cos(theta) * radius, y + Math.sin(theta) * radius, 3, 3, color);
                    }
                }
                else if (wpn === 'lanza')
                    for (let i = 0; i < 6; i++)
                        rect(x + dx * (22 + i * 5), y + dy * (22 + i * 5), 3, 3, color);
                else {
                    const bx = x + dx * 26, by = y + dy * 26;
                    for (let i = 0; i < 8; i++) {
                        const theta = i * Math.PI / 4;
                        rect(bx + Math.cos(theta) * 7, by + Math.sin(theta) * 7, 2, 2, color);
                    }
                }
            }
        }
        // El escudo es siempre la mano izquierda respecto de la dirección del personaje.
        if (equip.mano2 && WEAPONS[wpn].hands === 1) {
            const sa = Math.atan2(player.faceY, player.faceX), lx = x + Math.sin(sa) * 14, ly = y - Math.cos(sa) * 14;
            worldSprite('mano2', lx, ly, 0, .8);
        }
    }
    function drawEnemy(e) {
        const x = Math.round(e.x), y = Math.round(e.y), r = e.r, phase = e.phase || 0, bob = e.dummy ? 0 : Math.round(Math.sin(phase * 3) * 2), pal = e.burn > 0 ? ['#68194b', '#cf2e54', '#ff654b', '#ffe39b'] : e.slow > 0 ? ['#24346d', '#2458ac', '#38dafa', '#c8ffff'] : e.elite ? ['#301547', '#7c2796', '#c257f1', '#f8c5ff'] : ['#123c4e', '#13786f', '#36cf91', '#c4ffaf'];
        ctx.save();
        ctx.globalAlpha = .6;
        rect(x - r, y + 12, 2 * r, 5, '#100d23');
        ctx.restore();
        const flashState = ctx.beginHitFlash(ctx.impacts.flashAmount(e.netId || e));
        for (let j = -5; j <= 5; j++) {
            const ww = Math.round(Math.sqrt(Math.max(0, 1 - (j / 6) ** 2)) * r), yy = y + j * 3 + bob;
            rect(x - ww - 1, yy, 2 * ww + 2, 3, '#171329');
            rect(x - ww + 1, yy, Math.max(1, 2 * ww - 2), 3, j > 2 ? pal[0] : pal[1]);
            if (j < 2)
                rect(x - ww + 4, yy, Math.max(1, ww), 2, pal[2]);
        }
        rect(x - 8, y - 10 + bob, 9, 2, pal[3]);
        rect(x - 10, y - 4 + bob, 6, 6, '#171329');
        rect(x + 4, y - 4 + bob, 6, 6, '#171329');
        rect(x - 8, y - 4 + bob, 3, 3, pal[3]);
        rect(x + 6, y - 4 + bob, 3, 3, pal[3]);
        rect(x - 3, y + 7 + bob, 6, 2, pal[0]);
        if (e.boss)
            label('Guardián del Bastión', x, y - r - 23);
        if (e.elite) {
            pixelDiamond(x - r * .65, y - 10, 4, 8, ['#491b63', '#a43dce', '#e47bff', '#f9d6ff']);
            pixelDiamond(x + r * .65, y - 8, 4, 7, ['#491b63', '#a43dce', '#e47bff', '#f9d6ff']);
        }
        ctx.endHitFlash(flashState);
        if (e.stun > 0)
            for (let j = 0; j < 3; j++) {
                const v = elapsed * 3 + j * Math.PI * 2 / 3;
                runeDiamond(x + Math.cos(v) * 13, y - 25 + Math.sin(v) * 3, '#ffdf83', 2);
            }
        if (e.weaken > 0) {
            rect(x - 9, y + 20, 18, 3, '#c45aff');
            rect(x - 2, y + 22, 4, 4, '#c45aff');
        }
        if (e.dummy)
            label('Objetivo ' + (enemies.indexOf(e) + 1), x, y - 38);
        rect(x - r - 1, y - r - 11, r * 2 + 2, 6, '#171329');
        rect(x - r, y - r - 10, r * 2, 4, '#52253c');
        rect(x - r, y - r - 10, clamp(e.hp / e.maxHp, 0, 1) * r * 2, 4, '#ff456d');
    }
    function updateCamera() { cam.x = clamp(player.x - W / (2 * zoom), 0, Math.max(0, WW - W / zoom)); cam.y = clamp(player.y - H / (2 * zoom), 0, Math.max(0, WH - H / zoom)); cam.x = Math.round(cam.x); cam.y = Math.round(cam.y); }
    function aimAtMouse() { updateCamera(); const ax = mouse.x / zoom + cam.x - player.x, ay = mouse.y / zoom + cam.y - player.y, ad = Math.hypot(ax, ay); if (ad > .001) {
        player.faceX = ax / ad;
        player.faceY = ay / ad;
    } }
    // Pixel clusters and emissive cores: rendered as native Three.js BufferGeometry,
    // with the glow falloff evaluated by GLSL (no Canvas 2D textures).
    function sparkPixel(x, y, color, k = 2) { ctx.emissiveRect(x - k, y, k * 2 + 1, 1, color); ctx.emissiveRect(x, y - k, 1, k * 2 + 1, color); ctx.emissiveRect(x, y, 1, 1, '#fff6df'); }
    // Visual-only pixel clusters. Stable seeded trajectories, no gameplay RNG and no hitboxes.
    const EARTH_DUST = ['#34252d', '#614333', '#9b6b46', '#d5a66c', '#f0d7a3'];
    function smokePixel(x, y, k, alpha = 1) { k = Math.max(1, Math.round(k)); ctx.save(); ctx.globalAlpha *= alpha; rect(x - k, y - k, 2 * k, 2 * k, '#30263c'); rect(x - k + 1, y - k - 2, k + 2, k + 2, '#524057'); rect(x - k - 2, y - 1, k + 1, k + 1, '#43354c'); rect(x + 1, y - k + 1, k, 2, '#796275'); if (k > 3)
        rect(x - k + 2, y - k, 2, 2, '#93808a'); ctx.restore(); }
    function dewPixel(x, y, k, wet = false) { k = Math.max(1, Math.round(k)); rect(x - 1, y - k - 1, 2, k, '#3a7bb6'); rect(x - k, y - 1, k * 2 + 1, k + 2, '#153f7e'); rect(x - k + 1, y, k * 2 - 1, k, '#33c7ee'); ctx.emissiveRect(x - 1, y - 1, 2, 2, '#b8f8ff'); if (wet) {
        rect(x - k - 2, y + k + 1, k * 2 + 5, 1, '#3d86b9');
        ctx.emissiveRect(x + 2, y + k + 1, 3, 1, '#82dbed');
    } }
    function earthSeed(x, y, k, seed) { pixelLine(x - k, y + 2, x + 1, y - k, '#36836c', 2); rect(x, y - k, 3, 2, seed ? '#ff8fd2' : '#91ef93'); if (seed) {
        rect(x - 1, y - 2, 3, 2, '#b9a565');
        rect(x, y - 4, 1, 3, '#699a65');
        rect(x + 1, y - 5, 2, 2, '#94bd72');
    } }
    function floweringRoot(x, y, k, ang, lift) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        const top = -lift - k, bend = k * .6;
        pixelLine(0, 2, bend, top * .45, '#294c41', 4);
        pixelLine(bend, top * .45, 0, top, '#78bb79', 2);
        pixelLine(bend, top * .45, bend + k, top * .7, '#77c292', 2);
        earthSeed(0, top, k * .5, true);
        ctx.restore();
    }
    function elementMotes(elem, x, y, rank, progress, radius, seed = 0, kind = 'burst') {
        const q = clamp(progress, 0, 1), n = Math.min(24, 7 + rank * 3), r = Math.max(8, Math.min(170, radius));
        ctx.save();
        for (let i = 0; i < n; i++) {
            const u = hash2(i + seed, 47), v = hash2(i + seed, 93), a = i * 2.399 + seed * .061, rr = r * (.18 + .82 * q) * (.25 + .75 * u), xx = x + Math.cos(a) * rr, yy = y + Math.sin(a) * rr, arc = Math.sin(q * Math.PI), k = 1 + Math.floor(v * 3);
            if (elem === 'fuego') {
                if (i % 3 === 0)
                    smokePixel(xx + q * (v - .5) * 12, yy - 8 - q * (16 + u * 24), 2 + q * 4, .65 * (1 - q));
                else {
                    const sx = xx, sy = yy - arc * (8 + u * 17);
                    rect(sx - 2, sy, 4, 2, '#b72942');
                    ctx.emissiveRect(sx, sy - 1, 2, 2, i % 2 ? '#ffbf57' : '#fff1a1');
                    if (i % 4 === 0)
                        sparkPixel(sx, sy, '#ffb658', 1);
                }
            }
            else if (elem === 'agua') {
                const sy = yy - arc * (6 + u * 20);
                dewPixel(xx, sy, k, q > .72);
                if (i % 4 === 0 && q > .45) {
                    ctx.emissiveRect(xx - 4, yy + 3, 3, 1, '#5cbbef');
                    ctx.emissiveRect(xx + 3, yy + 2, 2, 1, '#a8efff');
                }
            }
            else if (elem === 'aire') {
                const sx = xx + Math.cos(a + q * 2) * 8, sy = yy + Math.sin(a + q * 2) * 5;
                pixelLine(sx - Math.cos(a) * 6, sy - Math.sin(a) * 6, sx, sy, '#39ad9f', 2);
                ctx.emissiveRect(sx, sy, 3 + (i % 3), 1, '#a7ffe3');
                if (i % 3 === 0)
                    sparkPixel(sx, sy, '#dbfff2', 1);
            }
            else if (elem === 'tierra') {
                if (kind === 'earthquake' && i % 3 === 0)
                    floweringRoot(xx, yy, 4 + rank * .5 + k, a * .3 + q, arc * (7 + u * 20));
                else
                    earthSeed(xx, yy - arc * (4 + v * 13), k + 1, kind !== 'earthquake' && i % 4 === 0);
                if (i % 4 === 0) {
                    ctx.save();
                    ctx.globalAlpha *= .55 * (1 - q);
                    rect(xx - 3, yy + 2, 6, 2, '#927152');
                    rect(xx - 1, yy, 4, 2, '#b09368');
                    ctx.restore();
                }
            }
        }
        ctx.restore();
    }
    function drawElementFlare(f, elem, pal, q) {
        const count = f.kind === 'cast_gesture' ? 8 + f.rank * 2 : 10 + f.rank * 2;
        const dir = f.angle || 0;
        ctx.glow(f.x, f.y, Math.max(18, f.rmax * 1.8), pal[2], .48 * (1 - q));
        elementMotes(elem, f.x, f.y, f.rank || 1, q, f.rmax, Math.floor(f.x + f.y), f.spell || f.kind);
        for (let i = 0; i < count; i++) {
            const a = i * 2.399 + dir, rr = f.rmax * (.25 + .75 * q) * (i % 4 + 1) / 4, x = f.x + Math.cos(a) * rr, y = f.y + Math.sin(a) * rr - Math.sin(q * Math.PI) * 9;
            if (elem === 'fuego')
                ember(x, y, 2 + (i % 3), pal);
            else if (elem === 'agua') {
                waterPixel(x, y, 2 + i % 2, pal);
                if (i % 3 === 0)
                    ctx.emissiveRect(x, y - 2, 2, 2, pal[4]);
            }
            else if (elem === 'tierra')
                rockPixel(x, y, 2 + i % 2, pal);
            else {
                pixelLine(x - Math.cos(a) * 5, y - Math.sin(a) * 5, x, y, pal[2], 2);
                ctx.emissiveRect(x, y, 2, 1, pal[4]);
            }
            if (i % 4 === 0)
                sparkPixel(x, y, pal[3], 2);
        }
    }
    function drawMagicLight() {
        for (const z of spellZones)
            ctx.glow(z.x, z.y, Math.max(26, z.a.radius * 1.2), FX_PALETTES[z.a.element][2], .22);
        if (spellMotion) {
            const m = spellMotion;
            ctx.glow(player.x, player.y, 55 + m.a.rank * 7, FX_PALETTES[m.a.element][2], .35);
        }
        if (player.shield > 0)
            ctx.glow(player.x, player.y, 46, FX_PALETTES.tierra[3], .24);
        if (elapsed < (player.windUntil || 0))
            ctx.glow(player.x, player.y, 42, FX_PALETTES.aire[2], .23);
        for (const f of fx.slice(0, 96)) {
            if (f.kind === 'element_smoke')
                continue;
            const elem = f.element || SPELLS[f.kind]?.element || (f.kind === 'obsidian_hit' || f.kind === 'obsidian_miss' ? 'tierra' : f.kind === 'splash' ? 'agua' : 'fuego');
            ctx.glow(f.x, f.y, Math.min(185, Math.max(20, f.rmax * .95)), FX_PALETTES[elem][2], .25 * clamp(f.life / f.max, 0, 1));
        }
    }
    function drawMagicProjectile(p) {
        const pal = FX_PALETTES[p.element], a = Math.atan2(p.vy, p.vx), dx = Math.cos(a), dy = Math.sin(a), rank = p.spec?.rank || 1, obs = p.spell === 'obsidian_arrow', color = obs ? '#c16cff' : pal[2];
        ctx.glow(p.x, p.y, 20 + rank * 3, color, .55);
        if (p.arrow) {
            drawArrow(p.x, p.y, a, obs ? '#d0a2ec' : pal[4], 18);
            if (obs) {
                rect(p.x - 3, p.y - 3, 6, 6, '#31203f');
                ctx.emissiveRect(p.x - 1, p.y - 2, 3, 2, '#de9dff');
            }
            else if (p.spell === 'fire_arrow') {
                ember(p.x, p.y, 3, pal);
                ctx.emissiveRect(p.x - 1, p.y - 1, 2, 2, pal[4]);
            }
            else {
                ctx.emissiveRect(p.x - 1, p.y - 1, 3, 2, pal[4]);
                for (let i = 1; i < 5; i++) {
                    const x = p.x - dx * i * 4, y = p.y - dy * i * 4;
                    pixelLine(x - dy * 3, y + dx * 3, x, y, pal[2], 2);
                }
            }
        }
        else {
            fireSprite(p.x, p.y, 2);
            ctx.emissiveRect(p.x - 2, p.y - 2, 4, 4, pal[4]);
            for (let i = 0; i < 6 + rank; i++) {
                const x = p.x - dx * i * 4 - dy * Math.sin(elapsed * 18 + i) * 4, y = p.y - dy * i * 4 + dx * Math.sin(elapsed * 18 + i) * 4;
                ember(x, y, Math.max(1, 4 - i * .38), pal);
                if (i % 3 === 0)
                    sparkPixel(x, y, pal[3], 1);
            }
        }
        for (let i = 1; i < 5; i++) {
            const xx = p.x - dx * i * 5 - dy * Math.sin(elapsed * 12 + i) * 2, yy = p.y - dy * i * 5 + dx * Math.sin(elapsed * 12 + i) * 2;
            ctx.emissiveRect(xx, yy, Math.max(1, 4 - i), 2, color);
        }
        const travelled = Math.max(0, (p.spec.range / Math.max(1, p.spec.speed) - p.life) * p.spec.speed);
        for (let i = 1; i <= 6; i++) {
            const distance = i * 7;
            if (distance > travelled)
                break;
            const xx = p.x - dx * distance - dy * Math.sin(i * 2.1 + elapsed * 10) * 3, yy = p.y - dy * distance + dx * Math.sin(i * 2.1 + elapsed * 10) * 3;
            ctx.save();
            ctx.globalAlpha *= 1 - i / 8;
            if (p.element === 'fuego') {
                if (i % 2 === 0)
                    smokePixel(xx, yy - i * 1.8, 2 + i * .45, .68);
                else
                    sparkPixel(xx, yy, '#ffc163', 1);
            }
            else if (p.element === 'aire') {
                ctx.emissiveRect(xx, yy, 4, 1, '#b8fff0');
                if (i % 2 === 0)
                    sparkPixel(xx, yy, '#e7fff8', 1);
            }
            else if (p.element === 'tierra')
                earthSeed(xx, yy, 2, false);
            else
                dewPixel(xx, yy, 2);
            ctx.restore();
        }
    }
    function drawPixelSpellFx(f) {
        const q = clamp(1 - f.life / f.max, 0, 1), rank = f.rank || 1, sp = SPELLS[f.kind], elem = f.element || sp?.element || (f.kind === 'dash' ? 'aire' : f.kind === 'splash' ? 'agua' : f.kind === 'obsidian_hit' || f.kind === 'obsidian_miss' ? 'tierra' : 'fuego'), pal = FX_PALETTES[elem], rad = f.rmax * q, col = f.color || pal[3];
        ctx.save();
        ctx.globalAlpha = clamp(f.life / f.max, 0, 1);
        if (f.kind === 'cast_gesture' || f.kind === 'element_impact') {
            drawElementFlare(f, elem, pal, q);
            ctx.restore();
            return;
        }
        if (f.kind === 'element_smoke') {
            for (let i = 0; i < 8; i++) {
                const v = hash2(i, Math.floor(f.x)), u = hash2(i, Math.floor(f.y)), ang = i * 2.399;
                smokePixel(f.x + Math.cos(ang) * f.rmax * (.15 + .4 * q) * v, f.y + Math.sin(ang) * f.rmax * .35 * u - q * 28, 2 + q * 5, .7 * (1 - q));
            }
            ctx.restore();
            return;
        }
        elementMotes(elem, f.x, f.y, rank, q, f.rmax, Math.floor(f.x + f.y), f.kind);
        if (['fireball', 'fire_arrow', 'earthquake', 'volcanic', 'stone_armor'].includes(f.kind)) {
            const radius = Math.max(1, rad);
            for (let i = 0; i < 40; i++) {
                const theta = i * Math.PI / 20, xx = f.x + Math.cos(theta) * radius, yy = f.y + Math.sin(theta) * radius;
                rect(xx, yy, 4, 2, pal[2]);
                if (i % 4 === 0)
                    rect(xx + 1, yy - 2, 2, 2, pal[4]);
            }
        }
        if (f.kind === 'earthquake' || f.kind === 'volcanic') {
            const lava = f.kind === 'volcanic';
            for (let i = 0; i < 9 + rank; i++) {
                let x = f.x, y = f.y, angle = i * Math.PI * 2 / (9 + rank) + (f.seed || 0) * .001;
                for (let j = 0; j < 5; j++) {
                    const theta = angle + Math.sin(i * 3 + j * 2) * .24, step = f.rmax * (.14 + .025 * Math.sin(j)) * Math.min(1, q * 2.2), xx = x + Math.cos(theta) * step, yy = y + Math.sin(theta) * step;
                    pixelLine(x, y, xx, yy, '#332922', 5);
                    pixelLine(x, y, xx, yy, lava ? '#ed692d' : '#61955c', 2);
                    if (lava)
                        pixelLine(x, y, xx, yy, '#ffd56a', 1);
                    x = xx;
                    y = yy;
                }
            }
            for (let i = 0; i < 28 + rank * 5; i++) {
                const v = i * 2.399, rr = rad * (.45 + .55 * (i % 7) / 6), x = f.x + Math.cos(v) * rr, y = f.y + Math.sin(v) * rr - Math.sin(q * Math.PI) * 17;
                if (lava)
                    rockPixel(x, y, 2 + (i % 3), FX_PALETTES.fuego);
                else
                    earthSeed(x, y, 2 + (i % 3), i % 4 === 0);
                if (lava)
                    ember(x + 2, y - 3, 2, pal);
                else
                    rect(x + 4, y - 4, 2, 2, pal[3]);
                if (i % 5 === 0)
                    sparkPixel(x, y - 5, pal[3], 2);
            }
        }
        else if (f.kind === 'obsidian_hit' || f.kind === 'obsidian_miss') {
            const n = f.kind === 'obsidian_hit' ? 14 : 4;
            for (let i = 0; i < n; i++) {
                const v = i * 2.399, r = rad * (.45 + (i % 4) * .18), x = f.x + Math.cos(v) * r, y = f.y + Math.sin(v) * r;
                earthSeed(x, y, f.kind === 'obsidian_hit' ? 4 : 2, i % 3 === 0);
            }
            if (f.kind === 'obsidian_hit' && q < .25) {
                ctx.glow(f.x, f.y, 30, '#b26aff', .6);
                ctx.emissiveRect(f.x - 3, f.y - 3, 6, 6, '#eee4fa');
            }
        }
        else if (f.kind === 'frost_cut' || f.kind === 'cyclone') {
            const arc = f.arc || 1.7;
            for (let i = 0; i < 34; i++) {
                const v = f.angle - arc / 2 + i / 33 * arc, rr = f.rmax * (.45 + .55 * q), x = f.x + Math.cos(v) * rr, y = f.y + Math.sin(v) * rr;
                if (elem === 'agua') {
                    waterPixel(x, y, 2 + rank * .25, pal);
                    if (i % 3 === 0)
                        waterPixel(x + Math.cos(v) * 8, y + Math.sin(v) * 8, 1, pal);
                }
                else {
                    rect(x, y, 5, 3, pal[2]);
                    rect(x + 2, y - 1, 3, 1, pal[4]);
                }
            }
        }
        else if (f.kind === 'polar_thrust' || f.kind === 'dash' || f.kind === 'wind_step') {
            const dx = Math.cos(f.angle || 0), dy = Math.sin(f.angle || 0);
            for (let i = 0; i < 25; i++) {
                const r = rad * i / 24, side = Math.sin(i * 2.2) * Math.min(12, f.width || 8);
                const x = f.x + dx * r - dy * side, y = f.y + dy * r + dx * side;
                if (elem === 'agua')
                    waterPixel(x, y, 2, pal);
                else {
                    rect(x, y, 6, 3, FX_PALETTES.aire[2]);
                    rect(x + 2, y, 3, 1, FX_PALETTES.aire[4]);
                }
            }
        }
        else if (f.kind === 'splash') {
            for (let i = 0; i < 8; i++) {
                const v = i * Math.PI / 4;
                waterPixel(f.x + Math.cos(v) * rad, f.y + Math.sin(v) * rad - 4 * Math.sin(q * Math.PI), 2, pal);
            }
        }
        else {
            for (let i = 0; i < 32 + rank * 4; i++) {
                const v = i * 2.399, rr = rad * (.5 + .5 * (i % 5) / 4), x = f.x + Math.cos(v) * rr, y = f.y + Math.sin(v) * rr;
                if (elem === 'fuego')
                    ember(x, y, 2 + rank * .35, pal);
                else if (elem === 'agua')
                    waterPixel(x, y, 2, pal);
                else {
                    rect(x, y, 4, 3, col);
                    rect(x + 1, y, 2, 1, pal[4]);
                }
            }
        }
        ctx.restore();
    }
    function draw() {
        ctx.beginFrame();
        updateCamera();
        const lights = [];
        ctx.impacts.addLights(lights, 3);
        if (player.shield > 0)
            lights.push({ x: player.x, y: player.y, r: 95, color: '#ffc260', power: .6 });
        if (elapsed < (player.windUntil || 0))
            lights.push({ x: player.x, y: player.y, r: 90, color: '#39f5ab', power: .7 });
        if (spellMotion) {
            const a = spellMotion.a;
            lights.push({ x: player.x, y: player.y, r: 145, color: ELEMS[a.element].c, power: 1.05 });
        }
        for (const z of spellZones)
            if (lights.length < 4)
                lights.push({ x: z.x, y: z.y, r: Math.max(100, z.a.radius * 1.8), color: ELEMS[z.a.element].c, power: .85 });
        for (const p of projectiles)
            if (p.spell && lights.length < 5)
                lights.push({ x: p.x, y: p.y, r: 100, color: ELEMS[p.element].c, power: .8 });
        for (const f of fx)
            if (f.kind !== 'element_smoke' && lights.length < 5)
                lights.push({ x: f.x, y: f.y, r: Math.max(80, f.rmax * 1.3), color: f.color || '#ad53ff', power: .6 * clamp(f.life / f.max, 0, 1) });
        if (zone === 'dungeon') {
            const ambientLights = [{ x: player.x, y: player.y, r: 150, color: '#adbded', power: .28 }];
            if (curRoom().type === 'start')
                ambientLights.push({ x: W / 2 - 110, y: H / 2 - 65, r: 74, color: '#52e2e9', power: .54 });
            lights.push(...ambientLights.slice(0, 8 - lights.length));
        }
        if (zone !== 'dungeon') {
            const sources = zone === 'aldea' ? [{ x: 609, y: 179, r: 165, color: '#ff9c59', power: .98 }, { x: 210, y: 220, r: 125, color: '#ffbb70', power: .8 }, { x: 1120, y: 220, r: 140, color: '#ffb86b', power: .8 }, { x: 740, y: 730, r: 150, color: '#ad84ff', power: .64 }, ...[[350, 375], [575, 375], [820, 375], [1175, 375], [260, 519], [950, 519], [1370, 519]].map(([x, y]) => ({ x, y, r: 110, color: '#ffb565', power: .8 }))] : PRE_GATES.flatMap((g, i) => [-1, 1].map(side => ({ x: g.x + side * 64, y: g.y + 47, r: 140, color: '#ffad62', power: .92 + .06 * Math.sin(elapsed * 4 + i + side) })));
            sources.sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y));
            lights.push(...sources.filter(l => visibleArt(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2)).slice(0, 8 - lights.length));
        }
        ctx.beginWorld(zone === 'dungeon' ? .87 : zone === 'pre' ? .78 : .88, lights.map(l => ({ ...l, x: (l.x - cam.x) * zoom, y: (l.y - cam.y) * zoom, r: l.r * zoom })));
        ctx.save();
        ctx.scale(zoom, zoom);
        ctx.translate(-cam.x, -cam.y);
        if (shake > 0)
            ctx.translate(Math.round((Math.random() - .5) * shake), Math.round((Math.random() - .5) * shake));
        if (zone === 'dungeon')
            drawRoom();
        else
            drawHub();
        if (zone === 'dungeon' && curRoom().type === 'start') {
            ctx.save();
            ctx.globalAlpha = .38;
            for (let i = 0; i < 36; i++) {
                const a = i * Math.PI / 18;
                rect(W / 2 + Math.cos(a) * 36, H / 2 + Math.sin(a) * 36, 3, 2, '#ad53ff');
            }
            runeDiamond(W / 2, H / 2, '#7c5cbd', 12);
            ctx.restore();
        }
        ctx.impacts.drawFloor(ctx);
        drawMagicLight();
        drawSpellWorld();
        for (const f of fx)
            drawPixelSpellFx(f);
        ctx.globalAlpha = 1;
        for (const l of loot) {
            const yy = l.y + Math.sin(elapsed * 4) * 2;
            worldSprite(l.item.slot === 'scroll' ? 'scroll_' + SPELLS[l.item.spell].element : ['arma', 'material'].includes(l.item.slot) ? l.item.type : l.item.slot === 'anillo2' ? 'anillo1' : l.item.slot, l.x, yy, 0, .8);
        }
        if (coopMode && !coopHost) {
            const alpha = 1 - Math.exp(-coopRenderDt * 18);
            for (const e of enemies) {
                const p = coopEnemyVisual.get(e.netId);
                if (p) {
                    p.x += (e.x - p.x) * alpha;
                    p.y += (e.y - p.y) * alpha;
                    drawEnemy({ ...e, x: p.x, y: p.y });
                }
                else
                    drawEnemy(e);
            }
        }
        else
            enemies.forEach(drawEnemy);
        drawCoopPeers();
        drawPlayer();
        for (const p of projectiles) {
            if (p.spell) {
                drawMagicProjectile(p);
            }
            else if (p.magic) {
                for (let i = 0; i < 5; i++)
                    rect(p.x - p.vx * .006 * i, p.y - p.vy * .006 * i, 4, 4, p.element ? ELEMS[p.element].c : i < 2 ? '#ffffff' : '#c3d4eb');
            }
            else if (p.arrow) {
                drawArrow(p.x, p.y, Math.atan2(p.vy, p.vx), p.element ? ELEMS[p.element].c : '#c1d5df');
                if (p.perfect) {
                    const a = Math.atan2(p.vy, p.vx);
                    rect(p.x - Math.cos(a) * 7, p.y - Math.sin(a) * 7, 2, 2, '#f4cb70');
                }
            }
            else
                rect(p.x - 3, p.y - 3, 6, 6, p.element ? ELEMS[p.element].c : '#f2dca0');
        }
        for (const p of particles) {
            ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
            rect(p.x, p.y, p.size, p.size, p.color);
        }
        ctx.globalAlpha = 1;
        ctx.impacts.draw(ctx);
        ctx.restore();
        ctx.endWorld();
        drawHud();
        drawSpells();
        drawBagIcon();
        drawToast();
        if (labMode)
            drawLabHud();
    }
    function loop(t) { const dt = Math.min((t - last) / 1000 || 0, .05); last = t; coopRenderDt = dt; update(dt); if (menu === 'inv' && !dragItem && $('drop-menu').hidden && t - invRefreshAt > 180 && (bag.length !== invBagCount || potions !== invPotionCount)) {
        invRefreshAt = t;
        invMenu();
    } draw(); drawFade(); ctx.endFrame(); requestAnimationFrame(loop); }
    window.addEventListener('keydown', e => {
        const k = e.key.toLowerCase();
        if (k === 'f8') {
            e.preventDefault();
            ctx.toggleLighting();
            savePrefs();
            return;
        }
        if (k === 'f9') {
            e.preventDefault();
            ctx.toggleStats();
            return;
        }
        if (k === 'f7') {
            e.preventDefault();
            ctx.toggleBloom();
            savePrefs();
            return;
        }
        if (!$('account-screen').hidden)
            return;
        if (k === 'escape' && menu) {
            e.preventDefault();
            e.stopPropagation();
            if (!e.repeat)
                press(k, false);
            return;
        }
        if (e.target?.closest?.('input,textarea,form'))
            return;
        if (menu === 'inv') {
            if (['tab', 'i', 'escape', 'k', 'u'].includes(k)) {
                e.preventDefault();
                press(k, e.repeat);
            }
            return;
        }
        if (e.target?.closest?.('button') && k !== 'escape' && !(labMode && k === 't'))
            return;
        if (['tab', ' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k))
            e.preventDefault();
        keys[k] = true;
        press(k, e.repeat);
    });
    canvas.addEventListener('mousedown', e => {
        e.preventDefault();
        const r = canvas.getBoundingClientRect(), mx = (e.clientX - r.left) * W / r.width, my = (e.clientY - r.top) * H / r.height;
        mouse.x = mx;
        mouse.y = my;
        mouse.on = true;
        aimAtMouse();
        if (labMode && labReposition && !menu && e.button === 0) {
            const x = clamp(mx / zoom + cam.x, 70, W - 70), y = clamp(my / zoom + cam.y, 85, H - 65), first = enemies[0];
            if (first?.dummy) {
                first.x = first.homeX = x;
                first.y = first.homeY = y;
                first.returnAt = 0;
            }
            else
                labDummy(x, y);
            labReposition = false;
            spellAim = null;
            return;
        }
        if (spellAim && !menu) {
            if (e.button === 2) {
                spellAim = null;
                return;
            }
            if (e.button === 0) {
                const id = spellAim.id;
                castSpell(id, spellTarget(spellSpec(id, learned[id])));
                return;
            }
        }
        if (running && e.button === 0 && my >= H - 60 && my <= H - 16 && mx >= W / 2 - 126 && mx < W / 2 - 126 + 260) {
            const i = Math.floor((mx - (W / 2 - 126)) / 52);
            useSkill(i);
            return;
        }
        if (running && e.button === 0 && mx > 14 && mx < 60 && my > H - 62 && my < H - 6) {
            invMenu();
            return;
        } // clic en la mochila
        if (e.button === 0 && zone !== 'dungeon' && !menu) {
            const h = hoveredHub();
            if (h?.type === 'npc' && near === h.n) {
                ({ herrero, tienda, cofre, elementalista })[h.n.id]();
                return;
            }
        }
        press('mouse' + e.button, false);
    });
    canvas.addEventListener('contextmenu', e => { e.preventDefault(); spellAim = null; labReposition = false; });
    window.addEventListener('mouseup', e => release('mouse' + e.button));
    canvas.addEventListener('wheel', e => { if (!running || menu || fade.dir)
        return; e.preventDefault(); zoom = clamp(Math.round((zoom + (e.deltaY < 0 ? .1 : -.1)) * 10) / 10, 1, 2); updateCamera(); if (mouse.on)
        aimAtMouse(); }, { passive: false });
    canvas.addEventListener('mouseleave', () => { mouse.on = false; });
    canvas.addEventListener('mousemove', e => {
        const r = canvas.getBoundingClientRect();
        mouse.x = (e.clientX - r.left) * W / r.width;
        mouse.y = (e.clientY - r.top) * H / r.height;
        mouse.on = true;
    });
    window.addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys[k] = false; release(k); });
    window.addEventListener('blur', () => { Object.keys(keys).forEach(k => keys[k] = false); if (running && !menu)
        pauseMenu(); });
    $('fs').onclick = e => { setImmersive(!document.body.classList.contains('immersive')); e.currentTarget?.blur(); };
    // --- Persistencia beta: guardado individual, no autoritativo, exclusivamente en zonas seguras.
    const cloud = window.supabase?.createClient('https://flwgyppnjnpmayvgfgif.supabase.co', 'sb_publishable_SnCW3MKxnAudN3Dh7spJkw_Nyd3yP-h', { auth: { storageKey: 'elementum-online-beta-auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    let guestMode = false, guestSaved = '', cloudReady = false, cloudUser = null, cloudRev = 0, cloudLast = '', cloudBusy = null, cloudConflict = false, authBusy = false, recovering = false, entering = false, partyBusy = false, partyState = null, partyCode = '', partyUntil = 0, partyMessage = '';
    const status = t => { $('save-status').hidden = !t; $('save-status').textContent = t; };
    const accountMessage = t => { $('account-message').textContent = t; };
    const clone = v => JSON.parse(JSON.stringify(v));
    function checkpoint() { return clone({ schema: 1, forgeVersion: 1, level, xp, gold, stash, potions, wLv, el, elems, learned, spellSlots, bag, chest, equip, itemId, characterName, marketIds, marketBought }); }
    function restoreCheckpoint(v) {
        if (v && v.schema === 1) {
            v = clone(v);
            const removed = new Set(['stone_wall', 'tornado']);
            if (Array.isArray(v.bag))
                v.bag = v.bag.filter(it => !(it?.slot === 'scroll' && removed.has(it.spell)));
            if (Array.isArray(v.chest))
                v.chest = v.chest.filter(it => !(it?.slot === 'scroll' && removed.has(it.spell)));
            if (v.learned) {
                for (const id of removed)
                    delete v.learned[id];
            }
            if (Array.isArray(v.spellSlots))
                v.spellSlots = v.spellSlots.map(id => removed.has(id) ? null : id);
        }
        if (!v || v.schema !== 1)
            throw Error('Versión de guardado no compatible.');
        const integer = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
        if (!integer(v.level, 1, MAXLVL) || !['xp', 'gold', 'stash', 'potions', 'wLv', 'itemId'].every(k => integer(v[k], 0, 1e9)))
            throw Error('Guardado inválido.');
        if (!Array.isArray(v.bag) || v.bag.length > BAG_MAX || !Array.isArray(v.chest) || v.chest.length > CHEST_MAX || !v.equip || !v.equip.arma || !WEAPONS[v.equip.arma.type])
            throw Error('Inventario incompatible.');
        const allowedSlots = new Set(['arma', ...Object.keys(GEAR), 'scroll', 'material']);
        const validItem = it => !!it && allowedSlots.has(it.slot) && Object.hasOwn(RARITY, it.rarity) && integer(it.tier, 1, 5) && typeof it.name === 'string' && it.name.length <= 150 && it.st && typeof it.st === 'object' && !it.run && (it.slot !== 'arma' || Object.hasOwn(WEAPONS, it.type)) && (it.slot !== 'scroll' || Object.hasOwn(SPELLS, it.spell)) && (it.slot !== 'material' || Object.hasOwn(MATERIALS, it.type));
        if (!v.forgeVersion) {
            const allowed = it => it && allowedSlots.has(it.slot);
            const migrate = it => it && (it.slot === 'arma' || Object.hasOwn(GEAR, it.slot)) ? normalizeEquipment(it) : it;
            v.bag = v.bag.filter(allowed).map(migrate);
            v.chest = v.chest.filter(allowed).map(migrate);
            v.equip = Object.fromEntries(['arma', ...Object.keys(GEAR)].map(slot => [slot, migrate(v.equip[slot] ?? null)]));
            v.gold = Math.min(1e9, v.gold + 30 * v.wLv + 25 * v.wLv * (v.wLv - 1) / 2);
            v.wLv = 0;
        }
        if (![...v.bag, ...v.chest, ...Object.values(v.equip).filter(Boolean)].every(validItem) || Object.keys(v.equip).some(k => k !== 'arma' && !Object.hasOwn(GEAR, k)))
            throw Error('Objetos incompatibles.');
        if (!v.el || !Object.keys(ELEMS).every(k => integer(v.el[k], 0, 10)) || !Array.isArray(v.elems) || v.elems.length !== 2 || v.elems.some(k => k !== null && !Object.hasOwn(ELEMS, k)))
            throw Error('Elementos incompatibles.');
        if (!v.learned || Object.entries(v.learned).some(([k, n]) => !Object.hasOwn(SPELLS, k) || !integer(n, 1, 5)) || !Array.isArray(v.spellSlots) || v.spellSlots.length !== 5 || v.spellSlots.some(k => k !== null && !Object.hasOwn(v.learned, k)))
            throw Error('Hechizos incompatibles.');
        characterName = typeof v.characterName === 'string' ? v.characterName.slice(0, 24) : 'Aventurero';
        marketIds = Array.isArray(v.marketIds) && v.marketIds.length === 4 && v.marketIds.every(id => Object.hasOwn(SPELLS, id) && SPELLS[id].kind !== 'heal') && new Set(v.marketIds.map(id => SPELLS[id].element)).size === 4 ? v.marketIds.slice() : [];
        marketBought = Array.isArray(v.marketBought) ? v.marketBought.filter(id => marketIds.includes(id)) : [];
        level = v.level;
        xp = v.xp;
        gold = v.gold;
        stash = v.stash;
        potions = v.potions;
        wLv = v.wLv;
        el = clone(v.el);
        elems = clone(v.elems);
        learned = clone(v.learned);
        spellSlots = clone(v.spellSlots);
        bag = clone(v.bag);
        chest = clone(v.chest);
        equip = clone(v.equip);
        wpn = equip.arma.type;
        itemId = Math.max(v.itemId, 0, ...[...bag, ...chest, ...Object.values(equip).filter(Boolean)].map(i => Number(i.id) || 0));
        player.speed = 210 + 5 * (level - 1);
        recalc();
        player.hp = player.maxHp;
        player.mana = player.maxMana;
        updateHud();
    }
    function showAccount(message, logged = false) {
        running = false;
        menu = 'account';
        cancelAttack();
        Object.keys(keys).forEach(k => keys[k] = false);
        $('account-screen').hidden = false;
        $('account-form').hidden = logged;
        $('account-signout').hidden = !logged;
        $('account-guest').hidden = logged || recovering;
        $('account-lab').hidden = true;
        $('guest-explain').hidden = logged || recovering;
        $('account-password').value = '';
        $('account-retry').hidden = recovering;
        $('account-register').hidden = recovering;
        $('account-recover').hidden = recovering;
        $('account-resend').hidden = recovering;
        $('account-login').textContent = recovering ? 'Cambiar contraseña' : 'Iniciar sesión';
        accountMessage(message);
        status('');
    }
    function authLock(b) { authBusy = b; for (const id of ['account-login', 'account-register', 'account-recover', 'account-resend', 'account-signout', 'account-guest', 'account-lab', 'account-retry'])
        $(id).disabled = b; }
    function redirectHere() { return 'https://maurisho.github.io/Elementum/'; }
    const GUEST_KEY = 'elementum-guest-v1';
    function saveGuest() { if (labMode || !guestMode || zone === 'dungeon')
        return false; try {
        const data = JSON.stringify(checkpoint());
        if (data !== guestSaved) {
            localStorage.setItem(GUEST_KEY, data);
            guestSaved = data;
        }
        status('Invitado · guardado local');
        return true;
    }
    catch (e) {
        status('Invitado · guardado local no disponible');
        return false;
    } }
    function startGuest() { if (authBusy || recovering || cloudUser)
        return; guestMode = true; cloudReady = false; guestSaved = ''; reset(); let warning = false; try {
        const raw = localStorage.getItem(GUEST_KEY);
        if (raw) {
            restoreCheckpoint(JSON.parse(raw));
            guestSaved = JSON.stringify(checkpoint());
        }
    }
    catch (e) {
        reset();
        warning = true;
    } $('account-screen').hidden = true; resume(); if (warning) {
        status('Invitado · no se pudo recuperar el guardado local');
    }
    else
        saveGuest(); }
    function leaveGuest() { if (!guestMode)
        return; if (zone !== 'dungeon')
        saveGuest(); guestMode = false; guestSaved = ''; reset(); showAccount('Iniciá sesión o jugá sin cuenta.'); }
    async function loadAccount(user) {
        if (guestMode) {
            saveGuest();
            guestMode = false;
            guestSaved = '';
        }
        if (coopMode)
            stopCoop();
        cloudReady = false;
        cloudUser = user;
        cloudRev = 0;
        cloudLast = '';
        cloudConflict = false;
        partyState = null;
        partyCode = '';
        partyUntil = 0;
        partyMessage = '';
        showAccount('Cargando tu personaje…', true);
        try {
            const { data, error } = await cloud.from('elementum_solo_saves').select('state,revision').eq('user_id', user.id).maybeSingle();
            if (error)
                throw error;
            reset();
            if (data) {
                restoreCheckpoint(data.state);
                cloudRev = data.revision;
                cloudLast = JSON.stringify(data.state);
            }
            cloudReady = true;
            if (!data && !await saveSafe())
                throw Error('No se pudo crear el guardado.');
            $('account-screen').hidden = true;
            menu = null;
            resume();
            status('Guardado en la nube · sesión recordada');
        }
        catch (e) {
            cloudReady = false;
            showAccount('No se pudo cargar el progreso. Comprobá la conexión y la configuración de Supabase. No se sobrescribió tu guardado.', true);
        }
    }
    async function saveSafe() {
        if (labMode || coopMode)
            return false;
        if (!cloudReady || !cloudUser || cloudConflict || zone === 'dungeon')
            return false;
        if (cloudBusy) {
            await cloudBusy;
            await Promise.resolve();
            return cloudReady && !cloudConflict && zone !== 'dungeon' ? (JSON.stringify(checkpoint()) === cloudLast || saveSafe()) : false;
        }
        const state = checkpoint(), encoded = JSON.stringify(state);
        if (cloudRev && encoded === cloudLast)
            return true;
        const userId = cloudUser.id, rev = cloudRev;
        status('Guardando…');
        cloudBusy = (async () => {
            try {
                const q = cloud.from('elementum_solo_saves');
                const result = rev ? await q.update({ state, revision: rev + 1, updated_at: new Date().toISOString() }).eq('user_id', userId).eq('revision', rev).select('revision').maybeSingle() : await q.insert({ user_id: userId, state, revision: 1 }).select('revision').single();
                if (result.error) {
                    if (result.error.code === '23505')
                        cloudConflict = true;
                    throw result.error;
                }
                if (!result.data) {
                    cloudConflict = true;
                    throw Error('Conflicto de guardado');
                }
                cloudRev = result.data.revision;
                cloudLast = encoded;
                status('Guardado en la nube');
                return true;
            }
            catch (e) {
                status(cloudConflict ? 'Guardado en conflicto · iniciá sesión de nuevo' : 'Sin conexión · guardado pendiente');
                if (cloudConflict) {
                    cloudReady = false;
                    showAccount('La cuenta se modificó desde otra sesión. Cerrá sesión y volvé a entrar para cargar la versión actual. No se sobrescribió el progreso.', true);
                }
                return false;
            }
        })();
        const result = await cloudBusy;
        cloudBusy = null;
        return result;
    }
    async function enterCloudDungeon() {
        if (guestMode) {
            if (fade.dir)
                return;
            saveGuest();
            transition(() => { room = 1; runXp = 0; goZone('dungeon'); });
            return;
        }
        if (coopMode) {
            if (!coopHost) {
                note('El anfitrión inicia la mazmorra.');
                return;
            }
            if (!coopPeers.length) {
                note('Esperá a que tus amigos entren al mundo cooperativo.');
                return;
            }
            transition(() => { room = 1; runXp = 0; coopAwards = []; goZone('dungeon'); });
            return;
        }
        if (entering || !cloudReady || fade.dir)
            return;
        entering = true;
        running = false;
        cancelAttack();
        Object.keys(keys).forEach(k => keys[k] = false);
        try {
            const saved = await saveSafe();
            if (cloudReady) {
                running = true;
                if (saved) {
                    transition(() => { room = 1; runXp = 0; goZone('dungeon'); });
                }
                else
                    note('No se pudo guardar. Reintentá antes de entrar.');
            }
        }
        finally {
            entering = false;
        }
    }
    async function leaveAccount() {
        if (authBusy)
            return;
        if (coopMode)
            stopCoop();
        authLock(true);
        try {
            if (cloudReady && zone !== 'dungeon' && !await saveSafe()) {
                note('No se pudo guardar. Reintentá.');
                return;
            }
            if (cloudBusy)
                await cloudBusy;
            const { error } = await cloud.auth.signOut({ scope: 'local' });
            if (error)
                throw error;
            cloudReady = false;
            cloudUser = null;
            cloudRev = 0;
            cloudLast = '';
            recovering = false;
            partyState = null;
            partyCode = '';
            partyUntil = 0;
            reset();
            showAccount('Sesión cerrada.');
        }
        catch (e) {
            if ($('account-screen').hidden)
                note('No se pudo cerrar sesión.');
            else
                accountMessage('No se pudo cerrar sesión. Reintentá.');
        }
        finally {
            authLock(false);
        }
    }
    async function accountAction(kind) {
        if (authBusy || !cloud)
            return;
        const email = $('account-email').value.trim(), password = $('account-password').value;
        if (kind === 'recover' || kind === 'resend') {
            if (!$('account-email').checkValidity()) {
                accountMessage('Ingresá un correo válido.');
                return;
            }
        }
        else if (!$('account-form').reportValidity())
            return;
        if ((kind === 'register' || recovering) && password.length < 8) {
            accountMessage('La contraseña debe tener al menos 8 caracteres.');
            return;
        }
        authLock(true);
        accountMessage('Conectando…');
        try {
            if (kind === 'resend') {
                const { error } = await cloud.auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirectHere() } });
                if (error)
                    throw error;
                accountMessage('Si hay un registro pendiente, se solicitó otro correo de confirmación. Revisá también spam.');
            }
            else if (kind === 'recover') {
                const { error } = await cloud.auth.resetPasswordForEmail(email, { redirectTo: redirectHere() });
                if (error)
                    throw error;
                accountMessage('Si existe una cuenta, recibirás un correo de recuperación.');
            }
            else if (recovering) {
                const { error } = await cloud.auth.updateUser({ password });
                if (error)
                    throw error;
                recovering = false;
                const { data } = await cloud.auth.getUser();
                if (!data.user)
                    throw Error('Sin sesión');
                await loadAccount(data.user);
            }
            else {
                const result = kind === 'register' ? await cloud.auth.signUp({ email, password, options: { emailRedirectTo: redirectHere() } }) : await cloud.auth.signInWithPassword({ email, password });
                if (result.error)
                    throw result.error;
                if (result.data.session && result.data.user)
                    await loadAccount(result.data.user);
                else
                    accountMessage('El registro requiere confirmación según la configuración actual del servidor. Si no recibís el correo, contactá al administrador.');
            }
        }
        catch (e) {
            const code = e?.code || '', msg = String(e?.message || '').toLowerCase();
            if (code === 'email_not_confirmed')
                accountMessage('Tu correo todavía no está confirmado. Usá Reenviar correo de confirmación.');
            else if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || e?.status === 429 || msg.includes('rate limit'))
                accountMessage('Se alcanzó el límite de solicitudes. Esperá antes de reenviar el correo.');
            else if (code === 'email_address_not_authorized' || msg.includes('not authorized') || msg.includes('not allowed') || msg.includes('error sending'))
                accountMessage('El servicio de correo no pudo enviar la confirmación. Contactá al administrador.');
            else if (code === 'invalid_credentials')
                accountMessage('Correo o contraseña incorrectos, o cuenta aún no confirmada.');
            else
                accountMessage('No se pudo completar la operación. Revisá tus datos y la conexión.');
        }
        finally {
            $('account-password').value = '';
            authLock(false);
        }
    }
    // --- Grupo privado: solo vestíbulo. No hay sincronización del mundo ni del combate aún.
    const partyErrors = { ALREADY_IN_PARTY: 'Ya pertenecés a un grupo.', PARTY_FULL: 'El grupo está completo.', HOST_REQUIRED: 'Solo el anfitrión puede invitar.', INVALID_INVITE: 'Invitación inválida, utilizada o vencida.', AUTH_REQUIRED: 'Iniciá sesión de nuevo.' };
    function renderParty() {
        if (menu !== 'party' || !cloudReady)
            return;
        const p = partyState, member = !!p?.in_party, host = !!p?.host, validCode = partyCode && Date.now() < partyUntil;
        const html = '<div style="text-align:left;max-width:470px;margin:auto"><p>Grupo privado · beta cooperativa. Todos deben pulsar Entrar al mundo cooperativo. El anfitrión dirige las mazmorras. Las recompensas de prueba no se guardan.</p>' +
            '<p><b>' + (!p ? 'Consultando grupo…' : member ? 'Miembros del grupo: ' + Number(p.members) + ' / 4 · ' + (host ? 'Anfitrión' : 'Invitado') : 'Sin grupo · partida individual') + '</b></p>' +
            (member ? (host && validCode ? '<label for="party-code">Invitación de un solo uso (15 minutos)</label><input id="party-code" readonly style="width:100%;font-size:11px" value="' + escHtml(partyCode) + '"><button id="party-copy" type="button">Copiar invitación</button><p>Compartila únicamente con el amigo que quieras invitar. Crear otra invalida esta.</p>' : '') : '<label for="party-join-code">Invitación de un amigo</label><input id="party-join-code" maxlength="64" autocomplete="off" spellcheck="false" style="width:100%" placeholder="Pegá el código privado">') +
            '<p role="status">' + escHtml(partyMessage) + '</p></div>';
        const opts = [...(!p ? [] : member ? [...(host ? [{ l: 'Generar invitación', off: partyBusy || p.members >= 4, f: () => partyAction('invite') }] : []), { l: 'Entrar al mundo cooperativo', off: partyBusy, f: () => startCoop(host) }, { l: host ? 'Cerrar grupo' : 'Salir del grupo', off: partyBusy, f: () => partyAction('leave') }] : [{ l: 'Crear grupo privado', off: partyBusy, f: () => partyAction('create') }, { l: 'Unirme con invitación', off: partyBusy, f: () => partyAction('join') }]), { l: 'Actualizar', off: partyBusy, f: () => partyAction('status') }, { l: 'Volver', f: pauseMenu }];
        modal('Grupo privado', 'Máximo 4 jugadores · Solo invitaciones', opts, html);
        if (validCode && host) {
            $('party-copy').onclick = async () => { try {
                await navigator.clipboard.writeText(partyCode);
                partyMessage = 'Invitación copiada.';
            }
            catch (e) {
                $('party-code').select();
                partyMessage = 'Seleccioná y copiá el código manualmente.';
            } renderParty(); };
        }
    }
    async function partyAction(action) {
        if (partyBusy || !cloudReady || menu !== 'party')
            return;
        const joinCode = action === 'join' ? $('party-join-code').value.trim().toLowerCase() : null;
        if (action === 'join' && !/^[0-9a-f]{64}$/.test(joinCode)) {
            partyMessage = 'Pegá una invitación válida de 64 caracteres.';
            renderParty();
            return;
        }
        partyBusy = true;
        partyMessage = 'Conectando…';
        const userId = cloudUser.id;
        renderParty();
        try {
            const { data, error } = await cloud.rpc('elementum_party_' + action, action === 'join' ? { invite_code: joinCode } : {});
            if (error)
                throw error;
            if (cloudUser?.id !== userId)
                return;
            if (action === 'invite') {
                partyCode = data.code;
                partyUntil = Date.now() + data.expires_in * 1000;
                partyMessage = 'Invitación creada.';
            }
            else {
                partyState = data;
                partyMessage = action === 'join' ? 'Te uniste al grupo.' : action === 'create' ? 'Grupo creado.' : action === 'leave' ? 'Saliste del grupo.' : '';
                if (!data.in_party || !data.host) {
                    partyCode = '';
                    partyUntil = 0;
                }
            }
        }
        catch (e) {
            partyMessage = partyErrors[e?.message] || 'No se pudo consultar el grupo. Verificá que el SQL de grupos privados esté instalado.';
        }
        finally {
            partyBusy = false;
            if (cloudUser?.id === userId && menu === 'party')
                renderParty();
        }
    }
    function openParty() { if (!cloudReady || zone === 'dungeon')
        return; menu = 'party'; partyMessage = ''; renderParty(); partyAction('status'); }
    // --- Mundo cooperativo temporal, autoridad del anfitrión (no modifica guardados).
    let coopMode = false, coopHost = false, coopBackup = null, coopBusy = false, coopSession = '', coopParty = '', coopWorldKey = '', coopRoomSerial = 0, coopEnemySerial = 0, coopSeq = 0, coopEvents = [], coopAcks = {}, coopAwards = [], coopReceived = new Set(), coopPeers = [], coopLastOk = 0, coopLastHost = 0, coopXpTotal = 0, coopXpApplied = 0, coopRenderDt = 1 / 60, coopRtt = 0, coopEnemyVisual = new Map();
    const coopKey = () => coopSession + ':' + coopRoomSerial;
    const coopPose = () => ({ session: coopSession, alias: characterName, zone, key: coopHost ? coopKey() : coopWorldKey, x: Math.round(player.x), y: Math.round(player.y), faceX: player.faceX, faceY: player.faceY, weapon: wpn, shield: !!equip.mano2, moving: !!(keys.w || keys.a || keys.s || keys.d || keys.arrowup || keys.arrowdown || keys.arrowleft || keys.arrowright), attack: !!attackAnim, free: BAG_MAX - bag.length, events: coopHost ? [] : coopEvents });
    function coopSnapshot() { return { session: coopSession, key: coopKey(), zone, room, cx, cy, map: zone === 'dungeon' ? map.map(row => row.map(r => r ? { x: r.x, y: r.y, type: r.type, seed: r.seed, broken: r.broken, state: r.state, seen: r.seen, cleared: r.cleared, n: r.n, wave: r.wave, waves: r.waves, rewarded: r.rewarded, loot: r.x === cx && r.y === cy ? r.loot : [] } : null)) : null, enemies: zone === 'dungeon' ? enemies : [], xp: runXp, completedXp: coopXpTotal, acks: coopAcks, awards: coopAwards }; }
    function validPeer(p) { return p && ['aldea', 'pre', 'dungeon'].includes(p.zone) && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 1500 && p.y >= 0 && p.y <= 900 && Number.isFinite(p.faceX) && Number.isFinite(p.faceY) && typeof p.session === 'string' && p.session.length < 100; }
    async function startCoop(host) {
        if (coopMode || partyBusy || !cloudReady || zone === 'dungeon')
            return;
        partyBusy = true;
        try {
            if (!await saveSafe()) {
                partyMessage = 'No se pudo guardar antes de entrar.';
                return;
            }
            coopBackup = checkpoint();
            coopMode = true;
            coopHost = host;
            coopSession = crypto.randomUUID();
            coopParty = '';
            coopRoomSerial = 0;
            coopEnemySerial = 0;
            coopSeq = 0;
            coopEvents = [];
            coopAcks = {};
            coopAwards = [];
            coopReceived = new Set();
            coopPeers = [];
            coopWorldKey = '';
            coopEnemyVisual.clear();
            coopRtt = 0;
            coopXpTotal = 0;
            coopXpApplied = 0;
            coopLastOk = Date.now();
            coopLastHost = Date.now();
            goZone('aldea');
            resume();
            status('Cooperativo de prueba · sin guardado');
            syncCoop();
        }
        finally {
            partyBusy = false;
            if (!coopMode && menu === 'party')
                renderParty();
        }
    }
    function stopCoop() {
        if (!coopMode)
            return;
        const backup = coopBackup;
        coopMode = false;
        coopHost = false;
        coopBackup = null;
        coopSession = '';
        coopParty = '';
        coopPeers = [];
        coopEvents = [];
        coopAwards = [];
        coopWorldKey = '';
        coopAcks = {};
        coopReceived.clear();
        coopEnemyVisual.clear();
        reset();
        if (backup)
            restoreCheckpoint(backup);
        status('Guardado individual restaurado');
    }
    function processCoopPeers() {
        if (zone !== 'dungeon' || !coopHost)
            return;
        const key = coopKey();
        for (const peer of coopPeers) {
            const p = peer.pose;
            if (p.zone !== 'dungeon' || p.key !== key)
                continue;
            if (curRoom().type === 'treasure' && !curRoom().rewarded && Math.hypot(p.x - W / 2, p.y - H / 2) < 65) {
                const rr = curRoom();
                rr.prize = rr.prize || (rewardItem(Math.min(3, room)));
                rr.prize.run = true;
                loot.push({ x: W / 2, y: H / 2, item: rr.prize });
                rr.rewarded = true;
                rr.state = 'completada';
                rr.cleared = true;
            }
            let ack = coopAcks[peer.id];
            if (!ack || ack.session !== p.session)
                ack = { session: p.session, seq: 0 };
            let applied = 0;
            for (const ev of (Array.isArray(p.events) ? p.events.slice(0, 24) : [])) {
                if (!Number.isSafeInteger(ev.seq) || ev.seq <= ack.seq)
                    continue;
                ack.seq = ev.seq;
                if (ev.key !== key || applied >= 24)
                    continue;
                if (ev.kind === 'prop') {
                    breakProps(prop => prop.id === ev.id && Math.hypot(prop.x - p.x, prop.y - p.y) < 700, Math.atan2(p.faceY, p.faceX));
                    applied++;
                    continue;
                }
                const a = Object.hasOwn(SPELLS, ev.spell) && Number.isInteger(ev.rank) && ev.rank >= 1 && ev.rank <= 5 ? spellSpec(ev.spell, ev.rank) : null;
                if (a) {
                    if (!a.weapons.includes(p.weapon) || !Number.isFinite(ev.x) || !Number.isFinite(ev.y) || ev.x < 0 || ev.x > W || ev.y < 0 || ev.y > H || Math.hypot(ev.x - p.x, ev.y - p.y) > 700)
                        continue;
                    a.remoteScale = clamp(Number(ev.scale) || 1, 1, 5);
                    if (ev.kind === 'heal' && a.kind === 'heal') {
                        const amount = clamp(Number(ev.amount) || 0, 0, a.heal * a.remoteScale / Math.max(1, Math.ceil(a.duration / a.tick))), shield = a.shield * a.remoteScale;
                        if (Math.hypot(player.x - ev.x, player.y - ev.y) <= a.radius)
                            applySpellHeal(amount, shield, a.shieldTime);
                        shareSpellHeal(ev.x, ev.y, a.radius, amount, shield, a.shieldTime, peer.id);
                        applied++;
                        continue;
                    }
                    if (ev.kind === 'wall' && a.kind === 'wall') {
                        spellWalls.push({ a, x: ev.x, y: ev.y, ang: Math.atan2(ev.y - p.y, ev.x - p.x) + Math.PI / 2, life: a.duration, hit: new Set() });
                        applied++;
                        continue;
                    }
                    const e = enemies.find(e => e.netId === ev.enemy && e.hp > 0);
                    if (!e || Math.hypot(e.x - p.x, e.y - p.y) > 700 || !Number.isFinite(ev.damage) || ev.damage < 0)
                        continue;
                    if (ev.noBurn)
                        a.burn = 0;
                    spellEffect(e, a, ev.x, ev.y, Math.min(150, ev.damage));
                    if (a.kind === 'vortex')
                        displaceEnemy(e, ev.x, ev.y, -a.pull * a.tick);
                    applied++;
                }
                else {
                    if (!Number.isFinite(ev.damage) || ev.damage <= 0)
                        continue;
                    const e = enemies.find(e => e.netId === ev.enemy && e.hp > 0);
                    if (!e || Math.hypot(e.x - p.x, e.y - p.y) > 700)
                        continue;
                    hit(e, Math.min(150, ev.damage), false, null, Math.atan2(e.y - p.y, e.x - p.x), p.weapon);
                    applied++;
                }
            }
            coopAcks[peer.id] = ack;
            let free = clamp(Number(p.free) || 0, 0, BAG_MAX) - coopAwards.filter(a => a.item && a.user === peer.id && a.session === p.session && !(Array.isArray(p.received) && p.received.includes(a.id))).length;
            for (let i = loot.length - 1; i >= 0 && free > 0 && coopAwards.length < 160; i--) {
                const l = loot[i];
                if (l.dropped || Math.hypot(l.x - p.x, l.y - p.y) >= 27)
                    continue;
                const it = loot.splice(i, 1)[0].item;
                coopAwards.push({ id: crypto.randomUUID(), user: peer.id, session: p.session, item: it });
                free--;
            }
        }
        coopAwards = coopAwards.filter(a => !coopPeers.some(peer => peer.id === a.user && peer.pose.session === a.session && Array.isArray(peer.pose.received) && peer.pose.received.includes(a.id)));
        killCheck();
    }
    function applyCoopWorld(w) {
        if (!w || typeof w.key !== 'string' || !['aldea', 'pre', 'dungeon'].includes(w.zone))
            return;
        if (w.zone === 'dungeon' && (!Array.isArray(w.map) || !Array.isArray(w.enemies) || !Number.isInteger(w.cx) || !Number.isInteger(w.cy) || !w.map[w.cy]?.[w.cx]))
            return;
        const changing = w.zone === 'dungeon' && (zone !== 'dungeon' || coopWorldKey !== w.key);
        if (w.zone === 'dungeon') {
            if (changing) {
                gateTimes.clear();
                ctx.impacts.clear();
                spellAim = null;
                spellZones = [];
                spellWalls = [];
                spellTexts = [];
                spellMotion = null;
                spellTrails = [];
                fallingFx = [];
                coopEnemyVisual.clear();
                menu = null;
                close();
                zone = 'dungeon';
                WW = W;
                WH = H;
                player.x = W / 2;
                player.y = H / 2 + 80;
                player.roll = null;
                cancelAttack();
                projectiles = [];
                particles = [];
                fx = [];
                fade.dir = 0;
                fade.a = 0;
                near = null;
            }
            room = w.room;
            cx = w.cx;
            cy = w.cy;
            map = w.map;
            const previousHp = new Map(enemies.map(e => [e.netId, e.hp]));
            const visual = new Map();
            for (const e of w.enemies) {
                if (!changing && previousHp.has(e.netId) && e.hp < previousHp.get(e.netId) && ctx.impacts.flashAmount(e.netId) === 0)
                    impactVisual(e, null, false);
                const prev = coopEnemyVisual.get(e.netId);
                visual.set(e.netId, prev ? { x: prev.x, y: prev.y } : { x: e.x, y: e.y });
            }
            coopEnemyVisual = visual;
            enemies = w.enemies;
            loot = curRoom().loot;
            runXp = Number(w.xp) || 0;
        }
        else if (zone === 'dungeon') {
            coopEnemyVisual.clear();
            goZone(w.zone, 'dungeon');
            runXp = 0;
            resume();
        }
        coopWorldKey = w.key;
        const total = Number(w.completedXp) || 0;
        if (Number.isSafeInteger(total) && total >= coopXpApplied && total <= 1000000) {
            const delta = total - coopXpApplied;
            coopXpApplied = total;
            if (delta)
                applyXp(delta);
        }
        const ack = w.acks?.[cloudUser.id];
        if (ack?.session === coopSession)
            coopEvents = coopEvents.filter(e => e.seq > ack.seq);
        const awards = Array.isArray(w.awards) ? w.awards : [];
        for (const a of awards) {
            if (a.user !== cloudUser.id || a.session !== coopSession || coopReceived.has(a.id))
                continue;
            if (a.kind === 'heal') {
                applySpellHeal(clamp(Number(a.amount) || 0, 0, 500), clamp(Number(a.shield) || 0, 0, 1000), clamp(Number(a.time) || 0, 0, 10));
                coopReceived.add(a.id);
                continue;
            }
            if (bag.length >= BAG_MAX || !a.item)
                continue;
            const it = clone(a.item);
            it.id = ++itemId;
            it.run = true;
            bag.push(it);
            coopReceived.add(a.id);
            sfx('pick');
        }
        coopReceived = new Set([...coopReceived].filter(id => awards.some(a => a.id === id)));
    }
    async function syncCoop() {
        if (!coopMode || coopBusy || !cloudReady)
            return;
        coopBusy = true;
        const session = coopSession;
        try {
            const sent = performance.now();
            const pose = coopPose();
            pose.received = [...coopReceived];
            const { data, error } = await cloud.rpc('elementum_coop_sync', { pose_data: pose, world_data: coopHost ? coopSnapshot() : null });
            if (!coopMode || session !== coopSession)
                return;
            if (error)
                throw error;
            if (!data?.in_party || (coopParty && data.party_id !== coopParty) || data.host !== coopHost) {
                stopCoop();
                resume();
                note('El grupo privado ya no está disponible.');
                return;
            }
            coopParty = data.party_id;
            coopLastOk = Date.now();
            const rtt = performance.now() - sent;
            coopRtt = coopRtt ? coopRtt * .8 + rtt * .2 : rtt;
            const old = new Map(coopPeers.map(p => [p.id, p]));
            coopPeers = (Array.isArray(data.peers) ? data.peers : []).filter(p => validPeer(p.pose)).map(p => { const prev = old.get(p.id), same = prev && prev.pose.zone === p.pose.zone && prev.pose.key === p.pose.key; return { ...p, rx: same ? prev.rx : p.pose.x, ry: same ? prev.ry : p.pose.y }; });
            if (coopHost)
                processCoopPeers();
            else if (data.world) {
                coopLastHost = Date.now();
                applyCoopWorld(data.world);
            }
            else if (Date.now() - coopLastHost > 12000) {
                stopCoop();
                resume();
                note('El anfitrión no está conectado al mundo cooperativo.');
                return;
            }
        }
        catch (e) {
            if (coopMode && session === coopSession && Date.now() - coopLastOk > 12000) {
                stopCoop();
                resume();
                note('Conexión cooperativa perdida. Tu guardado individual está a salvo.');
            }
        }
        finally {
            coopBusy = false;
        }
    }
    function drawCoopPeers() {
        if (!coopMode)
            return;
        let n = 0;
        for (const peer of coopPeers) {
            const p = peer.pose;
            n++;
            if (p.zone !== zone || (zone === 'dungeon' && p.key !== (coopHost ? coopKey() : coopWorldKey)))
                continue;
            const alpha = 1 - Math.exp(-coopRenderDt * 16);
            peer.rx += (p.x - peer.rx) * alpha;
            peer.ry += (p.y - peer.ry) * alpha;
            const x = peer.rx, y = peer.ry, a = Math.atan2(p.faceY, p.faceX);
            heroSprite(x, y, p);
            if (p.attack && Object.hasOwn(WEAPONS, p.weapon)) {
                if (p.weapon === 'arco')
                    worldSprite(p.weapon, x + Math.cos(a) * 9, y - 7 + Math.sin(a) * 9, a + Math.PI / 4, 1, 10, 12);
                else
                    heldRig(p.weapon, x, y, a, 8);
            }
            if (p.attack && p.shield)
                worldSprite('mano2', x + Math.sin(a) * 14, y - Math.cos(a) * 14, 0, .8);
            if (p.attack)
                rect(x + Math.cos(a) * 23, y + Math.sin(a) * 23, 4, 4, '#e7bd72');
            label(typeof p.alias === 'string' && /^[\p{L}\p{N} _-]{2,24}$/u.test(p.alias) ? p.alias : peer.host ? 'Anfitrión' : 'Compañero ' + n, x, y - 42);
        }
    }
    setInterval(syncCoop, 120);
    // --- Laboratorio aislado: nunca utiliza ni escribe partidas guardadas.
    function labRecord(d, element, continuous = false, e = enemies[0]) { labTotal += d; labLast += d; if (!continuous) {
        labHitCount++;
        spellTexts.push({ x: e?.x || W / 2, y: (e?.y || H / 2) - 30, text: '-' + d.toFixed(1), color: element ? ELEMS[element].c : '#eee', life: .8 });
    } labLastAt = elapsed; }
    function labDummy(x = W / 2, y = H / 2 - 55, append = false) { if (!append)
        enemies = []; enemies.push({ dummy: true, netId: 'dummy' + enemies.length, x, y, homeX: x, homeY: y, r: 22, hp: 1000, maxHp: 1000, speed: 0, phase: 0, burn: 0, slow: 0, stun: 0, weaken: 0, returnAt: 0, lastHit: 0, elite: false }); }
    function labSelect(id, rank, weapon) { labSpell = id; labRank = rank; const a = spellSpec(id, rank); wpn = weapon && Object.hasOwn(WEAPONS, weapon) ? weapon : a.weapons.includes(wpn) ? wpn : a.weapons[0]; equip.arma = { ...startWeapon(), type: wpn, name: WEAPONS[wpn].n }; learned[id] = rank; spellSlots = [id, null, null, null, null]; recalc(); cancelAttack(); spellAim = null; spellZones = []; spellWalls = []; projectiles = []; fx = []; spellTexts = []; spellMotion = null; spellTrails = []; fallingFx = []; player.windUntil = 0; for (const e of enemies || []) {
        if (e.dummy) {
            e.burn = e.burnDps = e.slow = e.slowFactor = e.stun = e.weaken = e.weakenFactor = 0;
        }
    } labLast = labHitCount = 0; spellCd[id] = 0; }
    function labClear() { ctx.impacts.clear(); spellZones = []; spellWalls = []; projectiles = []; fx = []; particles = []; spellTexts = []; spellAim = null; labReposition = false; spellMotion = null; spellTrails = []; fallingFx = []; player.windUntil = 0; labTotal = labLast = labHitCount = 0; labLastAt = 0; labLog = []; spellCd = {}; player.hp = player.maxHp; player.mana = player.maxMana; player.shield = 0; player.shieldT = 0; player.thorns = 0; labDummy(); }
    function startLab() {
        if (!TESTER || authBusy || cloudUser || guestMode || coopMode)
            return;
        labMode = true;
        labOverrides = {};
        labFree = true;
        labGuide = true;
        labSpell = 'fireball';
        labRank = 1;
        reset();
        bag = [];
        chest = [];
        level = 1;
        xp = gold = stash = potions = wLv = 0;
        el = { fuego: 1, agua: 1, tierra: 1, aire: 1 };
        elems = [null, null];
        learned = Object.fromEntries(SPELL_IDS.map(id => [id, 1]));
        recalc();
        player.speed = 210;
        zone = 'dungeon';
        WW = W;
        WH = H;
        map = Array.from({ length: 9 }, () => Array(9).fill(null));
        cx = cy = 4;
        map[4][4] = { x: 4, y: 4, type: 'start', state: 'completada', seen: true, cleared: true, n: 0, wave: 0, waves: 0, loot: [], rewarded: false };
        loot = map[4][4].loot;
        player.x = W / 2;
        player.y = H / 2 + 100;
        labSelect(labSpell, labRank);
        labClear();
        $('account-screen').hidden = true;
        resume();
        status('Modo tester · sin guardado');
        note('T · editar todos los hechizos');
    }
    function leaveLab() { if (!labMode)
        return; labMode = false; labOverrides = {}; labReposition = false; reset(); if (TESTER) {
        startLab();
        return;
    } showStart(); }
    function labMenu() {
        if (!labMode)
            return;
        menu = 'lab';
        const a = spellSpec(labSpell, labRank), base = SPELLS[labSpell];
        const fields = Object.keys(SPELL_FIELDS).filter(k => ['mana', 'cd', 'damage', 'range', 'radius'].includes(k) || Object.hasOwn(base, k) || base.up.some(u => Object.hasOwn(u, k)));
        const options = (xs, selected) => xs.map(([id, n]) => '<option value="' + escHtml(id) + '" ' + (String(id) === String(selected) ? 'selected' : '') + '>' + escHtml(n) + '</option>').join('');
        const html = '<div class="lab-grid"><section><label>Hechizo<select id="lab-spell">' + options(SPELL_IDS.map(id => [id, ELEMS[SPELLS[id].element].n + ' · ' + SPELLS[id].n]), labSpell) + '</select></label><label>Rareza<select id="lab-rank">' + options(RANKS.slice(0, 1).map((id, i) => [i + 1, RARITY[id].n]), labRank) + '</select></label><label>Arma<select id="lab-weapon">' + options(Object.keys(WEAPONS).map(id => [id, WEAPONS[id].n + (a.weapons.includes(id) ? '' : ' · incompatible')]), wpn) + '</select></label><p>' + escHtml(a.desc) + '</p><label><input id="lab-free" type="checkbox" ' + (labFree ? 'checked' : '') + '> Maná y enfriamiento libres</label><label><input id="lab-guide" type="checkbox" ' + (labGuide ? 'checked' : '') + '> Guías de alcance</label><p>Daño acumulado: ' + labTotal.toFixed(1) + ' · Desde último lanzamiento: ' + labLast.toFixed(1) + '</p><p>' + escHtml(spellReason(labSpell) || 'Arma compatible') + '</p><p>' + labLog.slice(0, 5).map(escHtml).join('<br>') + '</p><p>Los cambios se aplican solo al hechizo y rareza elegidos. No modifican la partida normal.</p></section><section><div class="lab-fields">' + fields.map(k => '<label>' + escHtml(SPELL_FIELDS[k]) + '<input type="number" step="any" min="0" data-lab="' + k + '" value="' + a[k] + '"></label>').join('') + '</div><p id="lab-error" role="status"></p><button id="lab-default" type="button">Restaurar valores de esta rareza</button> <button id="lab-export" type="button">Exportar ajustes JSON</button><textarea id="lab-json" hidden readonly rows="4" style="width:100%"></textarea></section></div>';
        modal('Modo tester · Laboratorio', 'Seleccioná cualquier hechizo, rareza y arma compatible. Modificá las cifras y volvé a la sala.', [{ l: 'Aplicar y volver a la sala', f: () => { if (readLabFields())
                    resume(); } }, { l: 'Reiniciar objetivo y mediciones', f: () => { if (readLabFields()) {
                    labClear();
                    labMenu();
                } } }, { l: 'Probar salas', f: () => { labMode = false; newFloor(); resume(); } }, { l: 'Añadir dos objetivos', off: enemies.length > 1, f: () => { if (readLabFields()) {
                    labDummy(W / 2 - 75, H / 2 - 55, true);
                    labDummy(W / 2 + 75, H / 2 - 55, true);
                    resume();
                } } }, { l: 'Objetivo principal a 10 PV', f: () => { if (readLabFields()) {
                    enemies[0].hp = 10;
                    enemies[0].lastHit = elapsed;
                    enemies[0].chained = false;
                    resume();
                } } }, { l: 'Reducir vida a 25% (probar curación)', f: () => { if (readLabFields()) {
                    player.hp = player.maxHp * .25;
                    resume();
                } } }, { l: 'Simular daño de 30 PV (probar escudo)', f: () => { if (readLabFields()) {
                    const absorbed = Math.min(30, player.shield);
                    player.shield -= absorbed;
                    player.hp = Math.max(1, player.hp - 30 + absorbed);
                    if (player.thorns && absorbed > 0)
                        hit(enemies[0], absorbed * player.thorns, false, 'tierra');
                    labLog.unshift('Daño simulado: ' + (30 - absorbed) + ' · absorbido ' + absorbed);
                    labMenu();
                } } }, { l: TESTER ? 'Reiniciar laboratorio' : 'Salir del modo tester', f: leaveLab }], html);
        const change = () => { if (!readLabFields())
            return; labSelect($('lab-spell').value, Number($('lab-rank').value), $('lab-weapon').value); labMenu(); };
        $('lab-spell').onchange = () => { if (!readLabFields())
            return; labSelect($('lab-spell').value, labRank); labMenu(); };
        $('lab-rank').onchange = change;
        $('lab-weapon').onchange = change;
        $('lab-default').onclick = () => { delete labOverrides[labSpell + ':' + labRank]; labMenu(); };
        $('lab-export').onclick = () => { if (!readLabFields())
            return; const out = $('lab-json'); out.hidden = false; out.value = JSON.stringify(labOverrides, null, 2); out.select(); };
    }
    function readLabFields() {
        const next = {};
        for (const input of $('info').querySelectorAll('[data-lab]')) {
            const k = input.dataset.lab, v = Number(input.value), max = ['slowFactor', 'weakenFactor', 'frozenBonus', 'thorns', 'moveBoost'].includes(k) ? k === 'slowFactor' ? .95 : 1 : ['count', 'pierce'].includes(k) ? 16 : k === 'arc' ? Math.PI * 2 : k === 'tick' ? 30 : ['range', 'radius', 'speed', 'push', 'pull'].includes(k) ? 2000 : ['mana'].includes(k) ? 100 : ['duration', 'field', 'burn', 'slow', 'stun', 'shieldTime', 'weaken', 'cd', 'invuln', 'moveTime'].includes(k) ? 60 : 10000;
            if (input.value === '' || !Number.isFinite(v) || v < 0 || v > max || (k === 'tick' && v < .05) || (['count', 'pierce'].includes(k) && (!Number.isInteger(v) || v < 1)) || (k === 'chain' && v !== 0 && v !== 1)) {
                $('lab-error').textContent = 'Valor inválido: ' + SPELL_FIELDS[k] + ' (máximo ' + max + ').';
                return false;
            }
            next[k] = v;
        }
        labOverrides[labSpell + ':' + labRank] = next;
        labFree = $('lab-free').checked;
        labGuide = $('lab-guide').checked;
        return true;
    }
    function drawLabHud() {
        const e = enemies[0], a = spellSpec(labSpell, labRank);
        if (!e)
            return;
        ctx.fillStyle = '#11191de8';
        ctx.fillRect(12, 101, 224, 112);
        ctx.font = '12px system-ui';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#e7bd72';
        ctx.fillText(a.n + ' · ' + RARITY[RANKS[labRank - 1]].n, 21, 118);
        ctx.fillStyle = '#e3e7e8';
        ctx.fillText('Distancia: ' + Math.round(Math.hypot(e.x - player.x, e.y - player.y)) + ' px · Alcance: ' + a.range, 21, 136);
        ctx.fillText('Daño desde lanzamiento: ' + labLast.toFixed(1) + ' · Impactos: ' + labHitCount, 21, 154);
        ctx.fillText('Daño acumulado: ' + labTotal.toFixed(1), 21, 172);
        ctx.fillText('Escudo: ' + Math.round(player.shield) + ' · PV objetivo: ' + Math.round(e.hp), 21, 190);
        ctx.fillText('T: editar · F: mover objetivo', 21, 206);
    }
    function drawSpellWorld() {
        const ring = (x, y, r, col, alpha = .25) => { ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, Math.max(1, r), 0, Math.PI * 2); ctx.stroke(); ctx.restore(); };
        for (const z of spellZones) {
            const a = z.a, pal = FX_PALETTES[a.element], col = pal[3];
            ctx.save();
            ctx.globalAlpha = .16;
            ctx.fillStyle = pal[1];
            ctx.beginPath();
            ctx.arc(z.x, z.y, Math.max(1, a.radius), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            for (let i = 0; i < Math.max(24, Math.ceil(a.radius * .85)); i++) {
                const angle = i / Math.max(24, Math.ceil(a.radius * .85)) * Math.PI * 2, xx = z.x + Math.cos(angle) * a.radius, yy = z.y + Math.sin(angle) * a.radius;
                rect(xx, yy, 3, 3, pal[2]);
                if (i % 3 === 0)
                    ctx.emissiveRect(xx - 1, yy - 2, 2, 2, pal[3]);
            }
            for (let i = 0; i < 8 + a.rank; i++) {
                const t = (elapsed * .9 + i * .157) % 1, theta = i * 2.399, rr = a.radius * Math.sqrt(hash2(i, Math.floor(z.x))), xx = z.x + Math.cos(theta) * rr, yy = z.y + Math.sin(theta) * rr;
                ctx.save();
                ctx.globalAlpha *= Math.sin(t * Math.PI) * .8;
                if (a.element === 'fuego') {
                    smokePixel(xx, yy - 6 - t * 24, 2 + t * 4, .65);
                    if (i % 2 === 0)
                        sparkPixel(xx + 3, yy - t * 12, '#ffc163', 1);
                }
                else if (a.element === 'agua')
                    dewPixel(xx, yy - 12 * Math.sin(t * Math.PI), 2, t > .7);
                else if (a.element === 'aire')
                    sparkPixel(xx, yy, '#b8fff0', 1);
                else
                    earthSeed(xx, yy, 2, i % 3 === 0);
                ctx.restore();
            }
            if (a.element === 'fuego') {
                for (let i = 0; i < 26 + a.rank * 3; i++) {
                    const angle = i * 2.399, rr = a.radius * Math.sqrt((i * 17 % 43) / 43), xx = z.x + Math.cos(angle) * rr, yy = z.y + Math.sin(angle) * rr;
                    const phase = (elapsed * 3 + i * .37) % 1;
                    rect(xx - 5, yy + 3, 10, 3, pal[0]);
                    ember(xx, yy - 3 - phase * 8, 2 + Math.floor(phase * 3), pal);
                }
            }
            if (z.kind === 'heal') {
                for (let i = 0; i < 3; i++) {
                    const phase = (elapsed * .8 + i / 3) % 1, rr = a.radius * phase;
                    for (let j = 0; j < 36; j++) {
                        const v = j * Math.PI / 18;
                        ctx.globalAlpha = (1 - phase) * .75;
                        rect(z.x + Math.cos(v) * rr, z.y + Math.sin(v) * rr, 3, 2, pal[3]);
                    }
                    ctx.globalAlpha = 1;
                }
                for (let i = 0; i < 8; i++) {
                    const v = i * Math.PI / 4 + elapsed * .5, rr = a.radius * .6, xx = z.x + Math.cos(v) * rr, yy = z.y + Math.sin(v) * rr;
                    ctx.emissiveRect(xx - 1, yy - 4, 2, 8, pal[4]);
                    ctx.emissiveRect(xx - 4, yy - 1, 8, 2, pal[4]);
                }
            }
            if (a.id === 'ice_rain') {
                for (let i = 0; i < 18; i++) {
                    const v = i * 2.399, rr = a.radius * Math.sqrt((i * 11 % 31) / 31), xx = z.x + Math.cos(v) * rr, yy = z.y + Math.sin(v) * rr;
                    rect(xx - 3, yy, 6, 2, pal[1]);
                    ctx.emissiveRect(xx - 1, yy - 2, 2, 5, pal[3]);
                }
            }
        }
        for (const f of fallingFx) {
            const q = clamp(f.t / f.duration, 0, 1), h = (1 - q) * 65, pal = FX_PALETTES.agua;
            ctx.globalAlpha = .35;
            rect(f.x - 3, f.y, 6, 2, pal[0]);
            ctx.globalAlpha = 1;
            if (f.kind === 'ice') {
                ctx.glow(f.x, f.y - h, 15, pal[2], .28);
                drawArrow(f.x, f.y - h, Math.PI / 2 + .18, pal[4], 18);
                ctx.emissiveRect(f.x - 1, f.y - h - 8, 3, 5, pal[3]);
            }
            else
                waterPixel(f.x, f.y - h, 3, pal);
        }
        for (const t of spellTrails) {
            const q = t.life / t.max;
            ctx.globalAlpha = q;
            ember(t.x, t.y - (1 - q) * 7, Math.max(1, (1 + t.rank * .35) * q), FX_PALETTES.fuego);
            if (q < .6)
                smokePixel(t.x, t.y - (1 - q) * 11, 2, .48);
            ctx.globalAlpha = 1;
        }
        if (elapsed < (player.windUntil || 0)) {
            const pal = FX_PALETTES.aire;
            for (let i = 0; i < 7; i++) {
                const d = 15 + i * 5, xx = player.x - player.faceX * d + Math.sin(elapsed * 13 + i) * 4, yy = player.y - player.faceY * d;
                ctx.globalAlpha = 1 - i / 8;
                rect(xx, yy, 5, 2, pal[2]);
                ctx.emissiveRect(xx + 1, yy - 1, 3, 1, pal[4]);
                if (i % 2 === 0)
                    sparkPixel(xx, yy - 2, '#d6fff1', 1);
            }
            ctx.globalAlpha = 1;
        }
        for (const w of spellWalls) {
            const dx = Math.cos(w.ang), dy = Math.sin(w.ang), col = ELEMS.tierra.c;
            for (let i = -w.a.radius; i < w.a.radius; i += 18) {
                const x = w.x + dx * i, y = w.y + dy * i;
                rect(x - 9, y - 9, 18, 18, '#39362d');
                rect(x - 7, y - 7, 14, 14, col);
                rect(x - 6, y - 6, 11, 3, '#c7b18b');
            }
        }
        if (player.shield > 0) {
            const pal = FX_PALETTES.tierra;
            for (let i = 0; i < 32; i++) {
                const v = i * Math.PI / 16, xx = player.x + Math.cos(v) * 29, yy = player.y + Math.sin(v) * 23;
                ctx.emissiveRect(xx, yy, 3, 2, pal[3]);
            }
            for (let i = 0; i < 7; i++) {
                const v = i * Math.PI * 2 / 7 + elapsed * .6, xx = player.x + Math.cos(v) * 28, yy = player.y + Math.sin(v) * 23;
                earthSeed(xx, yy, 5, i % 3 === 0);
                sparkPixel(xx, yy - 3, pal[3], 1);
            }
        }
        if (labMode && labGuide && !spellAim) {
            const a = spellSpec(labSpell, labRank), col = ELEMS[a.element].c, ang = Math.atan2(player.faceY, player.faceX), x = player.x, y = player.y;
            if (a.kind === 'cone') {
                ctx.save();
                ctx.globalAlpha = .35;
                ctx.strokeStyle = col;
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.arc(x, y, a.range, ang - a.arc / 2, ang + a.arc / 2);
                ctx.closePath();
                ctx.stroke();
                ctx.restore();
            }
            else if (a.kind === 'line' || a.kind === 'dash') {
                ctx.save();
                ctx.globalAlpha = .35;
                ctx.strokeStyle = col;
                ctx.lineWidth = 2;
                const dx = Math.cos(ang), dy = Math.sin(ang);
                ctx.beginPath();
                for (const sign of [-1, 1]) {
                    ctx.moveTo(x - dy * a.radius * sign, y + dx * a.radius * sign);
                    ctx.lineTo(x + dx * a.range - dy * a.radius * sign, y + dy * a.range + dx * a.radius * sign);
                }
                ctx.stroke();
                ctx.restore();
            }
            else if (a.range)
                ring(x, y, a.range, col, .32);
            for (const e of enemies)
                if (e.dummy)
                    ring(e.homeX, e.homeY, 10, '#c7cfdf', .45);
        }
        if (spellAim) {
            const a = spellSpec(spellAim.id, learned[spellAim.id]), t = spellTarget(a), col = ELEMS[a.element].c;
            ring(player.x, player.y, a.range, col, .45);
            ring(t.x, t.y, a.radius, col, .9);
            if (a.kind === 'wall') {
                const ang = Math.atan2(t.y - player.y, t.x - player.x) + Math.PI / 2;
                pixelLine(t.x - Math.cos(ang) * a.radius, t.y - Math.sin(ang) * a.radius, t.x + Math.cos(ang) * a.radius, t.y + Math.sin(ang) * a.radius, col, 4);
            }
            else {
                ctx.save();
                ctx.globalAlpha = .16;
                ctx.fillStyle = col;
                ctx.beginPath();
                ctx.arc(t.x, t.y, a.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }
        for (const t of spellTexts) {
            ctx.save();
            ctx.globalAlpha = Math.min(1, t.life * 2);
            ctx.fillStyle = t.color;
            ctx.font = 'bold 15px system-ui';
            ctx.textAlign = 'center';
            ctx.fillText(t.text, t.x, t.y - (.8 - t.life) * 36);
            ctx.restore();
        }
    }
    async function restoreSavedSession() {
        if (!cloud || recovering)
            return;
        try {
            const { data, error } = await cloud.auth.getSession();
            if (error)
                throw error;
            if (data.session && !recovering) {
                await loadAccount(data.session.user);
                if (cloudReady)
                    return;
                accountMessage('Sesión conservada. No se pudo cargar el personaje; pulsá Reintentar.');
            }
            else if (!recovering)
                accountMessage('Iniciá sesión una vez para recordar tu cuenta en este navegador.');
        }
        catch (e) {
            accountMessage('No se pudo recuperar la sesión. Reintentá sin cerrar sesión.');
        }
    }
    async function bootCloud() {
        if (TESTER) {
            startLab();
            if (location.pathname === '/jugar' && !new URLSearchParams(location.search).has('sala')) {
                labMode = false;
                goZone('dungeon');
                resume();
                status('Prueba de distribución · sin guardado');
            }
            return;
        }
        reset();
        showStart();
        $('account-guest').onclick = startGuest;
        $('account-lab').onclick = null;
        if (!cloud) {
            accountMessage('Las cuentas no están disponibles. Podés jugar sin cuenta.');
            return;
        }
        authLock(true);
        $('account-form').onsubmit = e => { e.preventDefault(); accountAction('login'); };
        $('account-login').onclick = e => { e.preventDefault(); accountAction('login'); };
        $('account-resend').onclick = () => accountAction('resend');
        $('account-register').onclick = () => accountAction('register');
        $('account-recover').onclick = () => accountAction('recover');
        $('account-signout').onclick = () => leaveAccount();
        $('account-retry').onclick = async () => { if (authBusy || recovering)
            return; authLock(true); try {
            await restoreSavedSession();
        }
        finally {
            authLock(false);
        } };
        cloud.auth.onAuthStateChange((event, session) => { if (event === 'PASSWORD_RECOVERY') {
            recovering = true;
            showAccount('Ingresá tu nueva contraseña.');
            $('account-email').value = session.user.email || '';
            $('account-login').textContent = 'Cambiar contraseña';
            $('account-register').hidden = true;
            $('account-recover').hidden = true;
            $('account-resend').hidden = true;
            $('account-guest').hidden = true;
            $('account-lab').hidden = true;
            $('guest-explain').hidden = true;
        }
        else if (event === 'SIGNED_OUT' && !authBusy) {
            if (coopMode)
                stopCoop();
            cloudReady = false;
            cloudUser = null;
            showAccount('Sesión cerrada.');
        } });
        try {
            await restoreSavedSession();
        }
        finally {
            authLock(false);
        }
    }
    setInterval(() => { if (!labMode && guestMode && zone !== 'dungeon')
        saveGuest(); if (!labMode && cloudReady && !coopMode && zone !== 'dungeon' && !entering && !authBusy && !cloudBusy)
        saveSafe(); }, 2500);
    window.addEventListener('beforeunload', e => { if (guestMode && zone !== 'dungeon')
        saveGuest(); if (!labMode && cloudReady && !coopMode && zone !== 'dungeon' && (cloudBusy || JSON.stringify(checkpoint()) !== cloudLast)) {
        e.preventDefault();
        e.returnValue = '';
    } });
    restorePrefs();
    bootCloud();
    requestAnimationFrame(loop);
})();
