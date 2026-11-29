"use client";

import { useEffect } from "react";

/**
 * Mantém `--app-h` igual à altura VISÍVEL da tela. No iOS o teclado virtual não encolhe o `100dvh`: ele
 * cobre a página, e o campo de mensagem ficaria escondido atrás dele. Com `visualViewport` o layout
 * encolhe junto com o teclado e o campo continua visível. Sem suporte, vale o fallback `100dvh` do CSS.
 */
export function useViewportHeight() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const apply = () => {
      root.style.setProperty("--app-h", `${Math.round(vv.height)}px`);
      // o iOS rola a página para "mostrar" o campo; como o layout já encolheu, volta ao topo
      if (window.scrollY !== 0) window.scrollTo(0, 0);
    };
    apply();
    vv.addEventListener("resize", apply);
    vv.addEventListener("scroll", apply);
    return () => {
      vv.removeEventListener("resize", apply);
      vv.removeEventListener("scroll", apply);
      root.style.removeProperty("--app-h");
    };
  }, []);
}
