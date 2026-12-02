export const MATERIALS = {
    supreme: { name: 'Gema Suprema', description: 'Recurso del jefe del Bastión.', palette: ['#123929', '#289747', '#75dc65', '#c9ffd8'] },
    shard_fuego: { name: 'Esquirla Volcánica', description: 'Catalizador de fuego para armas.', palette: ['#46141a', '#932137', '#ee5232', '#ffb954'] },
    shard_agua: { name: 'Esquirla Oceánica', description: 'Catalizador de agua para armas.', palette: ['#122758', '#164ba1', '#228ee0', '#a0f4ff'] },
    shard_tierra: { name: 'Esquirla Rocosa', description: 'Catalizador de tierra para armas.', palette: ['#362220', '#683a28', '#b57437', '#f7b76c'] },
    shard_aire: { name: 'Esquirla Ventosa', description: 'Catalizador de aire para armas.', palette: ['#142e24', '#205738', '#40a341', '#a2ef83'] },
    ingot: { name: 'Hierro', description: 'Barra de hierro refinado.' },
    branch: { name: 'Rama Bastionaria', description: 'Rama de madera con hojas.' },
};
export function materialSprite(type) {
    const pixels = Array.from({ length: 24 }, () => Array(24).fill(null));
    const paint = (color, points) => {
        for (let y = 0; y < 24; y++)
            for (let x = 0; x < 24; x++) {
                let inside = false;
                for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
                    const [ax, ay] = points[i], [bx, by] = points[j], row = y + .5;
                    if ((ay > row) !== (by > row) && x + .5 < (bx - ax) * (row - ay) / (by - ay) + ax)
                        inside = !inside;
                }
                if (inside)
                    pixels[y][x] = color;
            }
    };
    if (type === 'ingot') {
        paint('#111421', [[1, 13], [4, 9], [15, 3], [21, 6], [24, 12], [23, 14], [9, 22], [1, 18]]);
        paint('#7c8693', [[2, 13], [5, 9], [15, 4], [21, 7], [23, 13], [9, 21], [2, 17]]);
        paint('#aab6c0', [[4, 12], [15, 4], [21, 7], [9, 16]]);
        paint('#c5cbd1', [[5, 12], [10, 9], [18, 8], [9, 15]]);
        paint('#505b6d', [[9, 16], [21, 8], [22, 13], [9, 21]]);
        paint('#606975', [[3, 13], [8, 16], [8, 20], [2, 17]]);
        paint('#e0ecf0', [[4, 12], [9, 15], [21, 7], [9, 17]]);
        for (const [x, y] of [[9, 16], [20, 8]]) {
            for (let d = -2; d <= 2; d++) {
                pixels[y + d][x] = '#f8fcff';
                pixels[y][x + d] = '#f8fcff';
            }
        }
    }
    else if (type === 'branch') {
        paint('#101817', [[2, 20], [7, 15], [7, 11], [3, 10], [2, 6], [6, 6], [8, 9], [8, 6], [11, 4], [12, 7], [10, 11], [10, 13], [14, 9], [14, 6], [11, 4], [11, 1], [15, 2], [17, 5], [21, 0], [22, 2], [17, 8], [17, 10], [21, 8], [24, 6], [24, 9], [21, 12], [17, 13], [14, 16], [18, 15], [19, 12], [22, 12], [24, 15], [22, 17], [20, 17], [21, 21], [18, 21], [16, 18], [13, 19], [10, 19], [5, 24], [3, 23]]);
        paint('#51493e', [[3, 20], [8, 15], [8, 10], [9, 10], [10, 14], [15, 9], [15, 6], [21, 1], [21, 3], [16, 8], [16, 11], [21, 9], [23, 7], [23, 9], [20, 11], [16, 12], [12, 17], [17, 16], [20, 15], [21, 16], [17, 18], [12, 18], [5, 23], [4, 23]]);
        paint('#827563', [[4, 20], [10, 14], [15, 10], [16, 7], [20, 2], [21, 2], [17, 7], [16, 11], [10, 16], [5, 21]]);
        for (const points of [[[3, 7], [6, 7], [8, 10], [5, 9]], [[4, 10], [8, 10], [6, 12], [3, 11]], [[9, 9], [9, 6], [11, 5], [11, 8]], [[12, 2], [15, 3], [16, 6], [13, 5]], [[19, 15], [21, 13], [23, 15]], [[17, 17], [19, 17], [20, 20], [18, 19]]]) {
            paint('#354d3d', points);
            const [x, y] = points[0];
            pixels[y][x] = '#54705a';
        }
    }
    const colors = MATERIALS[type]?.palette;
    if (colors) {
        const [shadow, mid, light, shine] = colors;
        if (type === 'supreme') {
            paint('#101820', [[4, 5], [11, 1], [18, 3], [23, 10], [21, 18], [15, 23], [7, 22], [2, 16], [1, 10]]);
            paint(shadow, [[5, 5], [11, 2], [18, 4], [22, 10], [20, 18], [15, 22], [7, 21], [3, 16], [2, 10]]);
            paint(mid, [[5, 5], [11, 2], [18, 4], [22, 10], [18, 15], [14, 20], [8, 20], [3, 15], [2, 10]]);
            paint(light, [[11, 3], [17, 5], [20, 10], [15, 10], [12, 12], [8, 19], [9, 12], [3, 11], [6, 6]]);
            paint(shine, [[11, 4], [15, 4], [11, 7], [7, 7], [4, 11], [5, 7]]);
        }
        else {
            paint('#101820', [[3, 18], [5, 12], [15, 2], [19, 3], [22, 10], [20, 17], [12, 22], [4, 22]]);
            paint(shadow, [[4, 18], [6, 12], [16, 3], [18, 4], [21, 10], [19, 16], [12, 21], [5, 21]]);
            paint(mid, [[5, 18], [7, 12], [16, 3], [17, 9], [13, 16], [7, 21]]);
            paint(light, [[7, 13], [15, 5], [14, 10], [10, 15], [6, 19]]);
            paint(shine, [[9, 11], [15, 5], [14, 8], [9, 13]]);
        }
    }
    return pixels;
}
