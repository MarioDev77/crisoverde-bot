"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Archive, ArchiveRestore, ArrowLeft, FolderOpen, LoaderCircle, Plus, Trash2, X } from "lucide-react";
import { AuthGuard } from "@/components/AuthGuard";
import { Badge, Button, Card, Input, Tabs, Textarea, Toast } from "@/components/ui";
import { api } from "@/lib/api";

type Project = { id: string; name: string; description: string; status: "active" | "archived"; updatedAt: string };
type Filter = "active" | "archived";

function ProjectsWorkspace() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [filter, setFilter] = useState<Filter>("active");
  const [creating, setCreating] = useState(false);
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
    setBusy(true); setError("");
    try {
      await api.post("/projects", { name, description });
      setName(""); setDescription(""); setCreating(false); setFilter("active");
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível criar o projeto.");
    } finally { setBusy(false); }
  }

  async function update(project: Project, status: Filter) {
    try { await api.patch(`/projects/${project.id}`, { status }); await refresh(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Não foi possível atualizar o projeto."); }
  }

  async function remove(project: Project) {
    if (!window.confirm(`Excluir “${project.name}” com todos os documentos e notas?`)) return;
    try { await api.del(`/projects/${project.id}`); await refresh(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Não foi possível excluir o projeto."); }
  }

  const visible = projects.filter((p) => p.status === filter);
  const archivedCount = projects.filter((p) => p.status === "archived").length;

  return (
    <main className="criso-workspace min-h-screen bg-criso-bg text-criso-text">
      <header className="border-b border-criso-line">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
          <Link href="/chat" aria-label="Voltar ao chat" className="rounded-xl p-2 text-criso-muted hover:bg-criso-raised hover:text-criso-text"><ArrowLeft size={18} /></Link>
          <h1 className="criso-page-title mr-auto text-xl font-semibold">Projetos</h1>
          <Tabs<Filter> label="Filtro de projetos" value={filter} onChange={setFilter} items={[{ value: "active", label: "Ativos" }, { value: "archived", label: archivedCount ? `Arquivados (${archivedCount})` : "Arquivados" }]} />
          <Button variant="primary" size="compact" onClick={() => setCreating((v) => !v)}>{creating ? <X size={16} /> : <Plus size={16} />}{creating ? "Cancelar" : "Novo projeto"}</Button>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-5 px-5 py-6">
        {error && <Toast variant="error">{error}</Toast>}

        {creating && (
          <Card as="form" onSubmit={create} className="p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium">Nome
                <Input className="mt-1.5" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required autoFocus placeholder="Ex.: Relatórios 2026" />
              </label>
              <label className="text-sm font-medium">Descrição <span className="font-normal text-criso-faint">(opcional)</span>
                <Textarea className="mt-1.5 min-h-[44px]" rows={1} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
              </label>
            </div>
            <div className="mt-4 flex justify-end">
              <Button type="submit" variant="primary" disabled={busy || !name.trim()}>{busy && <LoaderCircle size={16} className="animate-spin" />}Criar projeto</Button>
            </div>
          </Card>
        )}

        {loading ? (
          <p className="py-12 text-center text-sm text-criso-muted">Carregando…</p>
        ) : visible.length === 0 ? (
          <Card className="border-dashed shadow-none">
            <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
              <span className="rounded-2xl border border-criso-line bg-criso-bg p-4 text-criso-muted"><FolderOpen size={26} strokeWidth={1.5} /></span>
              <p className="text-sm font-medium">{filter === "active" ? "Nenhum projeto ainda" : "Nenhum projeto arquivado"}</p>
              {filter === "active" && <p className="max-w-xs text-sm text-criso-muted">Um projeto reúne os documentos que você quer escrever, revisar e baixar em PDF.</p>}
              {filter === "active" && !creating && <Button variant="primary" size="compact" onClick={() => setCreating(true)}><Plus size={16} />Novo projeto</Button>}
            </div>
          </Card>
        ) : (
          <Card as="ul" className="divide-y divide-criso-line overflow-hidden">
            {visible.map((project) => (
              <li key={project.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
                <div className="min-w-0 flex-1 basis-56">
                  <Link href={`/studio/${project.id}`} className="block truncate font-semibold hover:text-criso-link">{project.name}</Link>
                  <p className="mt-0.5 truncate text-sm text-criso-muted">{project.description || "Sem descrição"}</p>
                  <p className="mt-1 text-xs text-criso-faint">Atualizado em {new Date(project.updatedAt).toLocaleDateString("pt-BR")}</p>
                </div>
                {project.status === "archived" && <Badge>Arquivado</Badge>}
                <div className="flex items-center gap-1">
                  <Link href={`/studio/${project.id}`} className="inline-flex min-h-[var(--ds-target-size)] items-center rounded-[var(--ds-radius-control)] border border-criso-line px-4 py-2 text-sm font-semibold hover:border-criso-accent hover:text-criso-link">Abrir</Link>
                  <Button variant="quiet" size="compact" onClick={() => void update(project, project.status === "active" ? "archived" : "active")} aria-label={project.status === "active" ? "Arquivar projeto" : "Reativar projeto"} title={project.status === "active" ? "Arquivar" : "Reativar"}>
                    {project.status === "active" ? <Archive size={17} /> : <ArchiveRestore size={17} />}
                  </Button>
                  <Button variant="quiet" size="compact" onClick={() => void remove(project)} aria-label="Excluir projeto" title="Excluir" className="text-criso-danger hover:bg-criso-danger/10"><Trash2 size={17} /></Button>
                </div>
              </li>
            ))}
          </Card>
        )}
      </div>
    </main>
  );
}

export default function ProjectsPage() {
  return <AuthGuard dark><ProjectsWorkspace /></AuthGuard>;
}
