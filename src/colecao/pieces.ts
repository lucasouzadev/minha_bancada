import * as THREE from 'three';
import type { CDrop } from './data';
import { canvas, motif, rng, seedOf } from './draw';

/**
 * Peças em 3D feitas em código (sem arquivo de modelo): camiseta e moletom são o contorno da roupa
 * extrudado com chanfro (fica "fofinho", como peça de vitrine), com a estampa numa película na frente;
 * o boné é cúpula + aba. Unidade: cm, centradas na origem, frente para +z.
 */
export interface Piece {
  group: THREE.Group;
  size: THREE.Vector3;
  /** Silhueta apagada (peça que falta) ou cores reais. */
  setGhost(on: boolean): void;
  dispose(): void;
}

const GHOST = new THREE.MeshStandardMaterial({ color: '#1c1c21', roughness: 0.85, metalness: 0.1 });
const EXTRUDE = { depth: 2.2, bevelEnabled: true, bevelThickness: 1.3, bevelSize: 1.1, bevelSegments: 6, curveSegments: 28 };

function teeShape() {
  const s = new THREE.Shape();
  s.moveTo(-7, 27); s.quadraticCurveTo(0, 21.5, 7, 27);
  s.lineTo(16, 25.5); s.lineTo(25, 17); s.lineTo(20.5, 11.5); s.lineTo(15.2, 15);
  s.lineTo(15.5, -27); s.quadraticCurveTo(0, -28.2, -15.5, -27);
  s.lineTo(-15.2, 15); s.lineTo(-20.5, 11.5); s.lineTo(-25, 17); s.lineTo(-16, 25.5);
  s.closePath();
  return s;
}
function hoodieShape() {
  const s = new THREE.Shape();
  s.moveTo(-8.5, 25); s.bezierCurveTo(-12.5, 38, 12.5, 38, 8.5, 25);
  s.lineTo(17.5, 23); s.quadraticCurveTo(24, 18, 27, -19); s.lineTo(20.5, -21.5); s.lineTo(16.4, 9);
  s.lineTo(16.6, -26); s.quadraticCurveTo(0, -27.5, -16.6, -26);
  s.lineTo(-16.4, 9); s.lineTo(-20.5, -21.5); s.lineTo(-27, -19); s.quadraticCurveTo(-24, 18, -17.5, 23);
  s.closePath();
  return s;
}

/** UV 0..1 pela caixa do contorno: a estampa desenhada no canvas cai no lugar certo do corpo. */
function fitUV(geo: THREE.BufferGeometry, box: THREE.Box2) {
  const pos = geo.getAttribute('position'), uv = geo.getAttribute('uv');
  const w = box.max.x - box.min.x, h = box.max.y - box.min.y;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - box.min.x) / w, (pos.getY(i) - box.min.y) / h);
  uv.needsUpdate = true;
}

function tex(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** Estampa da roupa: fundo na cor do tecido, motivo no peito, e detalhes de costura (gola, punho, bolso). */
function garmentPrint(d: CDrop, box: THREE.Box2) {
  const bw = box.max.x - box.min.x, bh = box.max.y - box.min.y, ppc = 22;
  const { c, g } = canvas(bw * ppc, bh * ppc);
  const X = (x: number) => (x - box.min.x) * ppc, Y = (y: number) => (box.max.y - y) * ppc;
  g.fillStyle = d.color; g.fillRect(0, 0, c.width, c.height);
  const rnd = rng(seedOf(d.id));
  const seam = d.color < '#7' ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.08)';
  g.strokeStyle = seam; g.lineWidth = ppc * 0.18;
  if (d.kind === 'tee') {
    g.beginPath(); g.moveTo(X(-7), Y(27)); g.quadraticCurveTo(X(0), Y(21.5), X(7), Y(27)); g.stroke();
    g.beginPath(); g.moveTo(X(-6.2), Y(26)); g.quadraticCurveTo(X(0), Y(20.5), X(6.2), Y(26)); g.stroke();
    for (const k of [-1, 1]) { g.beginPath(); g.moveTo(X(k * 15.4), Y(15)); g.lineTo(X(k * 16), Y(25.5)); g.stroke(); }
    motif(g, d.motif, X(0), Y(6), (d.motif === 'word' ? 26 : 20) * ppc, d.ink, d.accent, d.color, rnd);
  } else {
    // capuz aberto, punhos, barra e bolso canguru
    g.beginPath(); g.ellipse(X(0), Y(28.5), 6.2 * ppc, 4.2 * ppc, 0, 0, Math.PI * 2);
    g.fillStyle = d.color < '#7' ? 'rgba(0,0,0,.45)' : 'rgba(0,0,0,.12)'; g.fill();
    for (const y of [-23.5, -24.5]) { g.beginPath(); g.moveTo(X(-16.5), Y(y)); g.lineTo(X(16.5), Y(y)); g.stroke(); }
    g.beginPath(); g.moveTo(X(-9), Y(-21)); g.lineTo(X(-11), Y(-10)); g.lineTo(X(11), Y(-10)); g.lineTo(X(9), Y(-21)); g.stroke();
    for (const k of [-1, 1]) { g.beginPath(); g.moveTo(X(k * 20.8), Y(-19.3)); g.lineTo(X(k * 26.4), Y(-17.2)); g.stroke(); }
    motif(g, d.motif, X(0), Y(d.motif === 'dragon' || d.motif === 'branches' ? 4 : 8), (d.motif === 'dragon' || d.motif === 'branches' ? 30 : 20) * ppc, d.ink, d.accent, d.color, rnd);
  }
  // tecido: trama bem leve para não parecer plástico
  g.globalAlpha = 0.05;
  for (let i = 0; i < c.width * c.height / 60; i++) { g.fillStyle = rnd() < 0.5 ? '#000' : '#fff'; g.fillRect(rnd() * c.width, rnd() * c.height, 1.4, 1.4); }
  g.globalAlpha = 1;
  return tex(c);
}

