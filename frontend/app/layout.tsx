import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { AuthProvider } from "@/lib/auth-context";
import "./design-tokens.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Crisoverde — Assistente de Sustentabilidade",
  description: "Tire dúvidas sobre reciclagem, Crisomoeda e o CrisoApp com a IA da Crisoverde.",
};

// viewport-fit=cover libera as áreas seguras do iPhone (env(safe-area-inset-*)); o chat usa isso no campo de mensagem.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Aplica o tema salvo (ou o do sistema) ANTES da primeira pintura, para a tela não piscar.
// Texto estático, sem dados do usuário.
const THEME_INIT = `try{var t=localStorage.getItem("criso-theme");if(t==="dark"||(t!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const requestHeaders = await headers();
  const nonce = requestHeaders.get("x-nonce") ?? undefined;
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
