// Peças de exemplo. "tem" = a pessoa tem a peça; "nivel" = raridade (0 comum … 3 ultrarrara).
const NIVEIS = [
  { nome: "Comum",      cor: "var(--comum)",   txt: "Peças de entrada da coleção." },
  { nome: "Incomum",    cor: "var(--incomum)", txt: "Mais personalidade e detalhes." },
  { nome: "Rara",       cor: "var(--rara)",    txt: "Peças de destaque, geralmente limitadas." },
  { nome: "Ultrarrara", cor: "var(--ultra)",   txt: "Topo da coleção: extremamente limitadas." },
];
const PECAS = [
  { n: 1, nivel: 0, tem: true }, { n: 2, nivel: 0, tem: true }, { n: 3, nivel: 1, tem: true },
  { n: 4, nivel: 2, tem: true },  { n: 5, nivel: 0, tem: true }, { n: 6, nivel: 3, tem: true },
  { n: 7, nivel: 1, tem: true },  { n: 8, nivel: 2, tem: false }, { n: 9, nivel: 3, tem: false },
  { n: 10, nivel: 0, tem: false }, { n: 11, nivel: 1, tem: false }, { n: 12, nivel: 2, tem: false },
];

// Joaninha: cor pela raridade, pontos pretos. Desenhada em código, sem imagem externa.
const joaninha = (cor) => `<svg viewBox="0 0 40 40" aria-hidden="true">
  <circle cx="20" cy="22" r="14" fill="${cor}"/>
  <path d="M20 8v28" stroke="#0d0d0f" stroke-width="2"/>
  <circle cx="20" cy="9" r="6" fill="#111"/>
  <circle cx="14" cy="19" r="2.6" fill="#111"/><circle cx="26" cy="19" r="2.6" fill="#111"/>
  <circle cx="14" cy="28" r="2.6" fill="#111"/><circle cx="26" cy="28" r="2.6" fill="#111"/>
</svg>`;

const grid = document.getElementById("grid");
const resumo = document.getElementById("resumo");
let filtro = "todas";

function render() {
  const lista = PECAS.filter(p => filtro === "todas" || (filtro === "tenho") === p.tem);
  grid.innerHTML = "";
  for (const p of lista) {
    const nv = NIVEIS[p.nivel];
    const b = document.createElement("button");
    b.type = "button";
    b.className = "slot" + (p.tem ? "" : " falta");
    b.dataset.n = p.n;
    b.setAttribute("aria-label", `Peça ${p.n}, ${nv.nome}, ${p.tem ? "você tem" : "falta"}`);
    b.innerHTML = `<div class="art">${joaninha(nv.cor)}</div>
      <span class="num">Nº ${String(p.n).padStart(3, "0")}</span>
      <span class="nivel">${nv.nome}</span>`;
    b.addEventListener("click", () => abrir(p));
    grid.appendChild(b);
  }
  const tem = PECAS.filter(p => p.tem).length;
  resumo.textContent = `Você tem ${tem} de ${PECAS.length} peças`;
}

const folha = document.getElementById("folha");
const fundo = document.getElementById("fundo");
let aberta = null;

function abrir(p) {
  aberta = p;
  const nv = NIVEIS[p.nivel];
  document.getElementById("folha-t").textContent = `Nº ${String(p.n).padStart(3, "0")} · ${nv.nome}`;
  document.getElementById("folha-p").textContent = p.tem
    ? `Você tem esta peça. ${nv.txt}`
    : `Falta na sua coleção. ${nv.txt}`;
  folha.classList.add("on"); fundo.classList.add("on");
  folha.setAttribute("aria-hidden", "false");
  document.getElementById("fechar").focus();
}
function fechar() {
  folha.classList.remove("on"); fundo.classList.remove("on");
  folha.setAttribute("aria-hidden", "true");
  const el = grid.querySelector(`[data-n="${aberta && aberta.n}"]`);
  aberta = null;
  if (el) el.focus({ preventScroll: true });
}
document.getElementById("fechar").addEventListener("click", fechar);
fundo.addEventListener("click", fechar);
addEventListener("keydown", e => { if (e.key === "Escape" && aberta) fechar(); });

document.getElementById("partilhar").addEventListener("click", async () => {
  const dados = { title: "Coleção · demo", text: "Veja as peças que tenho e as que faltam.", url: location.href };
  try {
    if (navigator.share) await navigator.share(dados);
    else await navigator.clipboard.writeText(location.href);
  } catch (_) { /* cancelado pela pessoa */ }
});

document.querySelectorAll(".chip").forEach(c => c.addEventListener("click", () => {
  filtro = c.dataset.f;
  document.querySelectorAll(".chip").forEach(x => x.setAttribute("aria-pressed", String(x === c)));
  render();
}));

render();
