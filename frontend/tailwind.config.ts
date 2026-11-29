import type { Config } from "tailwindcss";

// ─── Sistema de tokens — Crisoverde ────────────────────────────────────────
// Paleta pensada a partir do assunto: reflorestamento/reciclagem (verdes),
// a Crisomoeda (dourado envelhecido, não um dourado genérico de "prêmio"),
// e um papel com leve matiz esverdeada em vez do bege genérico comum em UI
// gerada por IA.

const config: Config = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./hooks/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#EEF2EA",       // fundo base — papel com matiz verde-acinzentado
        ink: "#152018",         // texto principal — quase preto, puxado pra verde
        forest: {
          DEFAULT: "#1F5C3F",
          dark: "#123826",
          light: "#2F7A54",
        },
        moss: "#5C7A64",
        gold: {
          DEFAULT: "#C69B3A",   // Crisomoeda
          dark: "#9C7A28",
        },
        rust: "#B3492F",        // usado só para erro/alerta, com moderação
        line: "#D9DFD2",        // bordas e divisores
        surface: "#FFFFFF",
        // Tokens da tela /chat. Os valores vivem em app/globals.css (variáveis CSS, tema claro e escuro);
        // aqui só apontamos para elas, para que `bg-criso-panel/60` etc. continuem funcionando.
        criso: {
          bg: "rgb(var(--c-bg) / <alpha-value>)",
          panel: "rgb(var(--c-panel) / <alpha-value>)",
          surface: "rgb(var(--c-surface) / <alpha-value>)",
          raised: "rgb(var(--c-raised) / <alpha-value>)",
          soft: "rgb(var(--c-soft) / <alpha-value>)", // verde suave: item ativo, bolha do usuário
          line: "rgb(var(--c-line) / <alpha-value>)",
          text: "rgb(var(--c-text) / <alpha-value>)",
          muted: "rgb(var(--c-muted) / <alpha-value>)",
          faint: "rgb(var(--c-faint) / <alpha-value>)",
          accent: "rgb(var(--c-accent) / <alpha-value>)", // verde principal: ícones, foco, indicadores
          link: "rgb(var(--c-link) / <alpha-value>)", // verde legível como TEXTO sobre o fundo
          primary: "rgb(var(--c-primary) / <alpha-value>)", // preenchimento de botões
          "primary-hover": "rgb(var(--c-primary-hover) / <alpha-value>)",
          "primary-fg": "rgb(var(--c-primary-fg) / <alpha-value>)", // texto sobre o botão
          danger: "rgb(var(--c-danger) / <alpha-value>)",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "serif"],
        body: ["var(--font-body)", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
      borderRadius: {
        card: "14px",
      },
      boxShadow: {
        card: "0 1px 2px rgba(21,32,24,0.04), 0 8px 24px -12px rgba(21,32,24,0.12)",
      },
    },
  },
  plugins: [],
};

export default config;
