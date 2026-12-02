const SIZE = 48;
const FRAME_SECONDS = 0.1;
export function drawHeroSprite(renderer, x, y, faceX, faceY, moving, time, attackFrame = -1) {
    const direction = (Math.round(Math.atan2(faceY, faceX) / (Math.PI / 4)) + 8) % 8;
    const attacking = attackFrame >= 0;
    const row = attacking ? 8 : direction;
    const column = attacking ? attackFrame : moving ? 1 + Math.floor(time / FRAME_SECONDS) % 6 : 0;
    const bob = moving || attacking ? 0 : Math.round(Math.sin(time * 2.7) * 0.65);
    renderer.save();
    renderer.translate(Math.round(x), Math.round(y) + bob + 12);
    if (attacking && faceX < 0)
        renderer.scale(-1, 1);
    const u = 2 + column / 7, v = row / 9;
    renderer.rectColor(-SIZE / 2, -SIZE, SIZE, SIZE, [1, 1, 1, 1], [u, v, u + 1 / 7, v + 1 / 9]);
    renderer.restore();
}
