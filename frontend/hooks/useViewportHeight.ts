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
    let frame: number | null = null;
    let pendingHeight = false;
    let pendingTop = false;
    const schedule = (height: boolean, top: boolean) => {
      pendingHeight ||= height;
      pendingTop ||= top;
      if (frame !== null) return;
      frame = window.requestAnimationFrame(() => {
        frame = null;
        if (pendingHeight) {
          const visibleHeight = Math.max(1, Math.round(vv?.height ?? window.innerHeight));
          const nextHeight = `${visibleHeight}px`;
          if (root.style.getPropertyValue("--app-h") !== nextHeight) root.style.setProperty("--app-h", nextHeight);
        }
        if (pendingTop) {
          const visibleTop = Math.max(0, Math.round(vv?.offsetTop ?? 0));
          const nextTop = `${visibleTop}px`;
          if (root.style.getPropertyValue("--app-top") !== nextTop) root.style.setProperty("--app-top", nextTop);
        }
        pendingHeight = false;
        pendingTop = false;
      });
    };
    const apply = () => schedule(true, true);
    const applyTop = () => schedule(false, true);
    document.documentElement.classList.add("criso-chat-active");
    document.body.classList.add("criso-chat-active");
    apply();
    vv?.addEventListener("resize", apply);
    vv?.addEventListener("scroll", applyTop);
    window.addEventListener("resize", apply);
    window.addEventListener("orientationchange", apply);
    return () => {
      vv?.removeEventListener("resize", apply);
      vv?.removeEventListener("scroll", applyTop);
      window.removeEventListener("resize", apply);
      window.removeEventListener("orientationchange", apply);
      if (frame !== null) window.cancelAnimationFrame(frame);
      root.style.removeProperty("--app-h");
      root.style.removeProperty("--app-top");
      root.classList.remove("criso-chat-active");
      document.body.classList.remove("criso-chat-active");
    };
  }, []);
}
