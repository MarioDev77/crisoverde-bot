/**
 * Interação do mascote com a pessoa, sem re-render do React: um único ouvinte global
 * move os olhos de cada mascote registrado, e os sinais de "digitando"/"enviou" e o
 * sono por inatividade só ligam e desligam classes CSS nos SVGs.
 */
type Entry = { svg: SVGSVGElement; eyes: SVGGElement | null; listenTimer?: ReturnType<typeof setTimeout>; nodTimer?: ReturnType<typeof setTimeout> };

const entries = new Set<Entry>();
const SLEEP_AFTER_MS = 45_000;
let started = false;
let raf = 0;
let px = 0;
let py = 0;
let lastActivity = 0;
let sleepInterval: ReturnType<typeof setInterval> | undefined;
let reduced = false;

function wake() {
  lastActivity = Date.now();
  entries.forEach((e) => e.svg.classList.remove("criso-mascot--sleep"));
}

function updateEyes() {
  raf = 0;
  if (reduced) return;
  entries.forEach((e) => {
    if (!e.eyes) return;
    const r = e.svg.getBoundingClientRect();
    if (!r.width || r.bottom < 0 || r.top > window.innerHeight) return;
    const dx = px - (r.left + r.width / 2);
    const dy = py - (r.top + r.height / 2);
    const dist = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, dist / 180);
    e.eyes.style.transform = `translate(${((dx / dist) * k * 4.5).toFixed(2)}px, ${((dy / dist) * k * 3).toFixed(2)}px)`;
  });
}

function onPointer(ev: PointerEvent) {
  px = ev.clientX;
  py = ev.clientY;
  wake();
  if (!raf) raf = requestAnimationFrame(updateEyes);
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  lastActivity = Date.now();
  window.addEventListener("pointermove", onPointer, { passive: true });
  window.addEventListener("pointerdown", wake, { passive: true });
  window.addEventListener("keydown", wake, { passive: true });
  sleepInterval = setInterval(() => {
    if (Date.now() - lastActivity > SLEEP_AFTER_MS) entries.forEach((e) => e.svg.classList.add("criso-mascot--sleep"));
  }, 5000);
}

function stop() {
  if (!started) return;
  started = false;
  window.removeEventListener("pointermove", onPointer);
  window.removeEventListener("pointerdown", wake);
  window.removeEventListener("keydown", wake);
  if (sleepInterval) clearInterval(sleepInterval);
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
}

/** Registra um mascote interativo; devolve a função para desregistrar. */
export function registerMascot(svg: SVGSVGElement, eyes: SVGGElement | null): () => void {
  const entry: Entry = { svg, eyes };
  entries.add(entry);
  start();
  return () => {
    entries.delete(entry);
    clearTimeout(entry.listenTimer);
    clearTimeout(entry.nodTimer);
    if (!entries.size) stop();
  };
}

/** "typing": ele inclina a cabeça e escuta · "send": ele acena com a cabeça ao receber a mensagem. */
export function mascotSignal(type: "typing" | "send") {
  if (!started) return;
  wake();
  entries.forEach((e) => {
    if (type === "typing") {
      e.svg.classList.add("criso-mascot--listen");
      clearTimeout(e.listenTimer);
      e.listenTimer = setTimeout(() => e.svg.classList.remove("criso-mascot--listen"), 1400);
    } else {
      e.svg.classList.remove("criso-mascot--listen", "criso-mascot--nod");
      void e.svg.getBoundingClientRect(); // reinicia a animação se vier em sequência
      e.svg.classList.add("criso-mascot--nod");
      clearTimeout(e.nodTimer);
      e.nodTimer = setTimeout(() => e.svg.classList.remove("criso-mascot--nod"), 700);
    }
  });
}
