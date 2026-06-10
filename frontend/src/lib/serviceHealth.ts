import { EurekaServiceResponse, EurekaInstance } from './api';

// ─── Status Types ─────────────────────────────────────────────────────────────

export type ServiceStatus = 'UP' | 'DEGRADED' | 'DOWN' | 'UNKNOWN';

export const STATUS_SEVERITY: Record<ServiceStatus, number> = {
    DOWN: 0,
    DEGRADED: 1,
    UNKNOWN: 2,
    UP: 3,
};

// ─── Derived Models ───────────────────────────────────────────────────────────

/**
 * Computed health model for a single (service, cluster) pair.
 * Derived entirely from raw EurekaServiceResponse data.
 */
export interface ServiceHealthModel {
    /** Stable key: `${nodeId}-${appName}` */
    serviceKey: string;
    appName: string;
    nodeId: number;
    nodeName: string;
    nodeLocation?: string | null;
    nodeUrl: string;
    nodeStatus: string;
    instances: EurekaInstance[];
    serviceStatus: ServiceStatus;
    healthyInstanceCount: number;
    unhealthyInstanceCount: number;
    totalInstanceCount: number;
    /** 0–100 */
    availabilityPercent: number;
    /** Epoch ms of the most recently updated instance, or null if unavailable */
    lastUpdatedTimestamp: number | null;
}

/** Alert entry grouped by service (excludes UP services). */
export interface GroupedAlert {
    serviceKey: string;
    appName: string;
    nodeName: string;
    serviceStatus: ServiceStatus;
    healthyInstanceCount: number;
    unhealthyInstanceCount: number;
    totalInstanceCount: number;
    /** Only the non-UP instances */
    affectedInstances: EurekaInstance[];
}

/** Enriched per-cluster summary. */
export interface ClusterSummary {
    nodeId: number;
    nodeName: string;
    nodeLocation?: string | null;
    nodeUrl: string;
    nodeStatus: string;
    uptime?: string;
    registeredServiceCount: number;
    registeredInstanceCount: number;
    unhealthyServiceCount: number;
    unhealthyInstanceCount: number;
    clusterStatus: 'healthy' | 'degraded' | 'unreachable';
}

/** Aggregate counts for the KPI row — always computed from unfiltered data. */
export interface DashboardStats {
    totalServices: number;
    upServices: number;
    degradedServices: number;
    downServices: number;
    unknownServices: number;
    totalInstances: number;
    healthyClusters: number;
    unhealthyClusters: number;
}

// ─── Filter / Sort Types ──────────────────────────────────────────────────────

export type SortOption = 'severity' | 'name' | 'cluster' | 'availability' | 'lastChecked';

export interface FilterState {
    search: string;
    clusterId: number | 'all';
    serviceName: string | 'all';
    locationFilter: 'all' | string;  // PDC, DR, or custom
    /** 'issues' = any non-UP status */
    statusFilter: 'all' | 'UP' | 'DEGRADED' | 'DOWN' | 'UNKNOWN' | 'issues';
}

export const DEFAULT_FILTERS: FilterState = {
    search: '',
    clusterId: 'all',
    serviceName: 'all',
    locationFilter: 'all',
    statusFilter: 'all',
};

// ─── Computation Helpers ──────────────────────────────────────────────────────

function deriveServiceStatus(instances: EurekaInstance[]): ServiceStatus {
    if (instances.length === 0) return 'UNKNOWN';
    const upCount = instances.filter(i => i.status === 'UP').length;
    if (upCount === instances.length) return 'UP';
    if (upCount === 0) return 'DOWN';
    return 'DEGRADED';
}

// ─── Public API ───────────────────────────────────────────────────────────────

export function buildServiceHealthModels(rawData: EurekaServiceResponse[]): ServiceHealthModel[] {
    const models: ServiceHealthModel[] = [];

    rawData.forEach(node => {
        node.apps.forEach(app => {
            const instances = app.instances;
            const healthyCount = instances.filter(i => i.status === 'UP').length;
            const latestTs = instances.reduce(
                (max, i) => Math.max(max, i.lastUpdatedTimestamp ?? 0),
                0
            );

            models.push({
                serviceKey: `${node.node_id}-${app.name}`,
                appName: app.name,
                nodeId: node.node_id,
                nodeName: node.node_name,
                nodeLocation: node.node_location,
                nodeUrl: node.url,
                nodeStatus: node.status,
                instances,
                serviceStatus: deriveServiceStatus(instances),
                healthyInstanceCount: healthyCount,
                unhealthyInstanceCount: instances.length - healthyCount,
                totalInstanceCount: instances.length,
                availabilityPercent:
                    instances.length > 0
                        ? Math.round((healthyCount / instances.length) * 100)
                        : 0,
                lastUpdatedTimestamp: latestTs > 0 ? latestTs : null,
            });
        });
    });

    return models;
}

