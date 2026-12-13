/** Palco 3D único e persistente: UM canvas de tela cheia, por cima da lista e da folha, com UM modelo.
 *  Em vez de construir o estojo de novo a cada tela, o modelo "segue" um retângulo da página (o espaço na lista,
 *  depois o espaço dentro da folha) com uma mola: a folha entra por baixo e o modelo só voa de um lugar para o outro.
 *  Escala: 1 px de CSS = 1 unidade do mundo (câmera de campo estreito), então o retângulo-alvo vira posição e tamanho direto.
 *  Os modelos vêm de public/modelos (gerados no Blender por tools/modelos/estojos.py); aqui só se trocam as imagens. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { frente, lombada, verso } from './capas';
import type { Item } from './dados';

const loader = new GLTFLoader();
const modelos = new Map<string, Promise<THREE.Group>>();
export function modelo(nome: string) {
  let p = modelos.get(nome);
  if (!p) {
    p = loader.loadAsync(`${import.meta.env.BASE_URL ?? '/'}modelos/${nome}.glb`).then((g) => g.scene);
    modelos.set(nome, p);
  }
  return p;
}
/** Baixa os quatro estojos antes de alguém abrir uma folha, para a primeira abertura já sair com o modelo pronto. */
export const precarregar = () => { for (const n of ['ps2', 'gcn', 'n64', 'nes']) void modelo(n).catch(() => undefined); };

const calmo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export type Pose = 'lista' | '3d' | '2d';
export interface Alvo { x: number; y: number; h: number }   // centro e altura, em px de tela

