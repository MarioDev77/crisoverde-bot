"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

export default function VerificarEmailPage() {
  const [message, setMessage] = useState("Verificando seu link...");
  const [error, setError] = useState(false);

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token");
    if (!token) {
      setMessage("Confira sua caixa de entrada para encontrar o link de confirmação. Se nenhum e-mail chegar, o envio ainda pode não estar configurado.");
      return;
    }
    window.history.replaceState({}, "", "/verificar-email");
    api.post<{ message: string }>("/auth/verify-email", { token })
      .then((result) => setMessage(result.message))
      .catch(() => { setError(true); setMessage("Este link é inválido, já foi usado ou expirou. Solicite um novo link e tente novamente."); });
  }, []);

  return <main className="contour-bg flex min-h-screen items-center justify-center px-6 py-16"><section className="card w-full max-w-md space-y-4 p-8 text-center"><h1 className="font-display text-2xl font-semibold">Confirmação de e-mail</h1><p className={error ? "text-rust" : "text-ink/70"}>{message}</p><Link className="btn-primary inline-flex justify-center" href="/login">Ir para entrar</Link></section></main>;
}
