// The central cross (three tiles wide) connects the four door approaches.
export const CELL = 48, LEFT = 72, TOP = 84, COLS = 17, ROWS = 9;
const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const index = (x, y) => y * COLS + x;
export function connected(holes) {
    const entrance = index(8, 4);
    if (holes.has(entrance))
        return false;
    const open = new Set([entrance]), queue = [entrance];
    for (let i = 0; i < queue.length; i++) {
        const cell = queue[i], x = cell % COLS, y = Math.floor(cell / COLS);
        for (const [dx, dy] of directions) {
            const nx = x + dx, ny = y + dy, id = index(nx, ny);
            if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS || holes.has(id) || open.has(id))
                continue;
            open.add(id);
            queue.push(id);
        }
    }
    return open.size + holes.size === COLS * ROWS;
}
export function generateTerrain(seed, start = false) {
    const holes = new Set(), props = [];
    let state = seed >>> 0;
    const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
    if (!start) {
        for (let corner = 0; corner < 4; corner++) {
            const left = corner % 2 === 0, top = corner < 2;
            const col = left ? 2 + Math.floor(random() * 4) : 11 + Math.floor(random() * 4);
            const row = top ? 1 : 7, id = index(col, row);
            holes.add(id);
            if (random() < .65)
                holes.add(index(col, row + (top ? 1 : -1)));
            const px = col + (left ? -1 : 1);
            props.push({ id: corner, kind: ['jar', 'barrel', 'shrub', 'flowers'][(corner + (seed >>> 3)) % 4],
                x: LEFT + (px + .5) * CELL, y: TOP + (row + .5) * CELL });
        }
        if (!connected(holes))
            holes.clear();
    }
    return { holes, props };
}
export function clearAt(layout, x, y, r = 10) {
    for (const id of layout.holes) {
        const l = LEFT + (id % COLS) * CELL, t = TOP + Math.floor(id / COLS) * CELL;
        if (x + r > l && x - r < l + CELL && y + r > t && y - r < t + CELL)
            return false;
    }
    return true;
}
export function jumpTarget(layout, x, y, dx, dy) {
    if (!clearAt(layout, x, y) || Math.max(Math.abs(dx), Math.abs(dy)) < .9)
        return null;
    const sx = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 0, sy = sx ? 0 : Math.sign(dy);
    const c = Math.floor((x - LEFT) / CELL), r = Math.floor((y - TOP) / CELL);
    const col = c + 2 * sx, row = r + 2 * sy;
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS || !layout.holes.has(index(c + sx, r + sy)))
        return null;
    const tx = sx ? LEFT + (col + .5) * CELL : x, ty = sy ? TOP + (row + .5) * CELL : y;
    if (!clearAt(layout, tx, ty))
        return null;
    // A parallel hole touching an off-centre approach invalidates the jump.
    const cross = sx ? (y - TOP) % CELL : (x - LEFT) % CELL;
    if (cross < 10 || cross > CELL - 10)
        return null;
    return { x, y, tx, ty };
}
export function drawTerrain(layout, broken, rect) {
    for (const id of layout.holes) {
        const x = LEFT + (id % COLS) * CELL, y = TOP + Math.floor(id / COLS) * CELL;
        rect(x, y, CELL, CELL, '#090d20');
        if (!layout.holes.has(id - COLS)) {
            rect(x, y, CELL, 3, '#63517a');
            rect(x + 2, y + 3, CELL - 4, 5, '#2d284e');
            rect(x + 5, y + 8, 12, 2, '#303051');
        }
        if (!layout.holes.has(id + COLS))
            rect(x, y + CELL - 2, CELL, 2, '#38505d');
    }
    for (const p of layout.props) {
        if (Array.isArray(broken) ? broken.includes(p.id) : p.id < 32 && (broken & (1 << p.id)))
            continue;
        const { x, y, kind } = p;
        rect(x - 12, y + 2, 24, 4, '#19152e');
        if (kind === 'jar' || kind === 'barrel') {
            const jar = kind === 'jar';
            rect(x - 9, y - 18, 18, 19, jar ? '#4e4b7e' : '#634652');
            rect(x - 11, y - 15, 22, 12, jar ? '#726598' : '#855b49');
            rect(x - 8, y - 22, 16, 4, jar ? '#b4a1ba' : '#ac8260');
            rect(x - 7, y - 21, 14, 2, '#3c3448');
            for (const h of [-14, -5])
                rect(x - 10, y + h, 20, 2, jar ? '#7cd6ce' : '#a19a98');
        }
        else {
            rect(x - 3, y - 10, 6, 12, '#665044');
            for (let j = 0; j < 5; j++) {
                const xx = x + (j - 2) * 4, yy = y - 8 - (2 - Math.abs(j - 2)) * 3;
                rect(xx - 3, yy - 3, 7, 8, '#285449');
                rect(xx, yy - 4, 4, 3, '#69ac75');
                if (kind === 'flowers')
                    rect(xx - 1, yy - 6, 4, 4, j % 2 ? '#f497bf' : '#bfa2f4');
            }
        }
    }
}
const gates = { n: 8, s: 8 + 8 * COLS, w: 4 * COLS, e: 4 * COLS + 16 };
// Each island can independently serve a different set of doors.
export function inspectMap(tiles) {
    const labels = new Int16Array(COLS * ROWS).fill(-1), islands = [];
    for (let id = 0; id < labels.length; id++) {
        if (labels[id] >= 0 || tiles[id] === '#')
            continue;
        const queue = [id], label = islands.length;
        labels[id] = label;
        for (let i = 0; i < queue.length; i++) {
            const cell = queue[i], x = cell % COLS, y = Math.floor(cell / COLS);
            for (const [dx, dy] of directions) {
                const nx = x + dx, ny = y + dy, n = index(nx, ny);
                if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS || tiles[n] === '#' || labels[n] >= 0)
                    continue;
                labels[n] = label;
                queue.push(n);
            }
        }
        islands.push({ cells: queue, doors: Object.keys(gates).filter(k => labels[gates[k]] === label) });
    }
    return islands;
}
export function customTerrain(maps, seed, required = null, type = 'combat') {
    if (!Array.isArray(maps))
        return null;
    const candidates = [];
    const kinds = { j: 'jar', b: 'barrel', a: 'shrub', f: 'flowers' };
    for (const map of maps) {
        const islands = inspectMap(map.tiles);
        const island = required ? islands.find(g => required.every(k => g.doors.includes(k))
            && (type === 'combat' || g.cells.includes(index(8, 4)))) : null;
        if (required && !island)
            continue;
        candidates.push({ map, island });
    }
    let roll = (seed >>> 0) / 4294967296 * Math.max(100, candidates.reduce((n, c) => n + c.map.chance, 0));
    for (const { map, island } of candidates) {
        if (roll >= map.chance) {
            roll -= map.chance;
            continue;
        }
        const holes = new Set(), props = [];
        for (let i = 0; i < COLS * ROWS; i++) {
            const c = map.tiles[i];
            if (c === '#')
                holes.add(i);
            if (kinds[c])
                props.push({ id: props.length, kind: kinds[c], x: LEFT + (i % COLS + .5) * CELL, y: TOP + (Math.floor(i / COLS) + .5) * CELL });
        }
        return { holes, props, spawnCells: island?.cells };
    }
    return null;
}
