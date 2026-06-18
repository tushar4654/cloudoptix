"use client";

import { useEffect, useState } from "react";
import {
  Cloud, Server, Cpu, MemoryStick, TrendingDown, AlertTriangle,
  ChevronDown, ChevronRight, Layers, Box, Zap, ArrowRight,
  RefreshCw
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV === "production" ? "" : "http://localhost:5001");

function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

async function fetchK8s(path: string) {
  const token = getToken();
  const res = await fetch(`${API_URL}/api/kubernetes${path}`, {
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  if (!res.ok) throw new Error(`Failed to fetch ${path}`);
  return res.json();
}

type Cluster = {
  id: string; name: string; provider: string; region: string; version: string;
  status: string; nodeCount: number; podCount: number; monthlySpend: number;
  cpuUtilization: number; memoryUtilization: number; namespaceCount: number;
};

type Namespace = {
  name: string; clusterId: string; clusterName: string; podCount: number;
  cpuRequest: number; cpuUsed: number; memRequest: number; memUsed: number;
  monthlyCost: number; cpuUtilization: number; memoryUtilization: number;
  services: string[];
};

type Pod = {
  name: string; namespace: string; cluster: string; cpuRequest: number;
  cpuUsed: number; memRequest: number; memUsed: number; status: string;
  restarts: number; age: string; cpuUtilization: number; memUtilization: number;
};

type K8sRecommendation = {
  type: string; title: string; description: string; namespace: string;
  cluster: string; currentCost: number; projectedSavings: number;
  effort: string; risk: string;
};

function UtilizationBar({ value, label }: { value: number; label: string }) {
  const getColor = (v: number) => {
    if (v < 30) return 'var(--chart-4)';
    if (v < 70) return 'var(--success)';
    if (v < 85) return 'var(--warning)';
    return 'var(--danger)';
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[var(--foreground-muted)]">{label}</span>
        <span className="font-medium" style={{ color: getColor(value) }}>{value}%</span>
      </div>
      <div className="h-2 rounded-full bg-[var(--surface)] overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${value}%`, backgroundColor: getColor(value) }}
        />
      </div>
    </div>
  );
}

export default function KubernetesPage() {
  const [clusters, setClusters] = useState<Cluster[]>([]);
  const [namespaces, setNamespaces] = useState<Namespace[]>([]);
  const [pods, setPods] = useState<Pod[]>([]);
  const [recommendations, setRecommendations] = useState<K8sRecommendation[]>([]);
  const [totalSavings, setTotalSavings] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selectedCluster, setSelectedCluster] = useState<string | null>(null);
  const [selectedNamespace, setSelectedNamespace] = useState<string | null>(null);
  const [expandedRec, setExpandedRec] = useState<number | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [clustersRes, namespacesRes, podsRes, recsRes] = await Promise.all([
        fetchK8s('/clusters'),
        fetchK8s('/namespaces'),
        fetchK8s('/pods'),
        fetchK8s('/recommendations'),
      ]);
      setClusters(clustersRes.clusters || []);
      setNamespaces(namespacesRes.namespaces || []);
      setPods(podsRes.pods || []);
      setRecommendations(recsRes.recommendations || []);
      setTotalSavings(recsRes.totalSavings || 0);
    } catch (err) {
      console.error("Failed to load K8s data:", err);
    } finally {
      setLoading(false);
    }
  }

  const totalSpend = clusters.reduce((s, c) => s + c.monthlySpend, 0);
  const totalPods = clusters.reduce((s, c) => s + c.podCount, 0);
  const totalNodes = clusters.reduce((s, c) => s + c.nodeCount, 0);
  const avgCpu = clusters.length > 0 ? Math.round(clusters.reduce((s, c) => s + c.cpuUtilization, 0) / clusters.length) : 0;
  const avgMem = clusters.length > 0 ? Math.round(clusters.reduce((s, c) => s + c.memoryUtilization, 0) / clusters.length) : 0;

  const filteredNamespaces = selectedCluster
    ? namespaces.filter(ns => ns.clusterId === selectedCluster)
    : namespaces;

  const filteredPods = selectedNamespace
    ? pods.filter(p => p.namespace === selectedNamespace)
    : pods;

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[60vh]">
        <div className="flex items-center gap-3 text-[var(--foreground-muted)]">
          <RefreshCw className="w-5 h-5 animate-spin" />
          <span>Loading Kubernetes data...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8 space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-[var(--foreground)]">Kubernetes Costs</h1>
          <p className="text-[var(--foreground-muted)] mt-1">Monitor and optimize container workload spending</p>
        </div>
        <button
          onClick={loadData}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] hover:bg-[var(--primary)]/20 transition-colors text-sm font-medium"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-5 gap-4">
        {[
          { label: "Total K8s Spend", value: `$${totalSpend.toLocaleString()}`, sub: "/month", icon: <Cloud className="w-5 h-5" />, color: "var(--primary)" },
          { label: "Clusters", value: clusters.length.toString(), sub: "active", icon: <Server className="w-5 h-5" />, color: "var(--chart-1)" },
          { label: "Nodes", value: totalNodes.toString(), sub: "running", icon: <Layers className="w-5 h-5" />, color: "var(--chart-2)" },
          { label: "Pods", value: totalPods.toString(), sub: "deployed", icon: <Box className="w-5 h-5" />, color: "var(--chart-4)" },
          { label: "Potential Savings", value: `$${Math.round(totalSavings).toLocaleString()}`, sub: "/month", icon: <TrendingDown className="w-5 h-5" />, color: "var(--success)" },
        ].map((card, i) => (
          <div key={i} className="card p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm text-[var(--foreground-muted)]">{card.label}</span>
              <div className="p-2 rounded-lg" style={{ backgroundColor: `color-mix(in srgb, ${card.color} 15%, transparent)` }}>
                <div style={{ color: card.color }}>{card.icon}</div>
              </div>
            </div>
            <div className="text-2xl font-bold text-[var(--foreground)]">
              {card.value}<span className="text-sm font-normal text-[var(--foreground-muted)] ml-1">{card.sub}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Cluster Utilization */}
      <div className="grid grid-cols-2 gap-6">
        {clusters.map(cluster => (
          <div
            key={cluster.id}
            className={`card p-5 cursor-pointer transition-all hover:border-[var(--primary)]/30 ${selectedCluster === cluster.id ? 'border-[var(--primary)]/50 ring-1 ring-[var(--primary)]/20' : ''}`}
            onClick={() => setSelectedCluster(selectedCluster === cluster.id ? null : cluster.id)}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[var(--chart-1)]/20 to-[var(--chart-1)]/5 flex items-center justify-center">
                  <Cloud className="w-5 h-5 text-[var(--chart-1)]" />
                </div>
                <div>
                  <h3 className="font-semibold text-[var(--foreground)]">{cluster.name}</h3>
                  <p className="text-xs text-[var(--foreground-muted)]">
                    {cluster.provider.toUpperCase()} • {cluster.region} • v{cluster.version}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <div className="text-lg font-bold text-[var(--foreground)]">
                  ${cluster.monthlySpend.toLocaleString()}<span className="text-sm font-normal text-[var(--foreground-muted)]">/mo</span>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full ${cluster.status === 'active' ? 'bg-[var(--success)]/10 text-[var(--success)]' : 'bg-[var(--warning)]/10 text-[var(--warning)]'}`}>
                  {cluster.status}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <UtilizationBar value={cluster.cpuUtilization} label="CPU Utilization" />
              <UtilizationBar value={cluster.memoryUtilization} label="Memory Utilization" />
            </div>
            <div className="flex items-center gap-4 mt-3 text-xs text-[var(--foreground-muted)]">
              <span>{cluster.nodeCount} nodes</span>
              <span>{cluster.podCount} pods</span>
              <span>{cluster.namespaceCount} namespaces</span>
            </div>
          </div>
        ))}
      </div>

      {/* Namespace Breakdown */}
      <div className="card">
        <div className="p-5 border-b border-[var(--glass-border)]">
          <h3 className="font-semibold text-[var(--foreground)]">
            Namespace Cost Breakdown
            {selectedCluster && <span className="text-sm font-normal text-[var(--foreground-muted)] ml-2">
              (filtered by {clusters.find(c => c.id === selectedCluster)?.name})
            </span>}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-[var(--glass-border)]">
                {['Namespace', 'Cluster', 'Pods', 'CPU (req/used)', 'Memory (req/used)', 'Cost/mo', 'CPU%', 'Mem%'].map(h => (
                  <th key={h} className="text-left text-xs font-medium text-[var(--foreground-muted)] py-3 px-5">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredNamespaces.map((ns, i) => (
                <tr
                  key={`${ns.clusterId}-${ns.name}`}
                  className={`border-b border-[var(--glass-border)]/50 hover:bg-[var(--surface-hover)] cursor-pointer transition-colors ${selectedNamespace === ns.name ? 'bg-[var(--primary)]/5' : ''}`}
                  onClick={() => setSelectedNamespace(selectedNamespace === ns.name ? null : ns.name)}
                >
                  <td className="py-3 px-5">
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-[var(--chart-2)]" />
                      <span className="font-medium text-sm text-[var(--foreground)]">{ns.name}</span>
                    </div>
                  </td>
                  <td className="py-3 px-5 text-sm text-[var(--foreground-muted)]">{ns.clusterName}</td>
                  <td className="py-3 px-5 text-sm text-[var(--foreground)]">{ns.podCount}</td>
                  <td className="py-3 px-5 text-sm text-[var(--foreground-muted)]">{ns.cpuRequest} / {ns.cpuUsed.toFixed(1)} cores</td>
                  <td className="py-3 px-5 text-sm text-[var(--foreground-muted)]">{ns.memRequest} / {ns.memUsed.toFixed(1)} GiB</td>
                  <td className="py-3 px-5 text-sm font-medium text-[var(--foreground)]">${ns.monthlyCost.toLocaleString()}</td>
                  <td className="py-3 px-5">
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                      ns.cpuUtilization < 40 ? 'bg-[var(--warning)]/10 text-[var(--warning)]' :
                      ns.cpuUtilization > 80 ? 'bg-[var(--danger)]/10 text-[var(--danger)]' :
                      'bg-[var(--success)]/10 text-[var(--success)]'
                    }`}>
                      {ns.cpuUtilization}%
                    </span>
                  </td>
                  <td className="py-3 px-5">
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                      ns.memoryUtilization < 40 ? 'bg-[var(--warning)]/10 text-[var(--warning)]' :
                      ns.memoryUtilization > 80 ? 'bg-[var(--danger)]/10 text-[var(--danger)]' :
                      'bg-[var(--success)]/10 text-[var(--success)]'
                    }`}>
                      {ns.memoryUtilization}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pod-level detail when namespace selected */}
      {selectedNamespace && filteredPods.length > 0 && (
        <div className="card">
          <div className="p-5 border-b border-[var(--glass-border)]">
            <h3 className="font-semibold text-[var(--foreground)]">
              Pods in <span className="text-[var(--primary)]">{selectedNamespace}</span>
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-[var(--glass-border)]">
                  {['Pod Name', 'Status', 'CPU (req/used)', 'Memory (req/used)', 'CPU%', 'Mem%', 'Restarts', 'Age'].map(h => (
                    <th key={h} className="text-left text-xs font-medium text-[var(--foreground-muted)] py-3 px-5">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredPods.map(pod => (
                  <tr key={pod.name} className="border-b border-[var(--glass-border)]/50 hover:bg-[var(--surface-hover)] transition-colors">
                    <td className="py-3 px-5">
                      <div className="flex items-center gap-2">
                        <Box className="w-4 h-4 text-[var(--chart-4)]" />
                        <span className="text-sm font-mono text-[var(--foreground)]">{pod.name.length > 35 ? pod.name.slice(0, 35) + '...' : pod.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-5">
                      <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--success)]/10 text-[var(--success)]">{pod.status}</span>
                    </td>
                    <td className="py-3 px-5 text-sm text-[var(--foreground-muted)]">{pod.cpuRequest}m / {pod.cpuUsed}m</td>
                    <td className="py-3 px-5 text-sm text-[var(--foreground-muted)]">{pod.memRequest}Mi / {pod.memUsed}Mi</td>
                    <td className="py-3 px-5">
                      <UtilizationBar value={pod.cpuUtilization} label="" />
                    </td>
                    <td className="py-3 px-5">
                      <UtilizationBar value={pod.memUtilization} label="" />
                    </td>
                    <td className="py-3 px-5 text-sm text-[var(--foreground)]">{pod.restarts}</td>
                    <td className="py-3 px-5 text-sm text-[var(--foreground-muted)]">{pod.age}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* K8s Optimization Recommendations */}
      <div className="card">
        <div className="p-5 border-b border-[var(--glass-border)]">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-[var(--foreground)]">Optimization Recommendations</h3>
              <p className="text-xs text-[var(--foreground-muted)] mt-1">AI-detected savings opportunities for your Kubernetes workloads</p>
            </div>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[var(--success)]/10 border border-[var(--success)]/20">
              <TrendingDown className="w-4 h-4 text-[var(--success)]" />
              <span className="text-sm font-semibold text-[var(--success)]">${Math.round(totalSavings).toLocaleString()}/mo</span>
            </div>
          </div>
        </div>
        <div className="divide-y divide-[var(--glass-border)]/50">
          {recommendations.map((rec, i) => (
            <div key={i} className="p-5">
              <div
                className="flex items-center justify-between cursor-pointer"
                onClick={() => setExpandedRec(expandedRec === i ? null : i)}
              >
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${
                    rec.type === 'idle-namespace' ? 'bg-[var(--warning)]/10' :
                    rec.type === 'spot-opportunity' ? 'bg-[var(--chart-4)]/10' :
                    'bg-[var(--primary)]/10'
                  }`}>
                    {rec.type === 'idle-namespace' ? <AlertTriangle className="w-4 h-4 text-[var(--warning)]" /> :
                     rec.type === 'spot-opportunity' ? <Zap className="w-4 h-4 text-[var(--chart-4)]" /> :
                     <Cpu className="w-4 h-4 text-[var(--primary)]" />}
                  </div>
                  <div>
                    <h4 className="font-medium text-sm text-[var(--foreground)]">{rec.title}</h4>
                    <p className="text-xs text-[var(--foreground-muted)]">{rec.namespace} • {rec.cluster}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-sm font-semibold text-[var(--success)]">-${Math.round(rec.projectedSavings).toLocaleString()}/mo</span>
                  <div className="flex items-center gap-2 text-xs text-[var(--foreground-muted)]">
                    <span className={`px-2 py-0.5 rounded-full ${rec.effort === 'low' ? 'bg-[var(--success)]/10 text-[var(--success)]' : 'bg-[var(--warning)]/10 text-[var(--warning)]'}`}>
                      {rec.effort} effort
                    </span>
                    <span className={`px-2 py-0.5 rounded-full ${rec.risk === 'low' ? 'bg-[var(--success)]/10 text-[var(--success)]' : 'bg-[var(--warning)]/10 text-[var(--warning)]'}`}>
                      {rec.risk} risk
                    </span>
                  </div>
                  {expandedRec === i ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                </div>
              </div>
              {expandedRec === i && (
                <div className="mt-3 pl-12 pr-4">
                  <p className="text-sm text-[var(--foreground-secondary)] leading-relaxed">{rec.description}</p>
                  <div className="flex items-center gap-6 mt-3 text-xs text-[var(--foreground-muted)]">
                    <span>Current: <strong className="text-[var(--foreground)]">${rec.currentCost.toLocaleString()}/mo</strong></span>
                    <ArrowRight className="w-3 h-3" />
                    <span>Projected: <strong className="text-[var(--success)]">${(rec.currentCost - rec.projectedSavings).toLocaleString()}/mo</strong></span>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
