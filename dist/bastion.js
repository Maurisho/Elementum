// Elliptical stone courses drawn on the same pixel grid as the floor.
function oval(rect, x, y, rx, ry, color) {
    for (let dy = -ry; dy <= ry; dy += 2) {
        const span = Math.max(2, Math.round(rx * Math.sqrt(1 - (dy / ry) ** 2)));
        rect(x - span, y + dy, span * 2, 2, color);
    }
}
export function courtyard(rect, w, h, seed) {
    rect(0, 0, w, h, '#101722');
    const tones = ['#394454', '#3e4959', '#414c5b', '#394655', '#424d5c'];
    for (let row = 0, y = 42; y < h - 35; row++, y += 20) {
        for (let col = 0, x = 42 - (row % 2) * 22; x < w - 42; col++, x += 44) {
            const left = Math.max(x, 42), right = Math.min(x + 43, w - 42);
            const n = (seed + row * 37 + col * 13 + row * col) % tones.length;
            rect(left, y, right - left, Math.min(19, h - 35 - y), tones[n]);
            if (n === 0)
                rect(left, y, Math.min(18, right - left), 1, '#515d6b');
        }
    }
}
function turret(rect, x, y) {
    rect(x - 22, y - 8, 44, 32, '#202a39');
    rect(x - 19, y + 6, 38, 14, '#566171');
    rect(x - 4, y + 8, 8, 11, '#17202c');
    for (let row = 0; row < 5; row++) {
        const half = 7 + row * 5, top = y - 21 + row * 6;
        rect(x - half, top, half * 2, 6, '#a24d39');
        rect(x - half, top, half * 2, 2, '#de8050');
        for (let seam = x - half + 6; seam < x + half; seam += 9)
            rect(seam, top + 2, 1, 4, '#753c35');
    }
}
function cannon(rect, x, y, double = false) {
    rect(x - 13, y - 5, 26, 12, '#111a23');
    rect(x - 12, y - 8, 24, 12, '#79523b');
    for (const offset of double ? [-6, 6] : [0]) {
        rect(x + offset - 4, y - 22, 9, 24, '#1c2633');
        rect(x + offset - 3, y - 20, 2, 18, '#627283');
        rect(x + offset - 5, y - 23, 11, 4, '#b69661');
        rect(x + offset - 3, y - 23, 7, 2, '#18212c');
    }
    for (const side of [-1, 1])
        rect(x + side * 13 - 2, y - 6, 5, 14, '#343c47');
}
export function battlements(rect, w, h, seed) {
    for (const y of [6, h - 27]) {
        rect(0, y, w, 24, '#263242');
        rect(0, y + 3, w, 3, '#596675');
        for (let x = 0; x < w; x += 32) {
            rect(x, y - 4, 18, 14, '#414d60');
            rect(x + 3, y - 6, 12, 4, '#647184');
        }
    }
    for (const x of [6, w - 29]) {
        rect(x, 29, 23, h - 58, '#263242');
        for (let y = 42; y < h - 30; y += 32) {
            rect(x, y, 23, 15, '#414d60');
            rect(x + 2, y, 19, 2, '#647184');
        }
    }
    for (const x of [85, w - 85])
        turret(rect, x, 24);
    const x = seed % 2 ? 175 : w - 255;
    for (let step = 0; step < 4; step++)
        rect(x - 9, 29 + step * 4, 98, 3, step % 2 ? '#576271' : '#303c4b');
    cannon(rect, x + 13, 26);
    cannon(rect, x + 62, 26, true);
}
export function paradeFountain(rect, x, y, time) {
    // A walkable, flush fountain with jets rising through a brass grate.
    oval(rect, x, y, 45, 28, '#242f40');
    oval(rect, x, y - 2, 42, 26, '#788491');
    oval(rect, x, y - 2, 37, 22, '#345e71');
    oval(rect, x, y - 2, 32, 18, '#2699aa');
    for (const dx of [-16, 0, 16]) {
        const height = 8 + Math.round(4 * Math.sin(time * 3 + dx));
        rect(x + dx - 4, y, 9, 3, '#9b895e');
        rect(x + dx - 2, y - height, 4, height, '#65e0e6');
        rect(x + dx, y - height - 3, 2, 4, '#b9ffff');
    }
}
export function supply(rect, x, y, kind) {
    rect(x - 13, y + 1, 26, 4, '#253040');
    if (kind === 'shot') {
        for (const [dx, dy] of [[-7, 0], [6, 0], [0, -8]]) {
            oval(rect, x + dx, y + dy - 4, 7, 6, '#1c2736');
            rect(x + dx - 3, y + dy - 8, 4, 2, '#818e9e');
        }
    }
    else if (kind === 'standard') {
        rect(x - 2, y - 26, 3, 30, '#ae9060');
        rect(x - 9, y + 1, 18, 4, '#5f6872');
        rect(x + 1, y - 24, 15, 16, '#a24e3c');
        rect(x + 3, y - 22, 10, 2, '#d7ad71');
        rect(x + 1, y - 9, 9, 4, '#803c36');
    }
    else if (kind === 'shield') {
        rect(x - 10, y - 21, 20, 16, '#924b3b');
        rect(x - 7, y - 5, 14, 5, '#814331');
        rect(x - 4, y, 8, 3, '#ac875b');
        rect(x - 10, y - 21, 20, 3, '#ccac76');
        rect(x - 2, y - 17, 4, 16, '#b18c60');
    }
    else {
        rect(x - 13, y - 14, 26, 18, '#6d493b');
        rect(x - 12, y - 16, 24, 4, '#ae8058');
        for (const dx of [-9, 7])
            rect(x + dx, y - 14, 3, 17, '#83909a');
        rect(x - 4, y - 10, 8, 5, '#c7a46d');
    }
}
