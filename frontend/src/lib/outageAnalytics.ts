// ─── Raw API types ────────────────────────────────────────────────────────────

export interface OutageRecord {
    id: number;
    status: string;
    timestamp: string;
    appName: string;
    instanceId: string;
    nodeName: string;
    ipAddr: string;
    port: number;
}

export interface HistoryApiResponse {
    items: OutageRecord[];
    total: number;
    page: number;
    limit: number;
}

// ─── Normalized / Derived types ───────────────────────────────────────────────

export type TransitionType = 'UP' | 'DOWN' | 'INACTIVE' | string;

/** Normalized, enriched view of a single status-transition event. */
export interface NormalizedEvent {
    id: number;
    eventTimestamp: Date;
    serviceName: string;
    clusterName: string;
    endpoint: string;
    instanceId: string;
    transitionStatus: TransitionType;
    /** `${ipAddr}:${port}` */
    endpointKey: string;
    /** `${appName}|${nodeName}` */
    serviceClusterKey: string;
    /** true when status is DOWN or INACTIVE */
    isCritical: boolean;
    /**
     * true when status is UP following a prior DOWN/INACTIVE for the same endpoint.
     * Computed by processing events in chronological order.
     */
    isRecovery: boolean;
}

/** Summary aggregated per service+cluster combination. */
export interface ServiceGroup {
    serviceClusterKey: string;
    serviceName: string;
    clusterName: string;
    transitionCount: number;
    affectedEndpoints: string[];
    latestTimestamp: Date;
    latestStatus: TransitionType;
    hasRecovery: boolean;
    /** true if ≥FLAPPING_MIN_TRANSITIONS alternating changes in the last 24 h */
    isFlapping: boolean;
}

/** A service/cluster identified as flapping within the analysis window. */
export interface FlappingEntry {
    serviceClusterKey: string;
    serviceName: string;
    clusterName: string;
    transitionCount: number;
    latestTimestamp: Date;
}

/** Per-cluster event statistics. */
export interface ClusterStats {
    clusterName: string;
    totalEvents: number;
    criticalEvents: number;
    affectedServices: number;
    latestTimestamp: Date;
}

/** An endpoint (ip:port) with the most events. */
export interface EndpointHotspot {
    endpointKey: string;
    serviceName: string;
    clusterName: string;
    totalEvents: number;
    criticalEvents: number;
    latestTimestamp: Date;
}

/** Dashboard-level KPI summary. Always computed from unfiltered normalised events. */
export interface OutageStats {
    totalEvents: number;
    eventsLast24h: number;
    distinctServices: number;
    distinctEndpoints: number;
    downEvents: number;
    inactiveEvents: number;
    recoveryEvents: number;
    flappingServices: number;
}

// ─── Filter / Sort types ──────────────────────────────────────────────────────

export type QuickFilter =
    | 'all' | 'critical' | 'down' | 'inactive'
    | 'recovery' | 'flapping' | '24h' | '7d';

export type OutageSortOption = 'newest' | 'oldest' | 'service' | 'cluster' | 'severity';

export interface OutageFilterState {
    search: string;
    cluster: string;
    service: string;
    status: string;
    quickFilter: QuickFilter;
}

export const DEFAULT_OUTAGE_FILTERS: OutageFilterState = {
    search: '',
    cluster: '',
    service: '',
    status: '',
    quickFilter: 'all',
};

// ─── Constants ────────────────────────────────────────────────────────────────

/** Rolling window for flapping detection. */
const FLAPPING_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Minimum number of alternating state changes within the window to be
 * considered flapping. TODO: expose as a configurable backend setting.
 */
const FLAPPING_MIN_TRANSITIONS = 4;

// ─── Core computation functions ───────────────────────────────────────────────

/**
 * Normalise raw OutageRecord[] into NormalizedEvent[].
 *
 * Processes events in chronological order to derive `isRecovery` correctly,
 * then returns them newest-first.
 */
