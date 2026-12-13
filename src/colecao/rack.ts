import * as THREE from 'three';

/** Trilho cromado da arara (unidade: cm, eixo em x, centro em y=0 e z=-1,18: é onde os ganchos encaixam). */
export function buildRail(length: number) {
  const g = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const chrome = new THREE.MeshStandardMaterial({ color: '#e4e5e9', metalness: 1, roughness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: '#8d8f98', metalness: 1, roughness: 0.38 });
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material) => { geos.push(geo); return new THREE.Mesh(geo, mat); };
  const bar = part(new THREE.CylinderGeometry(0.9, 0.9, length, 40, 1, true), chrome); bar.rotation.z = Math.PI / 2;
  g.add(bar);
  for (const s of [-1, 1]) {
    // terminais: um tampão arredondado e uma argola, como nos trilhos de loja
    const cap = part(new THREE.CylinderGeometry(1.35, 1.35, 1.6, 32), chrome); cap.rotation.z = Math.PI / 2; cap.position.x = s * (length / 2 + 0.6);
    const ball = part(new THREE.SphereGeometry(1.35, 24, 16), chrome); ball.position.x = s * (length / 2 + 1.4);
    const ring = part(new THREE.TorusGeometry(1.5, 0.22, 10, 32), dark); ring.rotation.y = Math.PI / 2; ring.position.x = s * (length / 2 - 1.2);
    g.add(cap, ball, ring);
  }
  g.position.z = -1.18;
  return { group: g, dispose() { geos.forEach((x) => x.dispose()); chrome.dispose(); dark.dispose(); } };
}

/** Sombra suave da silhueta na parede (a peça "descola" dela quando sobe no hover). */
export function wallShadow(poly: [number, number][]) {
  const pad = 9, px = 5;
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
  const w = Math.ceil((x1 - x0) * px), h = Math.ceil((y1 - y0) * px);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  // shadowBlur em vez de ctx.filter: funciona também no Safari
  g.shadowColor = 'rgba(30,34,60,1)'; g.shadowBlur = 5.5 * px; g.shadowOffsetX = w + 40;
  g.fillStyle = '#000'; g.beginPath();
  poly.forEach(([x, y], i) => { const X = (x - x0) * px - (w + 40), Y = (y1 - y) * px; i ? g.lineTo(X, Y) : g.moveTo(X, Y); });
  g.closePath(); g.fill();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.4 });
  const geo = new THREE.PlaneGeometry(x1 - x0, y1 - y0);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.center = [(x0 + x1) / 2, (y0 + y1) / 2];
  return { mesh, dispose() { geo.dispose(); mat.dispose(); tex.dispose(); } };
}
