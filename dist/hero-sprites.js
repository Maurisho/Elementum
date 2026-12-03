const SIZE = 48;
const RUN_SECONDS = 7 / 45.3;
const IDLE_SECONDS = 22 / 45.3;
export function drawHeroSprite(renderer, x, y, faceX, faceY, moving, time, attackFrame = -1) {
    const direction = (Math.round(Math.atan2(faceY, faceX) / (Math.PI / 4)) + 8) % 8;
    const attacking = attackFrame >= 0;
    const cardinal = Math.abs(faceX) > Math.abs(faceY) ? (faceX < 0 ? 4 : 0) : (faceY < 0 ? 6 : 2);
    const idleDirection = direction === 5 || direction === 7 ? 6 : direction;
    const row = attacking ? 8 : moving ? cardinal : idleDirection;
    const column = attacking ? attackFrame : moving ? 4 + Math.floor(time / RUN_SECONDS) % 8 : Math.floor(time / (idleDirection % 2 === 0 ? IDLE_SECONDS : 0.22)) % 4;
    renderer.save();
    renderer.translate(Math.round(x), Math.round(y) + 12);
    if (attacking && faceX < 0)
        renderer.scale(-1, 1);
    const u = 2 + column / 12, v = row / 9;
    renderer.rectColor(-SIZE / 2, -SIZE, SIZE, SIZE, [1, 1, 1, 1], [u, v, u + 1 / 12, v + 1 / 9]);
    renderer.restore();
}
