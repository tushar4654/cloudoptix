import { Router, Response } from 'express';
import { auth, AuthRequest } from '../middleware/auth';

const router = Router();

// Mock Kubernetes data
const mockClusters = [
  {
    id: 'eks-prod-us-east-1',
    name: 'production-cluster',
    provider: 'aws',
    region: 'us-east-1',
    version: '1.28',
    status: 'active',
    nodeCount: 12,
    podCount: 87,
    monthlySpend: 3420.50,
    cpuAllocated: 48,
    cpuUsed: 28.8,
    memAllocated: 192,
    memUsed: 115.2,
    namespaces: [
      {
        name: 'production',
        podCount: 42,
        cpuRequest: 24,
        cpuUsed: 18.5,
        memRequest: 96,
        memUsed: 72.3,
        monthlyCost: 1850.00,
        services: ['api-gateway', 'user-service', 'payment-service', 'notification-service', 'analytics-engine'],
      },
      {
        name: 'staging',
        podCount: 28,
        cpuRequest: 16,
        cpuUsed: 5.2,
        memRequest: 64,
        memUsed: 19.8,
        monthlyCost: 920.50,
        services: ['api-gateway-staging', 'user-service-staging', 'payment-staging'],
      },
      {
        name: 'monitoring',
        podCount: 12,
        cpuRequest: 6,
        cpuUsed: 4.1,
        memRequest: 24,
        memUsed: 18.7,
        monthlyCost: 450.00,
        services: ['prometheus', 'grafana', 'alertmanager', 'node-exporter'],
      },
      {
        name: 'kube-system',
        podCount: 5,
        cpuRequest: 2,
        cpuUsed: 1.0,
        memRequest: 8,
        memUsed: 4.2,
        monthlyCost: 200.00,
        services: ['coredns', 'kube-proxy', 'aws-node'],
      },
    ],
  },
  {
    id: 'gke-staging-us-central1',
    name: 'staging-cluster',
    provider: 'gcp',
    region: 'us-central1',
    version: '1.27',
    status: 'active',
    nodeCount: 4,
    podCount: 23,
    monthlySpend: 890.25,
    cpuAllocated: 16,
    cpuUsed: 4.8,
    memAllocated: 64,
    memUsed: 22.4,
    namespaces: [
      {
        name: 'dev',
        podCount: 15,
        cpuRequest: 10,
        cpuUsed: 3.2,
        memRequest: 40,
        memUsed: 14.8,
        monthlyCost: 580.25,
        services: ['dev-api', 'dev-frontend', 'dev-worker'],
      },
      {
        name: 'ci-cd',
        podCount: 8,
        cpuRequest: 6,
        cpuUsed: 1.6,
        memRequest: 24,
        memUsed: 7.6,
        monthlyCost: 310.00,
        services: ['jenkins', 'sonarqube', 'docker-registry'],
      },
    ],
  },
];

// Mock pod-level data
const mockPods = [
  { name: 'api-gateway-7d8b6c5-x2k9f', namespace: 'production', cluster: 'eks-prod-us-east-1', cpuRequest: 500, cpuUsed: 380, memRequest: 1024, memUsed: 780, status: 'Running', restarts: 0, age: '14d' },
  { name: 'user-service-5f7a9c3-m4p2q', namespace: 'production', cluster: 'eks-prod-us-east-1', cpuRequest: 1000, cpuUsed: 420, memRequest: 2048, memUsed: 890, status: 'Running', restarts: 2, age: '7d' },
  { name: 'payment-service-8c3d1e6-r7t5v', namespace: 'production', cluster: 'eks-prod-us-east-1', cpuRequest: 750, cpuUsed: 620, memRequest: 1536, memUsed: 1200, status: 'Running', restarts: 0, age: '21d' },
  { name: 'notification-svc-2a9f4b-k8n3w', namespace: 'production', cluster: 'eks-prod-us-east-1', cpuRequest: 250, cpuUsed: 45, memRequest: 512, memUsed: 120, status: 'Running', restarts: 0, age: '30d' },
  { name: 'analytics-engine-6e1c7d-p5s8r', namespace: 'production', cluster: 'eks-prod-us-east-1', cpuRequest: 2000, cpuUsed: 1650, memRequest: 4096, memUsed: 3200, status: 'Running', restarts: 1, age: '5d' },
  { name: 'api-gateway-stg-4b2a8f-j6m1p', namespace: 'staging', cluster: 'eks-prod-us-east-1', cpuRequest: 500, cpuUsed: 80, memRequest: 1024, memUsed: 180, status: 'Running', restarts: 0, age: '3d' },
  { name: 'prometheus-0', namespace: 'monitoring', cluster: 'eks-prod-us-east-1', cpuRequest: 1000, cpuUsed: 750, memRequest: 4096, memUsed: 3400, status: 'Running', restarts: 0, age: '60d' },
  { name: 'grafana-5c8d2e-n4r7t', namespace: 'monitoring', cluster: 'eks-prod-us-east-1', cpuRequest: 500, cpuUsed: 320, memRequest: 1024, memUsed: 650, status: 'Running', restarts: 0, age: '45d' },
];