export function buildGroupedAlerts(models: ServiceHealthModel[]): GroupedAlert[] {
    return models
        .filter(m => m.serviceStatus !== 'UP')
        .map(m => ({
            serviceKey: m.serviceKey,
            appName: m.appName,
            nodeName: m.nodeName,
            serviceStatus: m.serviceStatus,
            healthyInstanceCount: m.healthyInstanceCount,
            unhealthyInstanceCount: m.unhealthyInstanceCount,
            totalInstanceCount: m.totalInstanceCount,
            affectedInstances: m.instances.filter(i => i.status !== 'UP'),
        }))
        .sort(
            (a, b) =>
                STATUS_SEVERITY[a.serviceStatus] - STATUS_SEVERITY[b.serviceStatus]
        );
}

export function buildClusterSummaries(rawData: EurekaServiceResponse[]): ClusterSummary[] {
    return rawData.map(node => {
        let registeredInstances = 0;
        let unhealthyInstances = 0;
        let unhealthyServices = 0;

        node.apps.forEach(app => {
            registeredInstances += app.instances.length;
            const down = app.instances.filter(i => i.status !== 'UP').length;
            unhealthyInstances += down;
            if (down > 0) unhealthyServices++;
        });

        const clusterStatus: ClusterSummary['clusterStatus'] =
            node.status !== 'connected'
                ? 'unreachable'
                : unhealthyInstances > 0
                ? 'degraded'
                : 'healthy';

        return {
            nodeId: node.node_id,
            nodeName: node.node_name,
            nodeLocation: node.node_location,
            nodeUrl: node.url,
            nodeStatus: node.status,
            uptime: node.uptime,
            registeredServiceCount: node.apps.length,
            registeredInstanceCount: registeredInstances,
            unhealthyServiceCount: unhealthyServices,
            unhealthyInstanceCount: unhealthyInstances,
            clusterStatus,
        };
    });
}

export function computeDashboardStats(
    models: ServiceHealthModel[],
    clusters: ClusterSummary[]
): DashboardStats {
    return {
        totalServices: models.length,
        upServices: models.filter(m => m.serviceStatus === 'UP').length,
        degradedServices: models.filter(m => m.serviceStatus === 'DEGRADED').length,
        downServices: models.filter(m => m.serviceStatus === 'DOWN').length,
        unknownServices: models.filter(m => m.serviceStatus === 'UNKNOWN').length,
        totalInstances: models.reduce((s, m) => s + m.totalInstanceCount, 0),
        healthyClusters: clusters.filter(c => c.clusterStatus === 'healthy').length,
        unhealthyClusters: clusters.filter(c => c.clusterStatus !== 'healthy').length,
    };
}

export function filterAndSortServices(
    models: ServiceHealthModel[],
    filters: FilterState,
    sortBy: SortOption
): ServiceHealthModel[] {
    const searchLower = filters.search.toLowerCase().trim();

    const result = models.filter(m => {
        if (searchLower) {
            const matchName = m.appName.toLowerCase().includes(searchLower);
            const matchCluster = m.nodeName.toLowerCase().includes(searchLower);
            const matchInstance = m.instances.some(
                i =>
                    i.ipAddr.includes(searchLower) ||
                    String(i.port).includes(searchLower)
            );
            if (!matchName && !matchCluster && !matchInstance) return false;
        }

        if (filters.clusterId !== 'all' && m.nodeId !== filters.clusterId) return false;
        if (filters.serviceName !== 'all' && m.appName !== filters.serviceName) return false;
        if (filters.locationFilter !== 'all' && m.nodeLocation !== filters.locationFilter) return false;

        if (filters.statusFilter === 'issues') {
            if (m.serviceStatus === 'UP') return false;
        } else if (filters.statusFilter !== 'all') {
            if (m.serviceStatus !== filters.statusFilter) return false;
        }

        return true;
    });

    return [...result].sort((a, b) => {
        switch (sortBy) {
            case 'severity':
                return (
                    STATUS_SEVERITY[a.serviceStatus] -
                        STATUS_SEVERITY[b.serviceStatus] ||
                    a.appName.localeCompare(b.appName)
                );
            case 'name':
                return a.appName.localeCompare(b.appName);
            case 'cluster':
                return (
                    a.nodeName.localeCompare(b.nodeName) ||
                    a.appName.localeCompare(b.appName)
                );
            case 'availability':
                return a.availabilityPercent - b.availabilityPercent;
            case 'lastChecked':
                return (b.lastUpdatedTimestamp ?? 0) - (a.lastUpdatedTimestamp ?? 0);
            default:
                return 0;
        }
    });
}

export function getUniqueServiceNames(rawData: EurekaServiceResponse[]): string[] {
    return Array.from(
        new Set(rawData.flatMap(n => n.apps.map(a => a.name)))
    ).sort();
}

export function getUniqueLocations(rawData: EurekaServiceResponse[]): string[] {
    return Array.from(
        new Set(rawData.map(n => n.node_location).filter((l): l is string => !!l))
    ).sort();
}

/** Sanitise a serviceKey into a valid HTML id. */
export function serviceCardId(serviceKey: string): string {
    return 'service-card-' + serviceKey.replace(/[^a-zA-Z0-9]/g, '-');
}

/** Human-readable "X ago" string from an epoch-ms timestamp. */
export function formatRelativeTime(epochMs: number): string {
    const s = Math.floor((Date.now() - epochMs) / 1000);
    if (s < 5)    return 'just now';
    if (s < 60)   return `${s}s ago`;
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return `${Math.floor(s / 86400)}d ago`;
}
