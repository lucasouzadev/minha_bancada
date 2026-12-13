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
  // suportes de parede nas pontas (como na referência): copo que segura o trilho, braço até a parede e uma
  // placa com dois parafusos. A parede fica 12 cm atrás do eixo dos ganchos (z = -12 no grupo da arara).
  const toWall = 12 - 1.18;
  for (const s of [-1, 1]) {
    const x = s * (length / 2 + 0.2);
    const cup = part(new THREE.CylinderGeometry(1.45, 1.45, 1.8, 32), chrome); cup.rotation.z = Math.PI / 2; cup.position.x = x;
    const arm = part(new THREE.CylinderGeometry(0.7, 0.7, toWall, 20), chrome); arm.rotation.x = Math.PI / 2; arm.position.set(x, 0, -toWall / 2);
    const plate = part(new THREE.BoxGeometry(3.4, 7.2, 0.6), chrome); plate.position.set(x, 0, -toWall + 0.3);
    g.add(cup, arm, plate);
    for (const yy of [-2.4, 2.4]) {
      const screw = part(new THREE.CylinderGeometry(0.42, 0.42, 0.25, 16), dark); screw.rotation.x = Math.PI / 2; screw.position.set(x, yy, -toWall + 0.7);
      g.add(screw);
    }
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
