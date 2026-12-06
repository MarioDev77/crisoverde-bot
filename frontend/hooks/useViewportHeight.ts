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
    const root = document.documentElement;
    const apply = () => {
      const visibleHeight = vv?.height ?? window.innerHeight;
      const visibleTop = vv?.offsetTop ?? 0;
      root.style.setProperty("--app-h", `${Math.round(visibleHeight)}px`);
      root.style.setProperty("--app-top", `${Math.round(visibleTop)}px`);
      // o iOS rola a página para "mostrar" o campo; como o layout já encolheu, volta ao topo
      if (window.scrollY !== 0) window.scrollTo(0, 0);
    };
    document.documentElement.classList.add("criso-chat-active");
    document.body.classList.add("criso-chat-active");
    apply();
    vv?.addEventListener("resize", apply);
    vv?.addEventListener("scroll", apply);
    window.addEventListener("resize", apply);
    window.addEventListener("orientationchange", apply);
    return () => {
      vv?.removeEventListener("resize", apply);
      vv?.removeEventListener("scroll", apply);
      window.removeEventListener("resize", apply);
      window.removeEventListener("orientationchange", apply);
      root.style.removeProperty("--app-h");
      root.style.removeProperty("--app-top");
      root.classList.remove("criso-chat-active");
      document.body.classList.remove("criso-chat-active");
    };
  }, []);
}