// K8s optimization recommendations
const mockK8sRecommendations = [
  {
    type: 'idle-namespace',
    title: 'Schedule staging namespace for business hours only',
    description: 'The staging namespace has very low utilization (32% CPU, 31% memory). Scheduling it for business hours only (Mon-Fri 8am-6pm) could save ~70% of its costs.',
    namespace: 'staging',
    cluster: 'eks-prod-us-east-1',
    currentCost: 920.50,
    projectedSavings: 644.35,
    effort: 'medium',
    risk: 'low',
  },
  {
    type: 'overprovisioned-pod',
    title: 'Rightsize notification-service pod',
    description: 'notification-service is using only 18% of requested CPU (45m/250m) and 23% of requested memory (120Mi/512Mi). Reduce requests to match actual usage with 30% headroom.',
    namespace: 'production',
    cluster: 'eks-prod-us-east-1',
    currentCost: 45.00,
    projectedSavings: 28.50,
    effort: 'low',
    risk: 'low',
  },
  {
    type: 'overprovisioned-pod',
    title: 'Rightsize user-service pod',
    description: 'user-service is using 42% of requested CPU (420m/1000m). Consider reducing CPU request to 600m to better match actual usage patterns.',
    namespace: 'production',
    cluster: 'eks-prod-us-east-1',
    currentCost: 120.00,
    projectedSavings: 48.00,
    effort: 'low',
    risk: 'low',
  },
  {
    type: 'spot-opportunity',
    title: 'Move CI/CD workloads to spot/preemptible nodes',
    description: 'CI/CD namespace pods are fault-tolerant and short-lived — ideal for spot instances. Moving to spot nodes could save 60-70% on compute.',
    namespace: 'ci-cd',
    cluster: 'gke-staging-us-central1',
    currentCost: 310.00,
    projectedSavings: 217.00,
    effort: 'medium',
    risk: 'low',
  },
];

/**
 * GET /api/kubernetes/clusters
 */
router.get('/clusters', auth, async (req: AuthRequest, res: Response) => {
  try {
    const clusters = mockClusters.map(c => ({
      id: c.id,
      name: c.name,
      provider: c.provider,
      region: c.region,
      version: c.version,
      status: c.status,
      nodeCount: c.nodeCount,
      podCount: c.podCount,
      monthlySpend: c.monthlySpend,
      cpuUtilization: Math.round((c.cpuUsed / c.cpuAllocated) * 100),
      memoryUtilization: Math.round((c.memUsed / c.memAllocated) * 100),
      namespaceCount: c.namespaces.length,
    }));
    res.json({ clusters });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch clusters' });
  }
});

/**
 * GET /api/kubernetes/namespaces
 */
router.get('/namespaces', auth, async (req: AuthRequest, res: Response) => {
  try {
    const clusterId = req.query.clusterId as string;
    const allNamespaces = mockClusters.flatMap(c =>
      c.namespaces.map(ns => ({
        ...ns,
        clusterId: c.id,
        clusterName: c.name,
        cpuUtilization: Math.round((ns.cpuUsed / ns.cpuRequest) * 100),
        memoryUtilization: Math.round((ns.memUsed / ns.memRequest) * 100),
      }))
    );
    const filtered = clusterId ? allNamespaces.filter(ns => ns.clusterId === clusterId) : allNamespaces;
    res.json({ namespaces: filtered });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch namespaces' });
  }
});

/**
 * GET /api/kubernetes/pods
 */
router.get('/pods', auth, async (req: AuthRequest, res: Response) => {
  try {
    const namespace = req.query.namespace as string;
    const pods = namespace ? mockPods.filter(p => p.namespace === namespace) : mockPods;
    res.json({
      pods: pods.map(p => ({
        ...p,
        cpuUtilization: Math.round((p.cpuUsed / p.cpuRequest) * 100),
        memUtilization: Math.round((p.memUsed / p.memRequest) * 100),
      })),
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch pods' });
  }
});

/**
 * GET /api/kubernetes/recommendations
 */
router.get('/recommendations', auth, async (req: AuthRequest, res: Response) => {
  try {
    res.json({
      recommendations: mockK8sRecommendations,
      totalSavings: mockK8sRecommendations.reduce((sum, r) => sum + r.projectedSavings, 0),
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch K8s recommendations' });
  }
});

export default router;
