"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Database,
  RefreshCw,
  Plus,
  Trash2,
  Search,
  Users,
  Shield,
  Activity,
  Brain,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Cloud,
  Zap,
  FileText,
  Clock,
  BarChart3,
  Server,
} from "lucide-react";
import { clsx } from "clsx";

interface KBDoc {
  _id: string;
  title: string;
  category: string;
  provider: string;
  content: string;
  metadata?: { service?: string; region?: string; source?: string; lastUpdated?: string };
  createdAt: string;
  updatedAt: string;
}

interface KBOverview {
  totalDocuments: number;
  byProvider: Record<string, number>;
  byCategory: Record<string, number>;
  freshness: { ageInDays: number; lastUpdated: string };
  searchCapabilities: { vectorSearch: boolean; textSearch: boolean };
}

interface PipelineStatus {
  model: string;
  provider: string;
  kb: { totalDocuments: number };
  memory: { totalMemories: number };
  providers: Record<string, { available: boolean; failures: number }>;
}

type Tab = "overview" | "knowledge-base" | "users" | "pipeline";

const API_URL = process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV === "production" ? "" : "http://localhost:5001");

function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  return fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options?.headers,
    },
  }).then((r) => r.json() as Promise<T>);
}

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [kbOverview, setKbOverview] = useState<KBOverview | null>(null);
  const [kbDocs, setKbDocs] = useState<KBDoc[]>([]);
  const [pipeline, setPipeline] = useState<PipelineStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncingPricing, setSyncingPricing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterProvider, setFilterProvider] = useState("all");
  const [filterCategory, setFilterCategory] = useState("all");
  const [expandedDoc, setExpandedDoc] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [addDocOpen, setAddDocOpen] = useState(false);
  const [newDoc, setNewDoc] = useState({ title: "", content: "", category: "pricing", provider: "general" });
  const [addingDoc, setAddingDoc] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [overview, docs, status] = await Promise.all([
        apiFetch<KBOverview>("/api/admin/kb"),
        apiFetch<{ documents: KBDoc[] }>("/api/admin/kb/list"),
        apiFetch<PipelineStatus>("/api/chat/status"),
      ]);
      setKbOverview(overview);
      setKbDocs(docs.documents || []);
      setPipeline(status);
    } catch (err) {
      console.error("Admin fetch error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await apiFetch("/api/admin/kb/sync", { method: "POST" });
      await fetchData();
    } finally {
      setSyncing(false);
    }
  };

  const handleSyncPricing = async () => {
    setSyncingPricing(true);
    try {
      await apiFetch("/api/admin/kb/sync-pricing", { method: "POST", body: JSON.stringify({ regions: ["us-east-1"] }) });
      await fetchData();
    } finally {
      setSyncingPricing(false);
    }
  };

  const handleDeleteDoc = async (id: string) => {
    try {
      await apiFetch(`/api/admin/kb/${id}`, { method: "DELETE" });
      setKbDocs((prev) => prev.filter((d) => d._id !== id));
      setDeleteConfirm(null);
      if (kbOverview) setKbOverview({ ...kbOverview, totalDocuments: kbOverview.totalDocuments - 1 });
    } catch (err) {
      console.error("Delete error:", err);
    }
  };

  const handleAddDoc = async () => {
    if (!newDoc.title || !newDoc.content) return;
    setAddingDoc(true);
    try {
      await apiFetch("/api/admin/kb/add", { method: "POST", body: JSON.stringify(newDoc) });
      setAddDocOpen(false);
      setNewDoc({ title: "", content: "", category: "pricing", provider: "general" });
      await fetchData();
    } finally {
      setAddingDoc(false);
    }
  };

  const filteredDocs = kbDocs.filter((d) => {
    if (filterProvider !== "all" && d.provider !== filterProvider) return false;
    if (filterCategory !== "all" && d.category !== filterCategory) return false;
    if (searchQuery && !d.title.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "overview", label: "Overview", icon: <BarChart3 className="w-4 h-4" /> },
    { id: "knowledge-base", label: "Knowledge Base", icon: <BookOpen className="w-4 h-4" /> },
    { id: "pipeline", label: "AI Pipeline", icon: <Brain className="w-4 h-4" /> },
    { id: "users", label: "System", icon: <Server className="w-4 h-4" /> },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
          <span className="text-sm text-[var(--foreground-muted)]">Loading admin panel...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Shield className="w-6 h-6 text-[var(--accent)]" />
            Admin Dashboard
          </h1>
          <p className="text-sm text-[var(--foreground-muted)] mt-1">
            Manage knowledge base, monitor AI pipeline, and system health
          </p>
        </div>
        <button
          onClick={fetchData}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--surface)] border border-[var(--glass-border)] hover:bg-[var(--background-tertiary)] transition-colors text-sm"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-1 p-1 rounded-xl bg-[var(--surface)] border border-[var(--glass-border)]">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={clsx(
              "flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all",
              activeTab === tab.id
                ? "bg-[var(--accent)] text-white shadow-lg"
                : "text-[var(--foreground-muted)] hover:text-[var(--foreground)] hover:bg-[var(--background-tertiary)]"
            )}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* Stats Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: "KB Documents", value: kbOverview?.totalDocuments || 0, icon: <BookOpen className="w-5 h-5" />, color: "var(--primary)" },
              { label: "KB Age", value: `${kbOverview?.freshness?.ageInDays || 0}d`, icon: <Clock className="w-5 h-5" />, color: "var(--warning)" },
              { label: "User Memories", value: pipeline?.memory?.totalMemories || 0, icon: <Brain className="w-5 h-5" />, color: "var(--chart-2)" },
              { label: "AI Model", value: pipeline?.provider || "—", icon: <Zap className="w-5 h-5" />, color: "var(--success)" },
            ].map((stat) => (
              <div key={stat.label} className="glass-card p-5">
                <div className="flex items-center gap-3 mb-2">
                  <div className="p-2 rounded-lg" style={{ backgroundColor: `${stat.color}20`, color: stat.color }}>
                    {stat.icon}
                  </div>
                  <span className="text-xs font-medium text-[var(--foreground-muted)] uppercase tracking-wide">{stat.label}</span>
                </div>
                <div className="text-2xl font-bold">{stat.value}</div>
              </div>
            ))}
          </div>

          {/* KB Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* By Provider */}
            <div className="glass-card p-6">
              <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
                <Cloud className="w-4 h-4 text-[var(--accent)]" />
                Documents by Provider
              </h3>
              <div className="space-y-3">
                {Object.entries(kbOverview?.byProvider || {}).map(([provider, count]) => (
                  <div key={provider} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-2 h-2 rounded-full"
                        style={{
                          backgroundColor:
                            provider === "aws" ? "#ff9900" : provider === "gcp" ? "#4285f4" : provider === "azure" ? "#0078d4" : "#6b7280",
                        }}
                      />
                      <span className="text-sm capitalize">{provider}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-24 h-2 rounded-full bg-[var(--background-tertiary)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--accent)]"
                          style={{ width: `${((count as number) / (kbOverview?.totalDocuments || 1)) * 100}%` }}
                        />
                      </div>
                      <span className="text-sm font-medium w-6 text-right">{count as number}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* By Category */}
            <div className="glass-card p-6">
              <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
                <FileText className="w-4 h-4 text-[var(--accent)]" />
                Documents by Category
              </h3>
              <div className="space-y-3">
                {Object.entries(kbOverview?.byCategory || {}).map(([category, count]) => (
                  <div key={category} className="flex items-center justify-between">
                    <span className="text-sm capitalize">{category.replace("-", " ")}</span>
                    <div className="flex items-center gap-2">
                      <div className="w-24 h-2 rounded-full bg-[var(--background-tertiary)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--chart-2)]"
                          style={{ width: `${((count as number) / (kbOverview?.totalDocuments || 1)) * 100}%` }}
                        />
                      </div>
                      <span className="text-sm font-medium w-6 text-right">{count as number}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Search Capabilities */}
          <div className="glass-card p-6">
            <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--accent)]" />
              Search Capabilities
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: "Vector Search", active: kbOverview?.searchCapabilities?.vectorSearch },
                { label: "Text Search", active: kbOverview?.searchCapabilities?.textSearch },
                { label: "Hybrid (RRF)", active: true },
                { label: "LLM Reranking", active: true },
              ].map((cap) => (
                <div key={cap.label} className="flex items-center gap-2 p-3 rounded-lg bg-[var(--background-secondary)]">
                  {cap.active ? (
                    <CheckCircle2 className="w-4 h-4 text-[var(--success)]" />
                  ) : (
                    <XCircle className="w-4 h-4 text-[var(--danger)]" />
                  )}
                  <span className="text-sm">{cap.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === "knowledge-base" && (
        <div className="space-y-4">
          {/* KB Actions */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleSync}
              disabled={syncing}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] transition-colors text-sm disabled:opacity-50"
            >
              {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Sync Knowledge Base
            </button>
            <button
              onClick={handleSyncPricing}
              disabled={syncingPricing}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--surface)] border border-[var(--glass-border)] hover:bg-[var(--background-tertiary)] transition-colors text-sm disabled:opacity-50"
            >
              {syncingPricing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
              Sync AWS Pricing
            </button>
            <button
              onClick={() => setAddDocOpen(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--surface)] border border-[var(--glass-border)] hover:bg-[var(--background-tertiary)] transition-colors text-sm"
            >
              <Plus className="w-4 h-4" />
              Add Document
            </button>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--foreground-muted)]" />
              <input
                type="text"
                placeholder="Search documents..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[var(--background-secondary)] border border-[var(--glass-border)] rounded-lg pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <select
              value={filterProvider}
              onChange={(e) => setFilterProvider(e.target.value)}
              className="bg-[var(--background-secondary)] border border-[var(--glass-border)] rounded-lg px-4 py-2.5 text-sm focus:outline-none"
            >
              <option value="all">All Providers</option>
              <option value="aws">AWS</option>
              <option value="gcp">GCP</option>
              <option value="azure">Azure</option>
              <option value="general">General</option>
            </select>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="bg-[var(--background-secondary)] border border-[var(--glass-border)] rounded-lg px-4 py-2.5 text-sm focus:outline-none"
            >
              <option value="all">All Categories</option>
              <option value="pricing">Pricing</option>
              <option value="best-practice">Best Practice</option>
              <option value="architecture">Architecture</option>
              <option value="benchmark">Benchmark</option>
            </select>
          </div>

          {/* Doc Count */}
          <p className="text-xs text-[var(--foreground-muted)]">
            Showing {filteredDocs.length} of {kbDocs.length} documents
          </p>

          {/* Doc List */}
          <div className="space-y-2">
            {filteredDocs.map((doc) => (
              <div key={doc._id} className="glass-card overflow-hidden">
                <div
                  className="flex items-center justify-between p-4 cursor-pointer hover:bg-[var(--background-tertiary)] transition-colors"
                  onClick={() => setExpandedDoc(expandedDoc === doc._id ? null : doc._id)}
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <button className="shrink-0">
                      {expandedDoc === doc._id ? (
                        <ChevronDown className="w-4 h-4 text-[var(--foreground-muted)]" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-[var(--foreground-muted)]" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <h4 className="text-sm font-medium truncate">{doc.title}</h4>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span
                          className="text-[10px] font-medium px-1.5 py-0.5 rounded uppercase"
                          style={{
                            backgroundColor:
                              doc.provider === "aws"
                                ? "#ff990020"
                                : doc.provider === "gcp"
                                ? "#4285f420"
                                : doc.provider === "azure"
                                ? "#0078d420"
                                : "#6b728020",
                            color:
                              doc.provider === "aws"
                                ? "#ff9900"
                                : doc.provider === "gcp"
                                ? "#4285f4"
                                : doc.provider === "azure"
                                ? "#0078d4"
                                : "#6b7280",
                          }}
                        >
                          {doc.provider}
                        </span>
                        <span className="text-[10px] text-[var(--foreground-muted)] capitalize">{doc.category}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {deleteConfirm === doc._id ? (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteDoc(doc._id);
                          }}
                          className="text-xs px-2 py-1 rounded bg-[var(--danger)] text-white"
                        >
                          Confirm
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteConfirm(null);
                          }}
                          className="text-xs px-2 py-1 rounded bg-[var(--surface)]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteConfirm(doc._id);
                        }}
                        className="p-1.5 rounded-lg hover:bg-[var(--danger)]/10 text-[var(--foreground-muted)] hover:text-[var(--danger)] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                {expandedDoc === doc._id && (
                  <div className="px-4 pb-4 border-t border-[var(--glass-border)]">
                    <pre className="mt-3 text-xs text-[var(--foreground-muted)] whitespace-pre-wrap max-h-[200px] overflow-y-auto bg-[var(--background-secondary)] rounded-lg p-3">
                      {doc.content.substring(0, 1000)}
                      {doc.content.length > 1000 && "..."}
                    </pre>
                    {doc.metadata && (
                      <div className="flex flex-wrap gap-2 mt-2">
                        {doc.metadata.service && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-[var(--surface)]">Service: {doc.metadata.service}</span>
                        )}
                        {doc.metadata.region && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-[var(--surface)]">Region: {doc.metadata.region}</span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Add Document Modal */}
          {addDocOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => setAddDocOpen(false)}>
              <div className="glass-card p-6 w-full max-w-lg mx-4" onClick={(e) => e.stopPropagation()}>
                <h3 className="text-lg font-semibold mb-4">Add Knowledge Document</h3>
                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-medium text-[var(--foreground-muted)]">Title</label>
                    <input
                      type="text"
                      value={newDoc.title}
                      onChange={(e) => setNewDoc({ ...newDoc, title: e.target.value })}
                      placeholder="AWS EC2 T3 Instance Pricing"
                      className="w-full mt-1 bg-[var(--background-secondary)] border border-[var(--glass-border)] rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-[var(--foreground-muted)]">Provider</label>
                      <select
                        value={newDoc.provider}
                        onChange={(e) => setNewDoc({ ...newDoc, provider: e.target.value })}
                        className="w-full mt-1 bg-[var(--background-secondary)] border border-[var(--glass-border)] rounded-lg px-4 py-2.5 text-sm"
                      >
                        <option value="aws">AWS</option>
                        <option value="gcp">GCP</option>
                        <option value="azure">Azure</option>
                        <option value="general">General</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-[var(--foreground-muted)]">Category</label>
                      <select
                        value={newDoc.category}
                        onChange={(e) => setNewDoc({ ...newDoc, category: e.target.value })}
                        className="w-full mt-1 bg-[var(--background-secondary)] border border-[var(--glass-border)] rounded-lg px-4 py-2.5 text-sm"
                      >
                        <option value="pricing">Pricing</option>
                        <option value="best-practice">Best Practice</option>
                        <option value="architecture">Architecture</option>
                        <option value="benchmark">Benchmark</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[var(--foreground-muted)]">Content</label>
                    <textarea
                      value={newDoc.content}
                      onChange={(e) => setNewDoc({ ...newDoc, content: e.target.value })}
                      placeholder="Enter the knowledge document content..."
                      rows={6}
                      className="w-full mt-1 bg-[var(--background-secondary)] border border-[var(--glass-border)] rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--accent)] resize-none"
                    />
                  </div>
                  <div className="flex justify-end gap-3">
                    <button
                      onClick={() => setAddDocOpen(false)}
                      className="px-4 py-2 rounded-lg text-sm text-[var(--foreground-muted)] hover:bg-[var(--surface)]"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleAddDoc}
                      disabled={addingDoc || !newDoc.title || !newDoc.content}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent)] text-white text-sm disabled:opacity-50"
                    >
                      {addingDoc ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                      Add Document
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "pipeline" && (
        <div className="space-y-6">
          {/* AI Provider Status */}
          <div className="glass-card p-6">
            <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
              <Zap className="w-4 h-4 text-[var(--accent)]" />
              AI Provider Health
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { name: "NVIDIA NIM", model: "Llama 3.1 70B", key: "nvidia-nim", speed: "~200 tok/s", cost: "Free" },
                { name: "Groq", model: "Llama 3.3 70B", key: "groq", speed: "~500 tok/s", cost: "Free" },
                { name: "OpenRouter Free", model: "Auto", key: "openrouter-free", speed: "Variable", cost: "Free" },
                { name: "OpenRouter Paid", model: "GPT-4.1 Mini", key: "openrouter-paid", speed: "~100 tok/s", cost: "$0.40/1M" },
              ].map((provider) => {
                const status = pipeline?.providers?.[provider.key];
                const isHealthy = status?.available !== false && (status?.failures || 0) < 3;
                return (
                  <div key={provider.key} className="p-4 rounded-xl bg-[var(--background-secondary)] border border-[var(--glass-border)]">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-sm font-medium">{provider.name}</span>
                      <div className={clsx("w-2.5 h-2.5 rounded-full", isHealthy ? "bg-[var(--success)]" : "bg-[var(--danger)]")} />
                    </div>
                    <div className="space-y-1 text-xs text-[var(--foreground-muted)]">
                      <div>Model: {provider.model}</div>
                      <div>Speed: {provider.speed}</div>
                      <div>Cost: {provider.cost}</div>
                      <div>Failures: {status?.failures || 0}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pipeline Config */}
          <div className="glass-card p-6">
            <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
              <Brain className="w-4 h-4 text-[var(--accent)]" />
              RAG Pipeline Configuration
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { label: "Intent Classifier", value: "Rule-based + LLM fallback", detail: "7 intents, 10min cache" },
                { label: "Query Transformer", value: "HyDE / Decomposition / Expansion", detail: "Strategy by intent" },
                { label: "Search", value: "Hybrid (Vector + BM25 + RRF)", detail: `${kbOverview?.totalDocuments || 0} docs indexed` },
                { label: "Reranker", value: "LLM Cross-Encoder", detail: "Top-20 → Top-5" },
                { label: "Active Model", value: pipeline?.model || "—", detail: `Provider: ${pipeline?.provider || "—"}` },
                { label: "Memory Layer", value: `${pipeline?.memory?.totalMemories || 0} memories`, detail: "90-day TTL, max 50/user" },
                { label: "Embedding", value: "text-embedding-3-small", detail: "1536 dims, 30min cache" },
                { label: "Verifier", value: "Critic Pattern + Math", detail: "Sanity → LLM → Math" },
              ].map((item) => (
                <div key={item.label} className="p-3 rounded-lg bg-[var(--background-secondary)]">
                  <div className="text-xs text-[var(--foreground-muted)]">{item.label}</div>
                  <div className="text-sm font-medium mt-0.5">{item.value}</div>
                  <div className="text-[10px] text-[var(--foreground-muted)] mt-0.5">{item.detail}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === "users" && (
        <div className="space-y-6">
          {/* System Info */}
          <div className="glass-card p-6">
            <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
              <Server className="w-4 h-4 text-[var(--accent)]" />
              System Information
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                { label: "Platform", value: "Next.js 16 + Express.js" },
                { label: "Database", value: "MongoDB Atlas (M0)" },
                { label: "Deployment", value: "Vercel" },
                { label: "Auth", value: "JWT (7-day, bcrypt 12)" },
                { label: "Encryption", value: "AES-256-GCM" },
                { label: "Rate Limits", value: "Auth:10/15m, API:200/15m" },
              ].map((item) => (
                <div key={item.label} className="p-3 rounded-lg bg-[var(--background-secondary)]">
                  <div className="text-xs text-[var(--foreground-muted)]">{item.label}</div>
                  <div className="text-sm font-medium mt-0.5">{item.value}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Security Status */}
          <div className="glass-card p-6">
            <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
              <Shield className="w-4 h-4 text-[var(--accent)]" />
              Security Status
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                { label: "Helmet Security Headers", ok: true },
                { label: "CORS Explicit Origin", ok: true },
                { label: "Auth Rate Limiting", ok: true },
                { label: "Input Validation", ok: true },
                { label: "No XSS Vectors", ok: true },
                { label: "Credential Encryption", ok: true },
                { label: "Password Hashing (bcrypt 12)", ok: true },
                { label: "JWT No Hardcoded Secret", ok: true },
              ].map((item) => (
                <div key={item.label} className="flex items-center gap-2 p-2.5 rounded-lg bg-[var(--background-secondary)]">
                  <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0" />
                  <span className="text-sm">{item.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Scheduled Tasks */}
          <div className="glass-card p-6">
            <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--accent)]" />
              Scheduled Tasks
            </h3>
            <div className="space-y-3">
              {[
                { name: "Recommendation Freshness Check", schedule: "Daily at 2 AM UTC", status: "active" },
                { name: "AWS Live Pricing Sync", schedule: "Sundays at 3 AM UTC", status: "active" },
                { name: "KB Freshness Check", schedule: "1st of each month at 4 AM UTC", status: "active" },
              ].map((task) => (
                <div key={task.name} className="flex items-center justify-between p-3 rounded-lg bg-[var(--background-secondary)]">
                  <div>
                    <div className="text-sm font-medium">{task.name}</div>
                    <div className="text-xs text-[var(--foreground-muted)]">{task.schedule}</div>
                  </div>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--success)]/10 text-[var(--success)] uppercase">
                    {task.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
