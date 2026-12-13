/** Arrastar uma folha para baixo para fechar, com a mesma regra de `sheet.ts`: fecha se passar de 70 px, ou de 16 px com
 *  velocidade, ou se for um toque na alça; senão volta pela mola. Fica separado para a folha de /jogos (que não pode ser um
 *  <dialog> nativo, porque o canvas 3D precisa ficar por cima dela) usar a mesma sensação. */
export function arrastarParaFechar(el: HTMLElement, cab: HTMLElement, alca: HTMLElement, fechar: () => void) {
  const down = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    cab.setPointerCapture(e.pointerId);
    let y0 = e.clientY, dy = 0, v = 0, t = performance.now();
    el.classList.add('drag');
    const move = (ev: PointerEvent) => {
      const now = performance.now(), nd = Math.max(0, ev.clientY - y0);
      v = (nd - dy) / Math.max(1, now - t); t = now; dy = nd;
      el.style.transform = `translateY(${dy}px)`;
    };
    const fim = () => {
      cab.removeEventListener('pointermove', move); cab.removeEventListener('pointerup', fim); cab.removeEventListener('pointercancel', fim);
      const toque = dy < 6 && e.target === alca;
      const fecha = toque || dy > 70 || (dy > 16 && v > 0.5);
      if (fecha) fechar();          // quem fecha troca a classe no mesmo instante: a saída parte de onde o dedo largou
      el.classList.remove('drag'); el.style.transform = '';
    };
    cab.addEventListener('pointermove', move); cab.addEventListener('pointerup', fim); cab.addEventListener('pointercancel', fim);
  };
  cab.addEventListener('pointerdown', down);
  return () => cab.removeEventListener('pointerdown', down);
}
