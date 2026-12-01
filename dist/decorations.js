export function frameAt(durations, time) {
    for (let i = 0; i < durations.length; i++) {
        if (time < durations[i])
            return i;
        time -= durations[i];
    }
    return durations.length - 1;
}
export async function loadDecoration(renderer, name) {
    const url = new URL('../assets/decoraciones/' + name + '.json', import.meta.url);
    const response = await fetch(url);
    if (!response.ok)
        throw new Error('No se pudo cargar ' + name);
    const atlas = await response.json();
    const image = new Image();
    image.src = new URL(atlas.meta.image, url).href;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    const frames = atlas.frames.map(({ frame }) => {
        const rows = [];
        for (let y = 0; y < frame.h; y++) {
            const row = [];
            for (let x = 0; x < frame.w; x++) {
                const i = ((frame.y + y) * image.width + frame.x + x) * 4;
                row.push(pixels[i + 3] ? '#' + Array.from(pixels.subarray(i, i + 4), v => v.toString(16).padStart(2, '0')).join('') : null);
            }
            rows.push(row);
        }
        return renderer.compileSprite(rows);
    });
    const durations = atlas.frames.map(f => f.duration);
    const tag = atlas.meta.frameTags.find(t => t.name === 'cierre');
    const closing = tag ? durations.slice(tag.from, tag.to + 1) : [];
    const sum = values => values.reduce((a, b) => a + b, 0);
    return { frames, durations, duration: sum(durations), closing, closingDuration: sum(closing) };
}
