// @ts-nocheck — incremental TypeScript migration.
// Elementum GPU renderer. Original artwork is emitted as geometry, not a CanvasTexture.
// Three.js r186.1, orthographic scene, one streamed triangle batch and an SVG glyph atlas.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ImpactPool } from './impact-pool.js';
const MAX_LIGHTS = 8, CELL_W = 40, CELL_H = 42, FONT = 24, ATLAS_W = 1024, ATLAS_H = 1024, COLS = 25;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const xml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const palette = new Map();
function rgba(value) {
    const key = String(value);
    if (palette.has(key))
        return palette.get(key);
    let h = key.startsWith('#') ? key.slice(1) : 'ffffff';
    if (h.length === 3 || h.length === 4)
        h = [...h].map(c => c + c).join('');
    if (!/^[a-f0-9]{6}([a-f0-9]{2})?$/i.test(h))
        h = 'ffffff';
    const a = [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255, h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
    palette.set(key, a);
    return a;
}
async function createGlyphAtlas() {
    const chars = [...new Set([...Array.from({ length: 224 }, (_, i) => String.fromCodePoint(i + 32)), ...'→←↑↓×·★✦✧♥⚔➜»↔✹⛨◷◈−…✓☀'])].filter(c => !/^[\u007f-\u009f]$/.test(c));
    const map = new Map(), parts = ['<rect x="0" y="0" width="8" height="8" fill="white"/>'];
    const probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;left:-10000px;top:-10000px;font-family:Arial,sans-serif;font-size:24px;';
    document.body.appendChild(probe);
    let slot = 1;
    try {
        for (const bold of [false, true]) {
            probe.style.fontWeight = bold ? '700' : '400';
            for (const ch of chars) {
                if (slot >= COLS * Math.floor(ATLAS_H / CELL_H))
                    throw Error('Glyph atlas capacity');
                const x = (slot % COLS) * CELL_W, y = Math.floor(slot / COLS) * CELL_H;
                slot++;
                probe.textContent = ch;
                const advance = probe.getBoundingClientRect().width || FONT * .6;
                map.set((bold ? 'b' : 'n') + ch, { x, y, advance });
                if (ch !== ' ')
                    parts.push('<text x="' + (x + 3) + '" y="' + (y + 29) + '" font-size="24" font-family="Arial,sans-serif" font-weight="' + (bold ? '700' : '400') + '" fill="white">' + xml(ch) + '</text>');
            }
        }
    }
    finally {
        probe.remove();
    }
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + ATLAS_W + '" height="' + ATLAS_H + '" viewBox="0 0 ' + ATLAS_W + ' ' + ATLAS_H + '">' + parts.join('') + '</svg>';
    const image = new Image();
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await image.decode();
    const texture = new THREE.Texture(image);
    texture.flipY = false;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
    return { texture, map };
}
export class ThreePixelRenderer {
    constructor(canvas, atlas) {
        this.canvas = canvas;
        this.width = canvas.width;
        this.height = canvas.height;
        this.atlas = atlas;
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.NoToneMapping;
        this.renderer.setPixelRatio(1);
        this.renderer.setSize(this.width, this.height, false);
        this.renderer.setClearColor(0x171d20, 1);
        this.scene = new THREE.Scene();
        this.camera = new THREE.OrthographicCamera(0, this.width, 0, -this.height, .1, 100);
        this.camera.position.z = 10;
        this.lightData = Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4());
        this.lightColors = Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3());
        this.material = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false,
            uniforms: { floorSheet: { value: null }, heroSheet: { value: null }, atlas: { value: atlas.texture }, ambient: { value: 1 }, hdrEnabled: { value: 0 }, lightData: { value: this.lightData }, lightColors: { value: this.lightColors } },
            vertexShader: `
        attribute vec4 pixelColor; attribute vec2 atlasUV; attribute float worldFlag;
        varying vec4 vColor; varying vec2 vUV; varying vec2 vScreen; varying float vWorld;
        void main(){vColor=pixelColor;vUV=atlasUV;vScreen=vec2(position.x,-position.y);vWorld=worldFlag;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
      `,
            fragmentShader: `
        uniform sampler2D floorSheet; uniform sampler2D heroSheet; uniform sampler2D atlas; uniform float ambient; uniform float hdrEnabled; uniform vec4 lightData[8]; uniform vec3 lightColors[8];
        varying vec4 vColor; varying vec2 vUV; varying vec2 vScreen; varying float vWorld;
        vec3 toLinear(vec3 c){return mix(c/12.92,pow(max((c+0.055)/1.055,vec3(0.0)),vec3(2.4)),step(vec3(0.04045),c));}
        void main(){
          // Mode 3 is a native procedural GPU halo. Mode 2 is emissive pixel geometry.
          if(vWorld>2.5&&vWorld<3.5){
            vec2 p=(floor(vUV*40.0)+0.5)/40.0*2.0-1.0;
            float d=length(p);
            float a=pow(max(0.0,1.0-d),2.1)*vColor.a;
            if(a<0.003)discard;
            gl_FragColor=vec4(toLinear(vColor.rgb),a);
            #include <colorspace_fragment>
            return;
          }
          if(vUV.x<0.0){
            float motif=ceil(-vUV.x*.5);
            vec2 p=vec2(vUV.x+2.0*motif,vUV.y)*2.0-1.0;
            float radius=length(p);
            if(motif==3.0)radius=abs(p.x)+abs(p.y+.32*sin(p.x*3.0));
            if(motif==4.0)radius=abs(p.x)*.58+abs(p.y+.48*p.x*p.x)+.15*step(.5,fract(p.x*3.0));
            float alpha=vColor.a*(1.0-smoothstep(.62,1.0,radius));
            if(alpha<.005)discard;
            float core=1.0-smoothstep(.05,.72,radius);
            float gloss=motif==2.0?1.0-smoothstep(.04,.31,length(p-vec2(-.28,-.35))):0.0;
            vec3 rgb=toLinear(mix(vColor.rgb,vec3(1.0),.18*core+.75*gloss));
            if(hdrEnabled>.5&&motif<5.0)rgb*=1.0+core*max(0.0,vWorld-6.0)*2.5;
            gl_FragColor=vec4(rgb,alpha);
            #include <colorspace_fragment>
            return;
          }
          bool hero=vUV.x>=2.0;
          vec4 texel=vUV.x>=4.0?texture2D(floorSheet,vUV-vec2(4.0,0.0)):hero?texture2D(heroSheet,vUV-vec2(2.0,0.0)):texture2D(atlas,vUV);
          float alpha=texel.a*vColor.a;if(alpha<0.003)discard;
          vec3 color=hero?texel.rgb:vColor.rgb;
          if((vWorld>.5&&vWorld<1.5)||(vWorld>=4.0&&vWorld<5.01)){vec3 light=vec3(ambient);for(int i=0;i<8;i++){vec4 l=lightData[i];float f=max(0.,1.-length(vScreen-l.xy)/max(1.,l.z));light+=lightColors[i]*f*f*l.w;}color=clamp(color*light,0.,1.);}
          if(vWorld>=4.0&&vWorld<5.01)color=mix(color,vec3(1.0),clamp(vWorld-4.0,0.0,1.0));
          vec3 linearColor=toLinear(clamp(color,0.0,1.0));
          // Only explicit emissive pixels and pooled impact quads may exceed 1.0.
          if(hdrEnabled>.5&&(vWorld>1.5&&vWorld<2.5||vWorld>=6.0)){
            float lum=dot(linearColor,vec3(0.2126,0.7152,0.0722));
            float energy=vWorld>=6.0?1.2+(vWorld-6.0)*.68:1.65;
            linearColor*=max(1.0,energy/max(.14,lum));
          }
          gl_FragColor=vec4(linearColor,alpha);
          #include <colorspace_fragment>
        }
      ` });
        this.capacity = 131072;
        this.geometry = new THREE.BufferGeometry();
        this.allocate(this.capacity);
        this.mesh = new THREE.Mesh(this.geometry, this.material);
        this.mesh.frustumCulled = false;
        this.scene.add(this.mesh);
        this.impacts = new ImpactPool();
        this.bloomEnabled = true;
        this.composer = null;
        this.bloomPass = null;
        this.initPost();
        this.count = 0;
        this.lighting = true;
        this.showStats = false;
        this.lastStats = 0;
        this.frames = 0;
        this.statsAt = performance.now();
        this.resetState();
        this.stats = document.createElement('div');
        this.stats.style.cssText = 'position:absolute;right:8px;bottom:8px;color:#dcf4df;background:#111b20de;font:11px monospace;padding:6px;pointer-events:none;z-index:2';
        this.stats.hidden = true;
        canvas.parentElement.appendChild(this.stats);
        canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.stats.hidden = false; this.stats.textContent = 'Contexto WebGL perdido. Recargá la página.'; });
    }
    initPost() {
        // HDR threshold is selective even inside the single geometry batch: normal pixels are bounded to 1.
        // No float framebuffer support? Keep the original direct render path.
        if (!this.renderer.extensions.has('EXT_color_buffer_float')) {
            this.bloomEnabled = false;
            return;
        }
        try {
            this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(this.width, this.height, { type: THREE.HalfFloatType, depthBuffer: false }));
            this.composer.addPass(new RenderPass(this.scene, this.camera));
            this.bloomPass = new UnrealBloomPass(new THREE.Vector2(this.width, this.height), .48, .24, 1.08);
            this.outputPass = new OutputPass();
            this.composer.addPass(this.bloomPass);
            this.composer.addPass(this.outputPass);
        }
        catch (error) {
            console.warn('Bloom unavailable', error);
            this.composer?.dispose();
            this.composer = null;
            this.bloomEnabled = false;
        }
    }
    toggleBloom() { if (this.composer)
        this.bloomEnabled = !this.bloomEnabled; }
    beginHitFlash(strength) { const old = this.world; if (strength > 0)
        this.world = 4 + clamp(strength, 0, 1); return old; }
    endHitFlash(old) { this.world = old; }
    impactQuad(x, y, length, width, a, r, g, b, alpha, energy, motif = 0) {
        // Emit directly into the persistent typed buffers, no temporary vertex arrays or Mesh allocations.
        if (this.count + 6 > this.capacity)
            this.allocate(this.capacity * 2);
        const m = this.matrix, dx = Math.cos(a) * length * .5, dy = Math.sin(a) * length * .5, ex = -Math.sin(a) * width * .5, ey = Math.cos(a) * width * .5;
        for (let j = 0; j < 6; j++) {
            const u = (j === 0 || j === 3 || j === 5) ? -1 : 1, v = (j === 0 || j === 1 || j === 3) ? -1 : 1, xx = x + dx * u + ex * v, yy = y + dy * u + ey * v, i = this.count++, p = i * 3, q = i * 4, t = i * 2;
            this.positions[p] = m[0] * xx + m[2] * yy + m[4];
            this.positions[p + 1] = -(m[1] * xx + m[3] * yy + m[5]);
            this.positions[p + 2] = 0;
            this.colors[q] = r;
            this.colors[q + 1] = g;
            this.colors[q + 2] = b;
            this.colors[q + 3] = alpha;
            this.uvs[t] = motif ? -2 * motif + (u + 1) * .5 : 4 / ATLAS_W;
            this.uvs[t + 1] = motif ? (v + 1) * .5 : 4 / ATLAS_H;
            this.worlds[i] = motif === 5 ? 1 : 6 + energy;
        }
    }
    allocate(capacity) {
        this.capacity = capacity;
        const old = this.geometry;
        const copy = (prev, n) => { const a = new Float32Array(capacity * n); if (prev)
            a.set(prev.subarray(0, Math.min(a.length, prev.length))); return a; };
        this.positions = copy(this.positions, 3);
        this.colors = copy(this.colors, 4);
        this.uvs = copy(this.uvs, 2);
        this.worlds = copy(this.worlds, 1);
        this.geometry = new THREE.BufferGeometry();
        for (const [name, data, size] of [['position', this.positions, 3], ['pixelColor', this.colors, 4], ['atlasUV', this.uvs, 2], ['worldFlag', this.worlds, 1]])
            this.geometry.setAttribute(name, new THREE.BufferAttribute(data, size).setUsage(THREE.DynamicDrawUsage));
        if (this.mesh)
            this.mesh.geometry = this.geometry;
        if (old)
            old.dispose();
    }
    resetState() { this.fillStyle = '#fff'; this.strokeStyle = '#fff'; this.globalAlpha = 1; this.lineWidth = 1; this.font = '12px system-ui'; this.textAlign = 'left'; this.imageSmoothingEnabled = false; this.matrix = [1, 0, 0, 1, 0, 0]; this.stack = []; this.dash = []; this.paths = []; this.current = null; this.world = 0; }
    beginFrame() { this.count = 0; this.resetState(); }
    beginWorld(ambient, lights) { this.world = 1; this.material.uniforms.ambient.value = this.lighting ? ambient : 1; for (let i = 0; i < MAX_LIGHTS; i++) {
        const l = this.lighting ? lights[i] : null;
        this.lightData[i].set(l?.x || 0, l?.y || 0, l?.r || 1, l?.power || 0);
        const c = rgba(l?.color || '#000');
        this.lightColors[i].set(c[0], c[1], c[2]);
    } }
    endWorld() { this.world = 0; }
    endFrame() { for (const [name, n] of [['position', 3], ['pixelColor', 4], ['atlasUV', 2], ['worldFlag', 1]]) {
        const a = this.geometry.getAttribute(name);
        a.clearUpdateRanges();
        a.addUpdateRange(0, this.count * n);
        a.needsUpdate = true;
    } this.geometry.setDrawRange(0, this.count); const post = !!(this.composer && this.bloomEnabled && this.lighting); this.material.uniforms.hdrEnabled.value = post ? 1 : 0; if (post) {
        try {
            this.composer.render();
        }
        catch (error) {
            console.warn('Bloom disabled after render error', error);
            this.bloomEnabled = false;
            this.renderer.setRenderTarget(null);
            this.material.uniforms.hdrEnabled.value = 0;
            this.renderer.render(this.scene, this.camera);
        }
    }
    else
        this.renderer.render(this.scene, this.camera); this.frames++; const now = performance.now(); if (now - this.statsAt >= 500) {
        const fps = this.frames * 1000 / (now - this.statsAt);
        this.frames = 0;
        this.statsAt = now;
        if (this.showStats)
            this.stats.textContent = 'Three r' + THREE.REVISION + ' | ' + fps.toFixed(0) + ' FPS | ' + this.renderer.info.render.calls + ' draw calls | ' + Math.round(this.count / 3) + ' tri | ' + this.impacts.active + ' / ' + this.impacts.capacity + ' partículas | Bloom ' + (post ? 'ON' : 'OFF');
    } }
    toggleLighting() { this.lighting = !this.lighting; }
    toggleStats() { this.showStats = !this.showStats; this.stats.hidden = !this.showStats; }
    save() { this.stack.push({ fillStyle: this.fillStyle, strokeStyle: this.strokeStyle, globalAlpha: this.globalAlpha, lineWidth: this.lineWidth, font: this.font, textAlign: this.textAlign, matrix: [...this.matrix], dash: [...this.dash] }); }
    restore() { const s = this.stack.pop(); if (s)
        Object.assign(this, s); }
    translate(x, y) { const m = this.matrix; m[4] += m[0] * x + m[2] * y; m[5] += m[1] * x + m[3] * y; }
    scale(x, y) { const m = this.matrix; m[0] *= x; m[1] *= x; m[2] *= y; m[3] *= y; }
    rotate(t) { const [a, b, c, d, e, f] = this.matrix, co = Math.cos(t), si = Math.sin(t); this.matrix = [a * co + c * si, b * co + d * si, c * co - a * si, d * co - b * si, e, f]; }
    point(x, y) { const m = this.matrix; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
    vertex(x, y, c, u = 4 / ATLAS_W, v = 4 / ATLAS_H) { if (this.count >= this.capacity)
        this.allocate(this.capacity * 2); const i = this.count++, p = i * 3, q = i * 4, t = i * 2; this.positions[p] = x; this.positions[p + 1] = -y; this.positions[p + 2] = 0; this.colors[q] = c[0]; this.colors[q + 1] = c[1]; this.colors[q + 2] = c[2]; this.colors[q + 3] = c[3] * clamp(this.globalAlpha, 0, 1); this.uvs[t] = u; this.uvs[t + 1] = v; this.worlds[i] = this.world; }
    tri(a, b, c, col) { this.vertex(...a, col); this.vertex(...b, col); this.vertex(...c, col); }
    quad(a, b, c, d, col, uv = null) { if (!uv) {
        this.tri(a, b, c, col);
        this.tri(a, c, d, col);
        return;
    } const [u, v, U, V] = uv; this.vertex(...a, col, u, v); this.vertex(...b, col, U, v); this.vertex(...c, col, U, V); this.vertex(...a, col, u, v); this.vertex(...c, col, U, V); this.vertex(...d, col, u, V); }
    rectColor(x, y, w, h, col, uv = null) { if (![x, y, w, h].every(Number.isFinite) || !w || !h)
        return; const m = this.matrix, a = m[0] * x + m[2] * y + m[4], b = m[1] * x + m[3] * y + m[5], dx = m[0] * w, dy = m[1] * w, ex = m[2] * h, ey = m[3] * h; this.quad([a, b], [a + dx, b + dy], [a + dx + ex, b + dy + ey], [a + ex, b + ey], col, uv); }
    fillRect(x, y, w, h) { this.rectColor(x, y, w, h, rgba(this.fillStyle)); }
    emissiveRect(x, y, w, h, color) { const old = this.world; this.world = 2; try {
        this.rectColor(Math.round(x), Math.round(y), w, h, rgba(color));
    }
    finally {
        this.world = old;
    } }
    glow(x, y, r, color, strength = .5) { if (!this.lighting || !Number.isFinite(r) || r <= 0)
        return; const old = this.world, alpha = this.globalAlpha; this.world = 3; this.globalAlpha = clamp(strength, 0, 1) * alpha; try {
        this.rectColor(x - r, y - r, 2 * r, 2 * r, rgba(color), [0, 0, 1, 1]);
    }
    finally {
        this.world = old;
        this.globalAlpha = alpha;
    } }
    strokeRect(x, y, w, h) { const l = this.lineWidth, c = rgba(this.strokeStyle); this.rectColor(x - l / 2, y - l / 2, w + l, l, c); this.rectColor(x - l / 2, y + h - l / 2, w + l, l, c); this.rectColor(x - l / 2, y + l / 2, l, h - l, c); this.rectColor(x + w - l / 2, y + l / 2, l, h - l, c); }
    beginPath() { this.paths = []; this.current = null; }
    moveTo(x, y) { this.current = { points: [this.point(x, y)], closed: false }; this.paths.push(this.current); }
    lineTo(x, y) { if (!this.current)
        this.moveTo(x, y);
    else
        this.current.points.push(this.point(x, y)); }
    closePath() { if (this.current)
        this.current.closed = true; }
    ellipse(x, y, rx, ry, rotation, start, end, ccw = false) { if (rx <= 0 || ry <= 0)
        return; let span = end - start; const tau = Math.PI * 2; if (ccw) {
        while (span > 0)
            span -= tau;
        span = Math.max(-tau, span);
    }
    else {
        while (span < 0)
            span += tau;
        span = Math.min(tau, span);
    } if (!span)
        return; const n = Math.max(8, Math.min(96, Math.ceil(Math.abs(span) * Math.sqrt(Math.max(rx, ry)) * 1.6))), co = Math.cos(rotation), si = Math.sin(rotation); for (let i = 0; i <= n; i++) {
        const t = start + span * i / n, px = rx * Math.cos(t), py = ry * Math.sin(t), a = x + px * co - py * si, b = y + px * si + py * co;
        if (i === 0 && !this.current)
            this.moveTo(a, b);
        else
            this.lineTo(a, b);
    } }
    arc(x, y, r, start, end, ccw = false) { this.ellipse(x, y, r, r, 0, start, end, ccw); }
    fill() { const col = rgba(this.fillStyle); for (const path of this.paths) {
        const p = path.points;
        for (let i = 1; i + 1 < p.length; i++)
            this.tri(p[0], p[i], p[i + 1], col);
    } }
    setLineDash(dash) { this.dash = dash.filter(n => Number.isFinite(n) && n > 0); }
    segment(a, b, w, col) { const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy); if (len < .001)
        return; const x = -dy / len * w / 2, y = dx / len * w / 2; this.quad([a[0] + x, a[1] + y], [b[0] + x, b[1] + y], [b[0] - x, b[1] - y], [a[0] - x, a[1] - y], col); }
    stroke() { const col = rgba(this.strokeStyle), w = this.lineWidth * Math.hypot(this.matrix[0], this.matrix[1]); for (const p of this.paths) {
        const pts = p.closed ? [...p.points, p.points[0]] : p.points;
        for (let i = 1; i < pts.length; i++) {
            const a = pts[i - 1], b = pts[i];
            if (!this.dash.length) {
                this.segment(a, b, w, col);
                continue;
            }
            const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
            let t = 0, j = 0;
            while (t < len) {
                const end = Math.min(len, t + this.dash[j % this.dash.length]);
                if (!(j % 2))
                    this.segment([a[0] + dx * t / len, a[1] + dy * t / len], [a[0] + dx * end / len, a[1] + dy * end / len], w, col);
                t = end;
                j++;
            }
        }
    } }
    async loadHeroSheet(url, uniform = 'heroSheet') {
        const sheet = await new THREE.TextureLoader().loadAsync(url);
        sheet.flipY = false;
        sheet.minFilter = sheet.magFilter = THREE.NearestFilter;
        sheet.generateMipmaps = false;
        this.material.uniforms[uniform].value = sheet;
    }
    compileSprite(art) { const runs = []; for (let y = 0; y < art.length; y++) {
        const row = art[y];
        for (let x = 0; x < row.length;) {
            const c = row[x];
            let end = x + 1;
            while (end < row.length && row[end] === c)
                end++;
            if (c)
                runs.push([x, y, end - x, rgba(c)]);
            x = end;
        }
    } return { runs, width: art[0].length, height: art.length }; }
    drawImage(sprite, x, y, w, h) { const sx = w / sprite.width, sy = h / sprite.height; for (const [i, j, n, col] of sprite.runs)
        this.rectColor(x + i * sx, y + j * sy, n * sx, sy, col); }
    fontInfo() { return { size: Number(this.font.match(/([\d.]+)px/)?.[1]) || 12, bold: /bold|700/.test(this.font) }; }
    glyph(ch, bold) { const p = bold ? 'b' : 'n'; return this.atlas.map.get(p + ch) || this.atlas.map.get(p + '?'); }
    measureText(value) { const { size, bold } = this.fontInfo(); let width = 0; for (const ch of String(value))
        width += (this.glyph(ch, bold)?.advance || FONT * .6) * size / FONT; return { width }; }
    fillText(value, x, y) { const { size, bold } = this.fontInfo(), s = size / FONT, c = rgba(this.fillStyle), str = String(value), width = this.measureText(str).width; if (this.textAlign === 'center')
        x -= width / 2;
    else if (this.textAlign === 'right' || this.textAlign === 'end')
        x -= width; for (const ch of str) {
        const g = this.glyph(ch, bold);
        if (!g)
            continue;
        if (ch !== ' ')
            this.rectColor(x - 3 * s, y - 29 * s, CELL_W * s, CELL_H * s, c, [g.x / ATLAS_W, g.y / ATLAS_H, (g.x + CELL_W) / ATLAS_W, (g.y + CELL_H) / ATLAS_H]);
        x += g.advance * s;
    } }
    dispose() { this.outputPass?.dispose(); this.bloomPass?.dispose(); this.composer?.dispose(); this.geometry.dispose(); this.material.uniforms.floorSheet.value?.dispose(); this.material.uniforms.heroSheet.value?.dispose(); this.material.dispose(); this.atlas.texture.dispose(); this.renderer.dispose(); this.stats.remove(); }
}
export async function createRenderer(canvas) { const atlas = await createGlyphAtlas(); try {
    return new ThreePixelRenderer(canvas, atlas);
}
catch (e) {
    atlas.texture.dispose();
    throw e;
} }
