"use client";

import { useEffect, useState, useCallback } from "react";
import { Loader2, RefreshCw, Activity } from "lucide-react";
import { StatCard } from "@/components/StatCard";
import { MetricsChart } from "@/components/MetricsChart";
import { UsersTable } from "@/components/UsersTable";
import { SecurityTable } from "@/components/SecurityTable";
import { api } from "@/lib/api";
import type {
  OverviewMetrics,
  MetricsSeriesResponse,
  AdminUserRow,
  SecurityIpRow,
  HealthInfo,
} from "@/lib/types";

type AIProvider = { provider: string; modelId: string; configured: boolean; status: string; priceKind: string; allowedByCostPolicy: boolean; capabilities: { text: boolean; vision: boolean; streaming: boolean; json: boolean; embeddings: boolean } };
type AIProvidersStatus = { defaultProvider: string; allowPaidModels: boolean; paidProvidersAllowed: string[]; maxRetries: number; providers: AIProvider[] };

type Range = "weekly" | "monthly";

export default function AdminDashboardPage() {
  const [range, setRange] = useState<Range>("weekly");
  const [overview, setOverview] = useState<OverviewMetrics | null>(null);
  const [series, setSeries] = useState<MetricsSeriesResponse | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [ips, setIps] = useState<SecurityIpRow[]>([]);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [flagged, setFlagged] = useState<Array<{ id: string; excerpt: string; updatedAt: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiProviders, setAiProviders] = useState<AIProvidersStatus | null>(null);
  const [providerTests, setProviderTests] = useState<Record<string, string>>({});

  const loadAll = useCallback(async (currentRange: Range, isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [overviewData, seriesData, usersData, ipsData, healthData, flaggedData, providersData] = await Promise.all([
        api.get<OverviewMetrics>("/admin/metrics/overview"),
        api.get<MetricsSeriesResponse>(`/admin/metrics/series?range=${currentRange}`),
        api.get<{ users: AdminUserRow[] }>("/admin/users?limit=50"),
        api.get<{ ips: SecurityIpRow[] }>("/admin/security/ips?limit=20"),
        api.get<HealthInfo>("/health"),
        api.get<{ items: Array<{ id: string; excerpt: string; updatedAt: string }> }>("/admin/feedback/negative?limit=20"),
        api.get<AIProvidersStatus>("/admin/ai/providers").catch(() => null),
      ]);
      setOverview(overviewData);
      setSeries(seriesData);
      setUsers(usersData.users);
      setIps(ipsData.ips);
      setHealth(healthData);
      setFlagged(flaggedData.items);
      setAiProviders(providersData);
    } catch {
      setError("Não foi possível carregar os dados do painel. Tente atualizar.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAll(range);
  }, [range, loadAll]);

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-forest" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-semibold">Métricas gerais</h1>
          <p className="text-sm text-ink/55">Visão semanal e mensal de uso e segurança.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-full border border-line bg-surface p-1">
            <RangeButton active={range === "weekly"} onClick={() => setRange("weekly")}>
              Semanal
            </RangeButton>
            <RangeButton active={range === "monthly"} onClick={() => setRange("monthly")}>
              Mensal
            </RangeButton>
          </div>
          <button
            onClick={() => loadAll(range, true)}
            disabled={refreshing}
            className="btn-secondary !px-3 !py-2"
            aria-label="Atualizar dados"
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {error && (
        <p className="rounded-lg bg-rust/10 px-4 py-2.5 text-sm text-rust" role="alert">
          {error}
        </p>
      )}

      {aiProviders && (
        <section className="card space-y-4 p-4" aria-labelledby="ai-providers-heading">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><h2 id="ai-providers-heading" className="font-display text-sm font-semibold">Provedores de IA</h2>
              <p className="mt-1 text-xs text-ink/55">Padrão: {aiProviders.defaultProvider} · pagos {aiProviders.allowPaidModels ? "liberados globalmente" : aiProviders.paidProvidersAllowed.length ? `liberados: ${aiProviders.paidProvidersAllowed.join(", ")}` : "bloqueados"} · até {aiProviders.maxRetries} tentativas de fallback</p></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {aiProviders.providers.map((provider) => (
              <div key={provider.provider} className="rounded-xl border border-line p-3">
                <div className="flex items-start justify-between gap-2"><div><p className="font-medium capitalize">{provider.provider}</p><p className="break-all text-xs text-ink/55">{provider.modelId}</p></div>
                  <span className="rounded-full bg-paper px-2 py-1 text-[11px] text-ink/65">{provider.status}</span></div>
                <p className="mt-2 text-xs text-ink/55">{provider.configured ? "Credencial configurada" : "Credencial ausente"} · custo: {provider.priceKind} · {provider.allowedByCostPolicy ? "permitido" : "bloqueado por política"}</p>
                <p className="mt-1 text-xs text-ink/45">Texto {provider.capabilities.text ? "✓" : "—"} · visão {provider.capabilities.vision ? "✓" : "—"} · streaming {provider.capabilities.streaming ? "✓" : "—"} · embeddings {provider.capabilities.embeddings ? "✓" : "—"}</p>
                <div className="mt-3 flex items-center gap-2"><button className="btn-secondary !px-3 !py-1.5 text-xs" disabled={!provider.configured || providerTests[provider.provider] === "testando"} onClick={async () => {
                  setProviderTests((state) => ({ ...state, [provider.provider]: "testando" }));
                  try { const result = await api.post<{ ok: boolean; latencyMs: number; detail: string }>(`/admin/ai/providers/${provider.provider}/test`); setProviderTests((state) => ({ ...state, [provider.provider]: `${result.ok ? "OK" : "Falhou"} · ${result.latencyMs} ms · ${result.detail}` })); }
                  catch { setProviderTests((state) => ({ ...state, [provider.provider]: "Teste falhou. Verifique os logs e a configuração no servidor." })); }
                }}>Testar conexão</button><span role="status" className="text-xs text-ink/55">{providerTests[provider.provider] || ""}</span></div>
              </div>
            ))}
          </div>
        </section>
      )}

      {overview && (
        <>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <StatCard
            label="Usuários totais"
            value={overview.totalUsers}
            hint={`+${range === "weekly" ? overview.newUsersThisWeek : overview.newUsersThisMonth} no período`}
          />
          <StatCard label="Usuários ativos (7 dias)" value={overview.activeUsers7d} tone="default" />
          <StatCard
            label="Mensagens no chat"
            value={overview.totalChatMessages}
            hint={`+${range === "weekly" ? overview.chatMessagesThisWeek : overview.chatMessagesThisMonth} no período`}
          />
          <StatCard
            label="Crisomoedas emitidas"
            value={Math.round(overview.totalCrisomoedas)}
            tone="gold"
          />
          <StatCard
            label="IPs bloqueados agora"
            value={overview.blockedIpsActive}
            hint={`${overview.suspiciousEvents7d} eventos suspeitos (7d)`}
            tone={overview.blockedIpsActive > 0 ? "rust" : "default"}
          />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="Tokens processados" value={overview.totalTokens.toLocaleString("pt-BR")} hint={`Entrada ${overview.promptTokens.toLocaleString("pt-BR")} · saída ${overview.outputTokens.toLocaleString("pt-BR")}`} />
          <StatCard label="Custo calculado (USD)" value={overview.estimatedCostUsd === null ? "—" : `$${overview.estimatedCostUsd.toFixed(4)}`} hint={overview.costUnknownRequests ? `${overview.costUnknownRequests} chamadas sem preço conhecido` : "soma de chamadas com preço conhecido"} tone="gold" />
          <StatCard label="Resposta média" value={overview.averageRequestLatencyMs === null ? "—" : `${overview.averageRequestLatencyMs} ms`} hint="Requisição completa, incluindo persistência" />
          <StatCard label="Resposta lenta (P95)" value={overview.p95RequestLatencyMs === null ? "—" : `${overview.p95RequestLatencyMs} ms`} hint="5% das respostas demoram mais" />
          <StatCard label="IA (média)" value={overview.averageLatencyMs === null ? "—" : `${overview.averageLatencyMs} ms`} />
          <StatCard label="Busca (média)" value={overview.averageSearchLatencyMs === null ? "—" : `${overview.averageSearchLatencyMs} ms`} />
          <StatCard label="Primeiro trecho" value={overview.averageFirstTokenLatencyMs === null ? "—" : `${overview.averageFirstTokenLatencyMs} ms`} hint="Tempo até começar a resposta" />
          <div className="card flex items-center gap-3 p-4">
            <span className={`flex h-10 w-10 items-center justify-center rounded-full ${health?.status === "ok" ? "bg-forest/10 text-forest" : "bg-rust/10 text-rust"}`}><Activity size={18} /></span>
            <div><p className="text-xs text-ink/55">API</p><p className="font-semibold">{health?.status === "ok" ? "Online" : "Indisponível"}</p><p className="text-xs text-ink/50">Pesquisa {health?.search === "on" ? "ativa" : "desativada"}</p></div>
          </div>
        </div>
        <div className="card p-4"><h2 className="mb-3 font-display text-sm font-semibold">Avaliações das respostas</h2><p className="text-sm text-ink/65">{overview.positiveRatings} positivas · {overview.negativeRatings} negativas</p></div>
        {overview.topTopics.length > 0 && <div className="card p-4"><h2 className="mb-3 font-display text-sm font-semibold">Temas mais frequentes (classificação aproximada)</h2><div className="flex flex-wrap gap-2">{overview.topTopics.map((item) => <span key={item.topic} className="rounded-full bg-paper px-3 py-1.5 text-xs text-ink/70">{item.topic.replaceAll("_", " ")} · {item.count}</span>)}</div></div>}
        <div className="card overflow-hidden"><div className="border-b border-line px-4 py-3"><h2 className="font-display text-sm font-semibold">Respostas sinalizadas para revisão</h2><p className="mt-1 text-xs text-ink/50">Amostras limitadas da resposta, sem pergunta nem identificação do usuário.</p></div>{flagged.length ? <ul className="divide-y divide-line">{flagged.map((item) => <li key={item.id} className="space-y-1 px-4 py-3"><p className="whitespace-pre-wrap text-sm">{item.excerpt}{item.excerpt.length >= 500 ? "…" : ""}</p><time className="block text-xs text-ink/45">{new Date(item.updatedAt).toLocaleString("pt-BR")}</time></li>)}</ul> : <p className="px-4 py-5 text-sm text-ink/50">Nenhuma resposta negativa registrada.</p>}</div>
        </>
      )}

      {series && (
        <div className="grid gap-4 sm:grid-cols-3">
          <MetricsChart
            title="Novos usuários"
            data={series.newUsers}
            color="#1F5C3F"
            range={range}
          />
          <MetricsChart
            title="Mensagens de chat"
            data={series.chatMessages}
            color="#C69B3A"
            range={range}
          />
          <MetricsChart
            title="Eventos de segurança"
            data={series.securityEvents}
            color="#B3492F"
            range={range}
          />
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <UsersTable users={users} />
        <SecurityTable ips={ips} />
      </div>
    </div>
  );
}

function RangeButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
        active ? "bg-forest text-white" : "text-ink/60 hover:text-forest"
      }`}
    >
      {children}
    </button>
  );
}