export function normalizeEvents(records: OutageRecord[]): NormalizedEvent[] {
    if (records.length === 0) return [];

    // Process chronologically to track prior state per endpoint
    const sorted = [...records].sort(
        (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    const lastCriticalByEndpoint = new Map<string, TransitionType>();

    const normalized = sorted.map(record => {
        const endpointKey = `${record.ipAddr ?? '?'}:${record.port ?? '?'}`;
        const serviceClusterKey = `${record.appName ?? 'Unknown'}|${record.nodeName ?? 'Unknown'}`;
        const status = (record.status || 'UNKNOWN') as TransitionType;
        const isCritical = status === 'DOWN' || status === 'INACTIVE';
        const lastStatus = lastCriticalByEndpoint.get(endpointKey);
        const isRecovery =
            status === 'UP' && (lastStatus === 'DOWN' || lastStatus === 'INACTIVE');

        // Update tracking state
        if (isCritical) {
            lastCriticalByEndpoint.set(endpointKey, status);
        } else if (status === 'UP') {
            lastCriticalByEndpoint.delete(endpointKey);
        }

        return {
            id: record.id,
            eventTimestamp: new Date(record.timestamp),
            serviceName: record.appName || 'Unknown',
            clusterName: record.nodeName || 'Unknown',
            endpoint: endpointKey,
            instanceId: record.instanceId || '',
            transitionStatus: status,
            endpointKey,
            serviceClusterKey,
            isCritical,
            isRecovery,
        };
    });

    // Return newest first for display purposes
    return normalized.reverse();
}

export function computeOutageStats(
    events: NormalizedEvent[],
    flapping: FlappingEntry[]
): OutageStats {
    const now = Date.now();
    const last24h = now - 24 * 60 * 60 * 1000;

    return {
        totalEvents: events.length,
        eventsLast24h: events.filter(e => e.eventTimestamp.getTime() >= last24h).length,
        distinctServices: new Set(events.map(e => e.serviceClusterKey)).size,
        distinctEndpoints: new Set(events.map(e => e.endpointKey)).size,
        downEvents: events.filter(e => e.transitionStatus === 'DOWN').length,
        inactiveEvents: events.filter(e => e.transitionStatus === 'INACTIVE').length,
        recoveryEvents: events.filter(e => e.isRecovery).length,
        flappingServices: flapping.length,
    };
}

/** Group events by service+cluster, sorted by most transitions first. */
export function buildServiceGroups(events: NormalizedEvent[]): ServiceGroup[] {
    const groups = new Map<string, {
        serviceName: string;
        clusterName: string;
        events: NormalizedEvent[];
    }>();

    events.forEach(event => {
        const g = groups.get(event.serviceClusterKey) ?? {
            serviceName: event.serviceName,
            clusterName: event.clusterName,
            events: [],
        };
        g.events.push(event);
        groups.set(event.serviceClusterKey, g);
    });

    const now = Date.now();
    const result: ServiceGroup[] = [];

    groups.forEach((data, key) => {
        const endpoints = new Set(data.events.map(e => e.endpointKey));
        const latestEvent = data.events.reduce((latest, e) =>
            e.eventTimestamp > latest.eventTimestamp ? e : latest
        );
        const transitionsIn24h = data.events.filter(
            e => e.eventTimestamp.getTime() >= now - FLAPPING_WINDOW_MS
        ).length;

        result.push({
            serviceClusterKey: key,
            serviceName: data.serviceName,
            clusterName: data.clusterName,
            transitionCount: data.events.length,
            affectedEndpoints: Array.from(endpoints),
            latestTimestamp: latestEvent.eventTimestamp,
            latestStatus: latestEvent.transitionStatus,
            hasRecovery: data.events.some(e => e.isRecovery),
            isFlapping: transitionsIn24h >= FLAPPING_MIN_TRANSITIONS,
        });
    });

    return result.sort((a, b) => b.transitionCount - a.transitionCount);
}

/**
 * Identify flapping services: ≥ FLAPPING_MIN_TRANSITIONS state changes with
 * at least 2 alternations within the rolling 24-hour window.
 *
 * NOTE: accuracy is limited to the fetched event window.
 * TODO: backend could expose a pre-computed flapping flag per instance.
 */
export function detectFlapping(events: NormalizedEvent[]): FlappingEntry[] {
    const now = Date.now();
    const windowStart = now - FLAPPING_WINDOW_MS;

    const byService = new Map<string, {
        serviceName: string;
        clusterName: string;
        events: NormalizedEvent[];
    }>();

    events.forEach(e => {
        if (e.eventTimestamp.getTime() < windowStart) return;
        const d = byService.get(e.serviceClusterKey) ?? {
            serviceName: e.serviceName,
            clusterName: e.clusterName,
            events: [],
        };
        d.events.push(e);
        byService.set(e.serviceClusterKey, d);
    });

    const flapping: FlappingEntry[] = [];

    byService.forEach((data, key) => {
        if (data.events.length < FLAPPING_MIN_TRANSITIONS) return;

        const statuses = [...data.events]
            .sort((a, b) => a.eventTimestamp.getTime() - b.eventTimestamp.getTime())
            .map(e => e.transitionStatus);

        let alternations = 0;
        for (let i = 1; i < statuses.length; i++) {
            if (statuses[i] !== statuses[i - 1]) alternations++;
        }
        if (alternations < 2) return;

        const latest = data.events.reduce((l, e) =>
            e.eventTimestamp > l.eventTimestamp ? e : l
        );

        flapping.push({
            serviceClusterKey: key,
            serviceName: data.serviceName,
            clusterName: data.clusterName,
            transitionCount: data.events.length,
            latestTimestamp: latest.eventTimestamp,
        });
    });

    return flapping.sort((a, b) => b.transitionCount - a.transitionCount);
}

export function computeClusterStats(events: NormalizedEvent[]): ClusterStats[] {
    const map = new Map<string, ClusterStats & { serviceSet: Set<string> }>();

    events.forEach(e => {
        const d = map.get(e.clusterName) ?? {
            clusterName: e.clusterName,
            totalEvents: 0,
            criticalEvents: 0,
            affectedServices: 0,
            latestTimestamp: e.eventTimestamp,
            serviceSet: new Set<string>(),
        };
        d.totalEvents++;
        if (e.isCritical) d.criticalEvents++;
        d.serviceSet.add(e.serviceName);
        if (e.eventTimestamp > d.latestTimestamp) d.latestTimestamp = e.eventTimestamp;
        map.set(e.clusterName, d);
    });

    return Array.from(map.values())
        .map(({ serviceSet, ...rest }) => ({ ...rest, affectedServices: serviceSet.size }))
        .sort((a, b) => b.criticalEvents - a.criticalEvents);
}

export function computeEndpointHotspots(events: NormalizedEvent[]): EndpointHotspot[] {
    const map = new Map<string, EndpointHotspot>();

    events.forEach(e => {
        const h = map.get(e.endpointKey) ?? {
            endpointKey: e.endpointKey,
            serviceName: e.serviceName,
            clusterName: e.clusterName,
            totalEvents: 0,
            criticalEvents: 0,
            latestTimestamp: e.eventTimestamp,
        };
        h.totalEvents++;
        if (e.isCritical) h.criticalEvents++;
        if (e.eventTimestamp > h.latestTimestamp) h.latestTimestamp = e.eventTimestamp;
        map.set(e.endpointKey, h);
    });

    return Array.from(map.values())
        .sort((a, b) => b.totalEvents - a.totalEvents)
        .slice(0, 10);
}

export function filterEvents(
    events: NormalizedEvent[],
    filters: OutageFilterState,
    flappingKeys: Set<string>
): NormalizedEvent[] {
    const searchLower = filters.search.toLowerCase().trim();
    const now = Date.now();
    const last24h = now - 24 * 60 * 60 * 1000;
    const last7d = now - 7 * 24 * 60 * 60 * 1000;

    return events.filter(e => {
        if (searchLower) {
            const hit =
                e.serviceName.toLowerCase().includes(searchLower) ||
                e.clusterName.toLowerCase().includes(searchLower) ||
                e.endpointKey.includes(searchLower) ||
                e.transitionStatus.toLowerCase().includes(searchLower) ||
                e.instanceId.toLowerCase().includes(searchLower);
            if (!hit) return false;
        }

        if (filters.cluster && e.clusterName !== filters.cluster) return false;
        if (filters.service && e.serviceName !== filters.service) return false;
        if (filters.status && e.transitionStatus !== filters.status) return false;

        switch (filters.quickFilter) {
            case 'critical':  if (!e.isCritical) return false; break;
            case 'down':      if (e.transitionStatus !== 'DOWN') return false; break;
            case 'inactive':  if (e.transitionStatus !== 'INACTIVE') return false; break;
            case 'recovery':  if (!e.isRecovery) return false; break;
            case 'flapping':  if (!flappingKeys.has(e.serviceClusterKey)) return false; break;
            case '24h':       if (e.eventTimestamp.getTime() < last24h) return false; break;
            case '7d':        if (e.eventTimestamp.getTime() < last7d) return false; break;
        }

        return true;
    });
}

export function sortEvents(
    events: NormalizedEvent[],
    sortBy: OutageSortOption
): NormalizedEvent[] {
    return [...events].sort((a, b) => {
        switch (sortBy) {
            case 'newest':
                return b.eventTimestamp.getTime() - a.eventTimestamp.getTime();
            case 'oldest':
                return a.eventTimestamp.getTime() - b.eventTimestamp.getTime();
            case 'service':
                return a.serviceName.localeCompare(b.serviceName) ||
                    b.eventTimestamp.getTime() - a.eventTimestamp.getTime();
            case 'cluster':
                return a.clusterName.localeCompare(b.clusterName) ||
                    b.eventTimestamp.getTime() - a.eventTimestamp.getTime();
            case 'severity': {
                const sev = (s: string) =>
                    s === 'DOWN' ? 0 : s === 'INACTIVE' ? 1 : s === 'UP' ? 3 : 2;
                return sev(a.transitionStatus) - sev(b.transitionStatus) ||
                    b.eventTimestamp.getTime() - a.eventTimestamp.getTime();
            }
            default:
                return 0;
        }
    });
}

export function getUniqueValues(
    events: NormalizedEvent[],
    field: 'clusterName' | 'serviceName' | 'transitionStatus'
): string[] {
    return Array.from(new Set(events.map(e => e[field]))).sort();
}

/** Human-readable relative timestamp. */
export function formatAge(date: Date): string {
    const s = Math.floor((Date.now() - date.getTime()) / 1000);
    if (s < 5)    return 'just now';
    if (s < 60)   return `${s}s ago`;
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return `${Math.floor(s / 86400)}d ago`;
}
