import * as THREE from 'three';
import type { Item } from './api';
import { buildCard, CARD_H, CARD_W, type BuiltCard } from './card';
import type { BoxOpts } from './box';

/** Aparência 3D de uma carta da coleção. */
export const lookOf = (i: Item) => ({
  name: i.card.name, set: i.card.setName, number: i.card.localId, image: i.card.imageUrl, holo: i.finish !== 'NORMAL',
});

/**
 * Conteúdo da caixa de deck aberta: o maço em pé e a primeira carta, que sai pela abertura quando a tampa abre:
 * pelo topo na caixa de tampa, pela frente na caixa de livro (a capa é a frente; o topo continua fechado).
 * Sem cartas, a caixa mostra o papel de seda (retorna undefined).
 */
export function deckInside(items: Item[]): BoxOpts['inside'] {
  const copies = items.reduce((n, i) => n + i.quantity, 0);
  if (!items.length || !copies) return undefined;
  return (w, h, d, mode) => {
    const s = Math.min(1, (w * 0.94) / CARD_W, (h * 0.97) / CARD_H);
    const cw = CARD_W * s, ch = CARD_H * s;
    const group = new THREE.Group();
    const T = Math.min(d * 0.86, Math.max(0.08, copies * 0.032));
    const back = -d / 2 + 0.02;
    // resto do maço: um bloco com as bordas claras
    const rest = Math.max(0, T - 0.07);
    let stack: THREE.Mesh | null = null;
    if (rest > 0.01) {
      stack = new THREE.Mesh(new THREE.BoxGeometry(cw * 0.995, ch * 0.995, rest), new THREE.MeshStandardMaterial({ color: '#e9e6dc', roughness: 0.8 }));
      stack.position.set(0, ch / 2, back + rest / 2);
      group.add(stack);
    }
    const top: BuiltCard = buildCard(lookOf(items[0]));
    top.group.scale.setScalar(s);
    const z0 = back + rest + 0.045;
    top.group.position.set(0, ch / 2, z0);
    group.add(top.group);
    const ease = (t: number) => t * t * (3 - 2 * t);
    return {
      object: group,
      setOpen(v) {
        const k = ease(Math.max(0, Math.min(1, (v - 0.45) / 0.55)));
        if (mode === 'book') {
          // desliza para fora pela frente e, já livre da caixa, sobe um pouco e se inclina para quem olha
          const out = ease(Math.min(1, k / 0.7)), up = ease(Math.max(0, (k - 0.55) / 0.45));
          top.group.position.y = ch / 2 + up * ch * 0.1;
          top.group.position.z = z0 + out * (d / 2 - z0 + 0.25);
          top.group.rotation.x = -up * 0.1;
          return;
        }
        top.group.position.y = ch / 2 + k * ch * 0.62;
        top.group.position.z = z0 + k * Math.min(0.6, d * 0.3);
        top.group.rotation.x = -k * 0.12;
      },
      dispose() { top.dispose(); if (stack) { stack.geometry.dispose(); (stack.material as THREE.Material).dispose(); } },
    };
  };
}
