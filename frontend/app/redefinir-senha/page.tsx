"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

export default function RedefinirSenhaPage() {
  const [password, setPassword] = useState("");
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("token") || "";
    setToken(value);
    window.history.replaceState({}, "", "/redefinir-senha");
  }, []);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    if (!token) { setMessage("Link inválido ou expirado. Solicite outro e-mail de recuperação."); setBusy(false); return; }
    try { const result = await api.post<{ message: string }>("/auth/password-reset/confirm", { token, password }); setMessage(result.message); }
    catch { setMessage("Não foi possível redefinir. Confira os requisitos da senha e o prazo do link."); }
    finally { setBusy(false); }
  }
  return <main className="contour-bg flex min-h-screen items-center justify-center px-6 py-16"><section className="card w-full max-w-md space-y-5 p-8"><h1 className="font-display text-2xl font-semibold">Criar nova senha</h1><form onSubmit={submit} className="space-y-4"><input className="field-input" type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="8–128 caracteres, com letras e números"/><button className="btn-primary w-full" disabled={busy}>{busy ? "Salvando..." : "Redefinir senha"}</button></form>{message && <p role="status" className="text-sm text-ink/70">{message}</p>}<Link className="block text-center text-sm text-forest hover:underline" href="/login">Voltar ao login</Link></section></main>;
}