export class Palco {
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(14, 1, 100, 20000);
  private pivo = new THREE.Group();      // gira
  private ancora = new THREE.Group();    // posição e escala na tela
  private atual?: THREE.Object3D;
  private texturas: THREE.Texture[] = [];
  private materiais: THREE.Material[] = [];
  private q = new THREE.Quaternion();
  private vel = new THREE.Vector2();
  private ultimoToque = -1e9;
  private arrastando = false;
  private raf = 0; private t0 = performance.now(); private tPrev = 0;
  private ro: ResizeObserver;
  private alturaCm = 19;
  private giro = 0;
  private W = 1; private H = 1;
  /** onde o modelo deve estar (px de tela); null = fica parado onde está */
  alvo: (() => Alvo | null) | null = null;
  /** frequência natural da mola: baixa no voo (suave), alta quando assentado (cola na rolagem 1:1) */
  rigidez = 14;
  private pos = { x: 0, y: 0, h: 100, vx: 0, vy: 0, vh: 0 };
  private visivel = false;
  pose: Pose = 'lista';
  /** Ângulos de repouso: o da lista imita a caixa em perspectiva; o do 3D mostra um pouco da lombada. */
  private static REPOUSO: Record<Pose, THREE.Euler> = {
    lista: new THREE.Euler(0.02, -0.3, 0), '3d': new THREE.Euler(0.08, -0.42, 0), '2d': new THREE.Euler(0, 0, 0),
  };

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'jg-palco3d'; this.canvas.setAttribute('aria-hidden', 'true');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });   // lança se não houver WebGL
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.55;
    pm.dispose();
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-3, 4, 6);
    const rim = new THREE.DirectionalLight(0xb9c4ff, 1.1); rim.position.set(5, 2, -4);
    this.ancora.add(this.pivo);
    this.scene.add(key, rim, this.ancora);
    this.q.setFromEuler(Palco.REPOUSO.lista);
    this.ro = new ResizeObserver(() => this.redimensionar()); this.ro.observe(document.documentElement);
    this.redimensionar();
    this.canvas.style.display = 'none';
    this.raf = requestAnimationFrame(this.quadro);
  }

  /** Troca o modelo exibido (o canvas continua o mesmo). */
  async mostrar(item: Item, virar = false) {
    const nome = item.tipo === 'carta' ? 'carta' : item.console;
    const base = await modelo(nome);
    const obj = base.clone(true);
    const novas: THREE.Texture[] = [], mats: THREE.Material[] = [];
    const tex = (c: HTMLCanvasElement) => {
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false;
      t.anisotropy = this.renderer.capabilities.getMaxAnisotropy(); novas.push(t); return t;
    };
    const mapas: Record<string, HTMLCanvasElement | undefined> = {
      frente: frente(item), verso: verso(item), lombada: item.tipo === 'jogo' ? lombada(item) : undefined,
    };
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const orig = m.material as THREE.MeshStandardMaterial;
      const mat = orig.clone() as THREE.MeshPhysicalMaterial; mats.push(mat);
      const img = mapas[orig.name];
      if (img) { mat.map = tex(img); mat.color.set('#ffffff'); }
      if (item.tipo === 'carta' && orig.name === 'frente' && item.holo && 'iridescence' in mat) {
        mat.iridescence = 0.9; mat.iridescenceIOR = 1.6; mat.iridescenceThicknessRange = [180, 620];
      }
      m.material = mat;
    });
    const box = new THREE.Box3().setFromObject(obj); const centro = box.getCenter(new THREE.Vector3());
    obj.position.sub(centro);
    if (this.atual) this.pivo.remove(this.atual);
    this.liberar();
    this.texturas = novas; this.materiais = mats;
    this.atual = obj; this.pivo.add(obj);
    this.alturaCm = box.getSize(new THREE.Vector3()).y;
    if (virar && !calmo()) this.giro = Math.PI * 2;
    this.visivel = true; this.canvas.style.display = '';
  }

  /** Esconde o canvas (nada a desenhar) até o próximo `mostrar`. */
  esconder() { this.visivel = false; this.canvas.style.display = 'none'; this.alvo = null; this.vel.set(0, 0); }
  /** Coloca o modelo já em cima do alvo, sem voo (o primeiro quadro depois de mostrar). */
  pular() { const a = this.alvo?.(); if (a) Object.assign(this.pos, { x: a.x, y: a.y, h: a.h, vx: 0, vy: 0, vh: 0 }); }
  /** Faixa de cima que não pode aparecer (o modelo some por baixo do cabeçalho de vidro). */
  recorte(topo: number) { this.canvas.style.clipPath = topo > 0 ? `inset(${topo}px 0 0 0)` : ''; }

  /** O modelo já chegou ao alvo (parado, a menos de 2 px)? Usado para só esconder o canvas depois do voo de volta. */
  chegou() { const a = this.alvo?.(), p = this.pos; return !a || (Math.hypot(a.x - p.x, a.y - p.y) < 2 && Math.abs(a.h - p.h) < 2 && Math.abs(p.vx) + Math.abs(p.vy) < 8); }

  definirPose(p: Pose) { this.pose = p; this.ultimoToque = -1e9; this.vel.set(0, 0); }

  private redimensionar() {
    this.W = innerWidth || 1; this.H = innerHeight || 1;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(this.W, this.H, false);
    this.camera.aspect = this.W / this.H;
    const d = (this.H / 2) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    this.camera.position.set(0, 0, d); this.camera.near = d * 0.3; this.camera.far = d * 3;
    this.camera.updateProjectionMatrix();
  }

  /** Arrastar o espaço `el` da página gira o modelo (o canvas em si não recebe toques, para a página continuar rolando). */
  ligarArrasto(el: HTMLElement) {
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || this.pose === '2d') return;
      this.arrastando = true; el.setPointerCapture(e.pointerId);
      let lx = e.clientX, ly = e.clientY, lt = performance.now();
      const move = (ev: PointerEvent) => {
        const now = performance.now(), dt = Math.max(8, now - lt);
        const dx = ev.clientX - lx, dy = ev.clientY - ly; lx = ev.clientX; ly = ev.clientY; lt = now;
        this.girar(dx * 0.0105, dy * 0.0105);
        this.vel.set(dx / dt * 16 * 0.0105, dy / dt * 16 * 0.0105);
        this.ultimoToque = now;
      };
      const up = () => {
        this.arrastando = false; this.ultimoToque = performance.now();
        el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      };
      el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    };
    el.addEventListener('pointerdown', down);
    return () => el.removeEventListener('pointerdown', down);
  }

  /** Gira em torno dos eixos da tela (como um trackball): arrastar para o lado vira, para cima tomba. */
  girar(ax: number, ay: number) {
    const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ax);
    const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), ay);
    this.q.premultiply(qy).premultiply(qx).normalize();
  }

  private mola(dt: number) {
    const a = this.alvo?.(); if (!a) return;
    const w = this.rigidez, k = w * w, c = 2 * w, p = this.pos;
    // passos pequenos: a mola rígida (rolagem 1:1) não pode divergir com quadros longos
    const n = Math.max(1, Math.ceil(dt / 0.004)), s = dt / n;
    for (let i = 0; i < n; i++) {
      p.vx += (k * (a.x - p.x) - c * p.vx) * s; p.x += p.vx * s;
      p.vy += (k * (a.y - p.y) - c * p.vy) * s; p.y += p.vy * s;
      p.vh += (k * (a.h - p.h) - c * p.vh) * s; p.h += p.vh * s;
    }
  }

  private quadro = (now: number) => {
    this.raf = requestAnimationFrame(this.quadro);
    const dt = Math.min(0.05, this.tPrev ? (now - this.tPrev) / 1000 : 0.016); this.tPrev = now;
    if (!this.visivel || document.hidden) return;
    const t = (now - this.t0) / 1000;
    if (calmo()) this.pular(); else this.mola(dt);
    if (!this.arrastando) {
      if (this.vel.lengthSq() > 1e-6) { this.girar(this.vel.x, this.vel.y); this.vel.multiplyScalar(0.93); }
      const base = Palco.REPOUSO[this.pose];
      // 'lista' e '2d' voltam logo ao repouso (é a volta à frente durante o voo); o 3D espera o dedo largar e balança devagar
      const espera = this.pose === '3d' ? 1400 : 0;
      if (performance.now() - this.ultimoToque > espera) {
        const s = this.pose === '3d' && !calmo() ? 1 : 0;
        const alvo = new THREE.Quaternion().setFromEuler(new THREE.Euler(base.x + Math.sin(t * 0.7) * 0.05 * s, base.y + Math.sin(t * 0.45) * 0.32 * s, Math.sin(t * 0.5) * 0.02 * s));
        this.q.slerp(alvo, this.pose === '3d' ? 0.035 : 0.14);
      }
    }
    this.pivo.quaternion.copy(this.q);
    if (this.giro > 0.001) { this.giro *= 0.86; this.pivo.rotateY(this.giro); }
    // px de tela → mundo (a câmera olha para -z, y da tela cresce para baixo)
    this.ancora.scale.setScalar(this.pos.h / this.alturaCm);
    this.ancora.position.set(this.pos.x - this.W / 2, this.H / 2 - this.pos.y, 0);
    this.renderer.render(this.scene, this.camera);
  };

  private liberar() {
    for (const t of this.texturas) t.dispose();
    for (const m of this.materiais) m.dispose();
    this.texturas = []; this.materiais = [];
  }

  dispose() {
    cancelAnimationFrame(this.raf); this.ro.disconnect();
    this.liberar(); this.scene.environment?.dispose();
    this.renderer.dispose(); this.renderer.forceContextLoss(); this.canvas.remove();
  }
}

/** Para saber se dá para usar o 3D antes de abrir a folha (senão a folha mostra a capa 2D). */
export function webglDisponivel(): boolean {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
