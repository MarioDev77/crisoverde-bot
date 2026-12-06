"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

export default function RecuperarSenhaPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    try { const result = await api.post<{ message: string }>("/auth/password-reset", { email }); setMessage(result.message); }
    catch { setMessage("Não foi possível processar agora. Tente novamente em alguns minutos."); }
    finally { setBusy(false); }
  }
  return <main className="contour-bg flex min-h-screen items-center justify-center px-6 py-16"><section className="card w-full max-w-md space-y-5 p-8"><h1 className="font-display text-2xl font-semibold">Recuperar senha</h1><p className="text-sm text-ink/70">Informe o e-mail da conta. Se houver uma conta, enviaremos instruções.</p><form onSubmit={submit} className="space-y-4"><input className="field-input" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="voce@exemplo.com"/><button className="btn-primary w-full" disabled={busy}>{busy ? "Enviando..." : "Enviar instruções"}</button></form>{message && <p role="status" className="text-sm text-ink/70">{message}</p>}<Link className="block text-center text-sm text-forest hover:underline" href="/login">Voltar ao login</Link></section></main>;
}
