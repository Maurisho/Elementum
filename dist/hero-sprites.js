const SIZE = 48;
export function drawHeroSprite(renderer, x, y, faceX, faceY, moving, time, attackFrame = -1) {
    const horizontal = Math.abs(faceX);
    const vertical = Math.abs(faceY);
    const diagonal = faceY > 0 && horizontal > 0 && Math.min(horizontal, vertical) >= Math.max(horizontal, vertical) * 0.55;
    const pose = diagonal ? 1 : horizontal > vertical ? 0 : faceY < 0 ? 3 : 2;
    const sideWalk = moving && (pose === 0 || pose === 1);
    const action = attackFrame >= 0 || sideWalk;
    const mirror = action ? faceX < 0 : pose === 0 ? faceX > 0 : pose === 1 && faceX < 0;
    const step = moving ? Math.round(Math.sin(time * 15)) : 0;
    const bob = moving ? -Math.abs(step) : Math.round(Math.sin(time * 2.7) * 0.65);
    renderer.save();
    renderer.translate(Math.round(x), Math.round(y) + bob + 12);
    if (mirror)
        renderer.scale(-1, 1);
    const u = 2 + (attackFrame >= 0 ? attackFrame : sideWalk ? Math.floor(time * 11) % 6 : pose) / 6;
    const v = (attackFrame >= 0 ? 4 : sideWalk ? 3 : step + 1) / 5;
    renderer.rectColor(-SIZE / 2, -SIZE, SIZE, SIZE, [1, 1, 1, 1], [u, v, u + 1 / 6, v + 1 / 5]);
    renderer.restore();
}
