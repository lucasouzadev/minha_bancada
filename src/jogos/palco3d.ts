/** Palco 3D de um item só: o estojo (ou a carta) gira com o dedo, com inércia, e volta sozinho a um balanço
 *  suave quando solto. No modo 2D ele assenta de frente, como uma capa. Os modelos vêm de public/modelos
 *  (gerados no Blender por tools/modelos/estojos.py); aqui só se trocam as imagens de frente, verso e lombada. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { frente, lombada, verso } from './capas';
import type { Item } from './dados';

const loader = new GLTFLoader();
const modelos = new Map<string, Promise<THREE.Group>>();
function modelo(nome: string) {
  let p = modelos.get(nome);
  if (!p) {
    p = loader.loadAsync(`${import.meta.env.BASE_URL ?? '/'}modelos/${nome}.glb`).then((g) => g.scene);
    modelos.set(nome, p);
  }
  return p;
}

const calmo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Palco {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(24, 1, 1, 400);
  private pivo = new THREE.Group();
  private atual?: THREE.Object3D;
  private texturas: THREE.Texture[] = [];
  private materiais: THREE.Material[] = [];
  private q = new THREE.Quaternion();
  private vel = new THREE.Vector2();
  private ultimoToque = -1e9;
  private arrastando = false;
  private raf = 0; private t0 = performance.now();
  private ro: ResizeObserver;
  private altura = 19;
  private giro = 0;   // troca de carta: meia-volta rápida
  modo: '3d' | '2d' = '3d';
  /** Ângulo de repouso: um pouco de lado, para a lombada aparecer. */
  repouso = new THREE.Euler(0.08, -0.42, 0);

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });   // lança se não houver WebGL
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.55;
    pm.dispose();
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-3, 4, 6);
    const rim = new THREE.DirectionalLight(0xb9c4ff, 1.1); rim.position.set(5, 2, -4);
    this.scene.add(key, rim, this.pivo);
    this.q.setFromEuler(this.repouso);
    this.ro = new ResizeObserver(() => this.redimensionar()); this.ro.observe(canvas);
    this.redimensionar();
    canvas.addEventListener('pointerdown', this.down);
    canvas.style.touchAction = 'none';
    this.raf = requestAnimationFrame(this.quadro);
  }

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
        mat.iridescence = 0.9; mat.iridescenceIOR = 1.6; mat.iridescenceThicknessRange = [180, 620];   // brilho de carta holográfica
      }
      m.material = mat;
    });
    const box = new THREE.Box3().setFromObject(obj); const centro = box.getCenter(new THREE.Vector3());
    obj.position.sub(centro);
    if (this.atual) this.pivo.remove(this.atual);
    this.liberar();
    this.texturas = novas; this.materiais = mats;
    this.atual = obj; this.pivo.add(obj);
    this.altura = box.getSize(new THREE.Vector3()).y;
    if (virar && !calmo()) this.giro = Math.PI * 2;
    this.redimensionar();
  }

  definirModo(m: '3d' | '2d') { this.modo = m; this.ultimoToque = -1e9; this.vel.set(0, 0); this.redimensionar(); }

  private redimensionar() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // enquadra pela altura do objeto (com folga para girar), sem deixar estourar a largura
    const folga = this.modo === '2d' ? 1.12 : 1.3;
    const vFov = THREE.MathUtils.degToRad(this.camera.fov);
    const dH = (this.altura * folga / 2) / Math.tan(vFov / 2);
    const dW = (this.altura * 0.8 * folga / 2) / (Math.tan(vFov / 2) * this.camera.aspect);
    this.camera.position.set(0, 0, Math.max(dH, dW));
    this.camera.updateProjectionMatrix();
  }

  private down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    this.arrastando = true; this.canvas.setPointerCapture(e.pointerId);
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
      this.canvas.removeEventListener('pointermove', move); this.canvas.removeEventListener('pointerup', up); this.canvas.removeEventListener('pointercancel', up);
    };
    this.canvas.addEventListener('pointermove', move); this.canvas.addEventListener('pointerup', up); this.canvas.addEventListener('pointercancel', up);
  };

  /** Gira em torno dos eixos da tela (como um trackball): arrastar para o lado vira, para cima tomba. */
  girar(ax: number, ay: number) {
    const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ax);
    const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), ay);
    this.q.premultiply(qy).premultiply(qx).normalize();
  }

  private quadro = (now: number) => {
    this.raf = requestAnimationFrame(this.quadro);
    if (document.hidden) return;
    const t = (now - this.t0) / 1000;
    if (!this.arrastando) {
      if (this.vel.lengthSq() > 1e-6) { this.girar(this.vel.x, this.vel.y); this.vel.multiplyScalar(0.93); }
      if (now - this.ultimoToque > 1400) {
        // solto há um tempo: volta ao repouso (3D: com balanço lento; 2D: de frente, parado)
        const alvo = new THREE.Quaternion();
        if (this.modo === '2d') alvo.identity();
        else {
          const s = calmo() ? 0 : 1;
          alvo.setFromEuler(new THREE.Euler(this.repouso.x + Math.sin(t * 0.7) * 0.05 * s, this.repouso.y + Math.sin(t * 0.45) * 0.32 * s, Math.sin(t * 0.5) * 0.02 * s));
        }
        this.q.slerp(alvo, this.modo === '2d' ? 0.12 : 0.035);
      }
    }
    this.pivo.quaternion.copy(this.q);
    if (this.giro > 0.001) { this.giro *= 0.86; this.pivo.rotateY(this.giro); }
    this.renderer.render(this.scene, this.camera);
  };

  private liberar() {
    for (const t of this.texturas) t.dispose();
    for (const m of this.materiais) m.dispose();
    this.texturas = []; this.materiais = [];
  }

  dispose() {
    cancelAnimationFrame(this.raf); this.ro.disconnect();
    this.canvas.removeEventListener('pointerdown', this.down);
    this.liberar(); this.scene.environment?.dispose();
    this.renderer.dispose(); this.renderer.forceContextLoss();
  }
}

/** Para saber se dá para usar o 3D antes de abrir a folha (senão a folha mostra a capa 2D). */
export function webglDisponivel(): boolean {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