function flatGarment(d: CDrop) {
  const shape = d.kind === 'tee' ? teeShape() : hoodieShape();
  const pts = shape.getPoints(32);
  const box = new THREE.Box2().setFromPoints(pts);
  const bodyGeo = new THREE.ExtrudeGeometry(shape, EXTRUDE);
  bodyGeo.translate(0, 0, -EXTRUDE.depth / 2);
  const body = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ color: d.color, roughness: 0.93 }));
  const map = garmentPrint(d, box);
  const faceGeo = new THREE.ShapeGeometry(shape, 28); fitUV(faceGeo, box);
  const faceMat = new THREE.MeshStandardMaterial({ map, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
  const front = new THREE.Mesh(faceGeo, faceMat); front.position.z = EXTRUDE.depth / 2 + EXTRUDE.bevelThickness + 0.01;
  const group = new THREE.Group(); group.add(body, front);
  if (d.kind === 'hoodie') {
    // cordões do capuz: o detalhe 3D que faz ler "moletom" de longe
    const cordMat = new THREE.MeshStandardMaterial({ color: d.color < '#7' ? '#e9e7e2' : '#d9d6cf', roughness: 0.7 });
    const tipMat = new THREE.MeshStandardMaterial({ color: '#8a8a90', roughness: 0.3, metalness: 0.8 });
    for (const k of [-1, 1]) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 9, 10), cordMat);
      cord.position.set(k * 3, 20, front.position.z + 0.45); cord.rotation.z = k * 0.06;
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.1, 10), tipMat);
      tip.position.set(k * 3.27, 15.2, front.position.z + 0.45);
      group.add(cord, tip);
    }
  }
  return { group, textures: [map] };
}

function cap(d: CDrop) {
  const R = 10;
  const { c, g } = canvas(1024, 256);
  g.fillStyle = d.color; g.fillRect(0, 0, 1024, 256);
  const dark = d.color < '#7';
  g.strokeStyle = dark ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.12)'; g.lineWidth = 3;
  for (let i = 0; i < 6; i++) { const x = (i / 6) * 1024 + 1024 / 24; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
  g.setLineDash([6, 6]); g.beginPath(); g.moveTo(0, 246); g.lineTo(1024, 246); g.stroke(); g.setLineDash([]);
  // frente do boné = u 0,25 na esfera do three.js
  motif(g, d.motif, 256, 165, 120, d.ink, d.accent, d.color, rng(seedOf(d.id)));
  const map = tex(c);
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.92, side: THREE.DoubleSide });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), mat);
  dome.scale.y = 0.72;
  const brimShape = new THREE.Shape();
  brimShape.moveTo(-R * 0.94, 0); brimShape.bezierCurveTo(-R * 0.94, R * 1.3, R * 0.94, R * 1.3, R * 0.94, 0);
  brimShape.quadraticCurveTo(0, R * 0.9, -R * 0.94, 0);
  const brimGeo = new THREE.ExtrudeGeometry(brimShape, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 3, curveSegments: 32 });
  brimGeo.rotateX(Math.PI / 2);
  const brim = new THREE.Mesh(brimGeo, new THREE.MeshStandardMaterial({ color: d.color, roughness: 0.9 }));
  brim.position.set(0, 0.25, 0.2); brim.rotation.x = 0.18;
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 12), new THREE.MeshStandardMaterial({ color: d.color, roughness: 0.8 }));
  button.position.y = R * 0.72; button.scale.y = 0.6;
  const inner = new THREE.Group(); inner.add(dome, brim, button);
  // De frente e na altura dos olhos, a aba aparece só como uma linha e o boné parece uma tigela.
  // Inclinar para a câmera e girar 3/4 mostra a aba de cima, que é o que faz ler "boné".
  inner.position.y = -R * 0.3; inner.rotation.set(0.55, -0.5, 0);
  const group = new THREE.Group(); group.add(inner);
  return { group, textures: [map] };
}

export function buildPiece(d: CDrop): Piece {
  const { group, textures } = d.kind === 'cap' ? cap(d) : flatGarment(d);
  const size = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());
  const real = new Map<THREE.Mesh, THREE.Material>();
  group.traverse((n) => { const m = n as THREE.Mesh; if (m.isMesh) real.set(m, m.material as THREE.Material); });
  return {
    group, size,
    setGhost(on) { real.forEach((mat, m) => { m.material = on ? GHOST : mat; }); },
    dispose() {
      real.forEach((mat, m) => { m.geometry.dispose(); mat.dispose(); });
      textures.forEach((t) => t.dispose());
    },
  };
}
