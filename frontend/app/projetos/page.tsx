"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Archive, ArrowLeft, FolderPlus, LoaderCircle, Trash2 } from "lucide-react";
import { AuthGuard } from "@/components/AuthGuard";
import { Badge, Button, Card, EmptyState, Input, Textarea, Toast } from "@/components/ui";
import { api } from "@/lib/api";

type Project = { id: string; name: string; description: string; status: "active" | "archived"; updatedAt: string };

function ProjectsWorkspace() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<{ projects: Project[] }>("/projects");
      setProjects(data.projects);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível carregar os projetos.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      await api.post("/projects", { name, description });
      setName("");
      setDescription("");
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível criar o projeto.");
    } finally {
      setBusy(false);
    }
  }

  async function update(project: Project, status: "active" | "archived") {
    try {
      await api.patch(`/projects/${project.id}`, { status });
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível atualizar o projeto.");
    }
  }

  async function remove(project: Project) {
    if (!window.confirm(`Excluir “${project.name}” e todos os arquivos e memórias deste projeto?`)) return;
    try {
      await api.del(`/projects/${project.id}`);
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível excluir o projeto.");
    }
  }

  return (
    <main className="criso-workspace min-h-screen bg-criso-bg text-criso-text">
      <header className="border-b border-criso-line bg-criso-panel/80 px-5 py-4">
        <div className="mx-auto flex max-w-5xl items-center gap-4">
          <Link href="/chat" aria-label="Voltar ao chat" className="rounded-[var(--ds-radius-control)] p-2 hover:bg-criso-raised"><ArrowLeft size={18} /></Link>
          <div>
            <p className="text-xs text-criso-muted">CRISO.AI · Studio</p>
            <h1 className="criso-page-title text-xl font-semibold">Meus Projetos</h1>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-5xl gap-6 p-5 lg:grid-cols-[320px_1fr]">
        <Card as="form" onSubmit={create} className="h-fit p-5">
          <h2 className="flex items-center gap-2 font-semibold"><FolderPlus size={18} />Novo projeto</h2>
          <label className="mt-5 block text-sm font-medium">Nome<Input className="mt-1.5" value={name} onChange={(event) => setName(event.target.value)} maxLength={100} required /></label>
          <label className="mt-4 block text-sm font-medium">Descrição<Textarea className="mt-1.5 min-h-24" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} /></label>
          <Button type="submit" variant="primary" className="mt-4 w-full" disabled={busy || !name.trim()}>
            {busy && <LoaderCircle size={16} className="animate-spin" />}
            Criar projeto
          </Button>
          <p className="mt-3 text-xs leading-relaxed text-criso-muted">Cada conta pode ter até 50 projetos. Arquivos ficam no banco da aplicação, com limite de 100 arquivos e 2 MB por projeto.</p>
        </Card>

        <section className="min-w-0">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Seus projetos</h2>
            <Button variant="quiet" size="compact" onClick={() => void refresh()}>Atualizar</Button>
          </div>
          {error && <Toast variant="error" className="mb-4">{error}</Toast>}
          {loading ? (
            <p className="py-8 text-center text-sm text-criso-muted">Carregando…</p>
          ) : projects.length === 0 ? (
            <Card className="border-dashed shadow-none">
              <EmptyState title="Seus projetos aparecerão aqui." />
            </Card>
          ) : (
            <ul className="space-y-3">
              {projects.map((project) => (
                <Card as="li" key={project.id} className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <Link href={`/studio/${project.id}`} className="font-semibold hover:text-criso-link">{project.name}</Link>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-criso-muted">{project.description || "Sem descrição"}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Badge variant={project.status === "active" ? "success" : "neutral"}>{project.status === "active" ? "Ativo" : "Arquivado"}</Badge>
                        <span className="text-xs text-criso-faint">Atualizado {new Date(project.updatedAt).toLocaleString("pt-BR")}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link href={`/studio/${project.id}`} className="inline-flex min-h-[var(--ds-target-size)] items-center rounded-[var(--ds-radius-control)] border border-criso-line px-3 py-2 text-sm hover:bg-criso-raised">Abrir Studio</Link>
                      <Button variant="quiet" size="compact" onClick={() => void update(project, project.status === "active" ? "archived" : "active")} aria-label={project.status === "active" ? "Arquivar projeto" : "Reativar projeto"} title={project.status === "active" ? "Arquivar projeto" : "Reativar projeto"}>
                        <Archive size={17} />
                      </Button>
                      <Button variant="quiet" size="compact" onClick={() => void remove(project)} aria-label="Excluir projeto" title="Excluir projeto" className="text-criso-danger hover:bg-criso-danger/10">
                        <Trash2 size={17} />
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

export default function ProjectsPage() {
  return <AuthGuard dark><ProjectsWorkspace /></AuthGuard>;
}
