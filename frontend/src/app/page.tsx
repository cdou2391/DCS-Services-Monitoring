"use client";

import React, { useEffect, useState, useContext, useMemo } from 'react';
import { EurekaServiceResponse, EurekaInstance, getServices, getInstanceDetails, getInstanceHistory, probeSwagger, SwaggerProbeResult } from '@/lib/api';
import { StatsContext } from '@/components/ClientLayout';
import {
    FilterState,
    SortOption,
    DEFAULT_FILTERS,
    buildServiceHealthModels,
    buildGroupedAlerts,
    buildClusterSummaries,
    computeDashboardStats,
    filterAndSortServices,
    getUniqueServiceNames,
    getUniqueLocations,
    serviceCardId,
} from '@/lib/serviceHealth';
import SummaryKpiRow from '@/components/dashboard/SummaryKpiRow';
import QuickFilterChips from '@/components/dashboard/QuickFilterChips';
import ServiceStatusCard from '@/components/dashboard/ServiceStatusCard';
import ServiceCompactRow from '@/components/dashboard/ServiceCompactRow';
import AlertsPanel from '@/components/dashboard/AlertsPanel';
import ClusterHealthPanel from '@/components/dashboard/ClusterHealthPanel';
import EmptyState from '@/components/dashboard/EmptyState';
import * as XLSX from 'xlsx';

// ─── Types ────────────────────────────────────────────────────────────────────

interface SelectedInstance {
    id: number;
    nodeName: string;
    appName: string;
    inst: EurekaInstance;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function Home() {
    // ── Raw data ──────────────────────────────────────────────────────────────
    const [servicesData, setServicesData] = useState<EurekaServiceResponse[]>([]);
    const [loading, setLoading] = useState(true);
    const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
    const [autoRefresh, setAutoRefresh] = useState(true);
    const [includeInactive, setIncludeInactive] = useState(false);

    // ── Filter / sort ─────────────────────────────────────────────────────────
    const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
    const [sortBy, setSortBy] = useState<SortOption>('severity');

    // ── UI state ──────────────────────────────────────────────────────────────
    const [healthySectionCollapsed, setHealthySectionCollapsed] = useState(false);

    // ── Instance detail modal ─────────────────────────────────────────────────
    const [selectedInstance, setSelectedInstance] = useState<SelectedInstance | null>(null);
    const [instanceDetails, setInstanceDetails] = useState<{ health: any; info: any } | null>(null);
    const [instanceHistory, setInstanceHistory] = useState<any[]>([]);
    const [detailsLoading, setDetailsLoading] = useState(false);
    const [swaggerProbe, setSwaggerProbe] = useState<SwaggerProbeResult | null>(null);
    const [swaggerProbing, setSwaggerProbing] = useState(false);
    const [swaggerModal, setSwaggerModal] = useState<{ inst: EurekaInstance; appName: string } | null>(null);

    const { setStats } = useContext(StatsContext);

    // ── Data fetching ─────────────────────────────────────────────────────────

    const loadData = async () => {
        setLoading(true);
        try {
            const data = await getServices(includeInactive);
            setServicesData(data);
            setLastRefresh(new Date());
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, [includeInactive]);

    useEffect(() => {
        if (!autoRefresh) return;
        const interval = setInterval(loadData, 30000);
        return () => clearInterval(interval);
    }, [autoRefresh]);

    // ── Derived data (memoised) ───────────────────────────────────────────────

    const allServiceModels = useMemo(
        () => buildServiceHealthModels(servicesData),
        [servicesData]
    );

    const clusterSummaries = useMemo(
        () => buildClusterSummaries(servicesData),
        [servicesData]
    );

    const globalStats = useMemo(
        () => computeDashboardStats(allServiceModels, clusterSummaries),
        [allServiceModels, clusterSummaries]
    );

    // Alerts are always global — not affected by filters
    const groupedAlerts = useMemo(
        () => buildGroupedAlerts(allServiceModels),
        [allServiceModels]
    );

    const uniqueServiceNames = useMemo(
        () => getUniqueServiceNames(servicesData),
        [servicesData]
    );

    const uniqueLocations = useMemo(
        () => getUniqueLocations(servicesData),
        [servicesData]
    );

    const filteredServices = useMemo(
        () => filterAndSortServices(allServiceModels, filters, sortBy),
        [allServiceModels, filters, sortBy]
    );

    const problemServices = useMemo(
        () => filteredServices.filter(m => m.serviceStatus !== 'UP'),
        [filteredServices]
    );

    const healthyServices = useMemo(
        () => filteredServices.filter(m => m.serviceStatus === 'UP'),
        [filteredServices]
    );

    // Push stats to sidebar
    useEffect(() => {
        const activeNodes = clusterSummaries.filter(c => c.nodeStatus === 'connected').length;
        setStats({
            totalServices: globalStats.totalServices,
            upServices: globalStats.upServices,
            downServices: globalStats.downServices + globalStats.degradedServices + globalStats.unknownServices,
            activeNodes,
        });
    }, [globalStats, clusterSummaries, setStats]);

    // ── Filter helpers ────────────────────────────────────────────────────────

    const setFilter = <K extends keyof FilterState>(key: K, value: FilterState[K]) => {
        setFilters(prev => ({ ...prev, [key]: value }));
    };

    // ── Alert click — ensure the service is visible then scroll to it ─────────

    const handleAlertClick = (serviceKey: string) => {
        // Clear status filter so the service card is guaranteed to render
        setFilters(prev => ({ ...prev, statusFilter: 'all' }));
        setTimeout(() => {
            const el = document.getElementById(serviceCardId(serviceKey));
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el.style.outline = '2px solid var(--primary)';
                setTimeout(() => { el.style.outline = ''; }, 1800);
            }
        }, 80);
    };

    // ── Instance detail modal ─────────────────────────────────────────────────

    const handleInstanceClick = async (nodeName: string, appName: string, inst: EurekaInstance) => {
        setSelectedInstance({ id: inst.id, nodeName, appName, inst });
        setInstanceDetails(null);
        setInstanceHistory([]);
        setDetailsLoading(true);
        try {
            const [details, history] = await Promise.all([
                getInstanceDetails(inst.ipAddr, inst.port),
                getInstanceHistory(inst.id),
            ]);
            setInstanceDetails(details);
            setInstanceHistory(history);
        } catch (error) {
            console.error(error);
            setInstanceDetails({ health: null, info: null });
        } finally {
            setDetailsLoading(false);
        }
    };

    const handleSwaggerClick = (inst: EurekaInstance, appName: string) => {
        setSwaggerModal({ inst, appName });
        setSwaggerProbe(null);
        if (!inst.swaggerUrl) return;
        setSwaggerProbing(true);
        probeSwagger(inst.id)
            .then(result => setSwaggerProbe(result))
            .catch(() => setSwaggerProbe({ swagger_url: inst.swaggerUrl ?? null, reachable: false, title: null, version: null, description: null, endpoint_count: null, tags: [] }))
            .finally(() => setSwaggerProbing(false));
    };

    // ── Export ────────────────────────────────────────────────────────────────

    const exportToExcel = () => {
        const seen = new Set<string>();
        const rows: any[] = [];

        servicesData.forEach(node => {
            node.apps.forEach(app => {
                app.instances.forEach(inst => {
                    const key = `${app.name}|${node.node_name}|${inst.ipAddr}:${inst.port}`;
                    if (seen.has(key)) return;
                    seen.add(key);
                    rows.push({
                        'Service Name':  app.name,
                        'Cluster':       node.node_name,
                        'IP Address':    inst.ipAddr,
                        'Port':          inst.port,
                        'Status':        inst.status,
                        'Instance ID':   inst.instanceId,
                        'Last Updated':  inst.lastUpdatedTimestamp
                            ? new Date(inst.lastUpdatedTimestamp).toLocaleString() : '',
                        'Registered At': inst.registrationTimestamp
                            ? new Date(inst.registrationTimestamp).toLocaleString() : '',
                        'Last Renewed':  inst.lastRenewalTimestamp
                            ? new Date(inst.lastRenewalTimestamp).toLocaleString() : '',
                    });
                });
            });
        });

        if (rows.length === 0) return;

        const ws = XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = Object.keys(rows[0]).map(key => ({
            wch: Math.max(key.length, ...rows.map(r => String(r[key] ?? '').length)),
        }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Services');
        XLSX.writeFile(wb, `eureka-services-${new Date().toISOString().slice(0, 10)}.xlsx`);
    };

    // ── Helpers ───────────────────────────────────────────────────────────────

    const lastRefreshText = lastRefresh
        ? lastRefresh.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        : null;

    const hasActiveFilters =
        filters.search !== '' ||
        filters.clusterId !== 'all' ||
        filters.serviceName !== 'all' ||
        filters.locationFilter !== 'all' ||
        filters.statusFilter !== 'all';

    // ─────────────────────────────────────────────────────────────────────────
    // RENDER
    // ─────────────────────────────────────────────────────────────────────────

    return (
        <div className="dashboard-root">

            {/* ── Header ─────────────────────────────────────────────────── */}
            <header className="page-header">
                <div className="header-top">
                    <div>
                        <h1 className="header-title">
                            <i className="fa-solid fa-chart-line" style={{ color: 'var(--primary)', fontSize: '18px' }} />
                            Dashboard
                        </h1>
                        {lastRefreshText && (
                            <span className="last-refresh">
                                <i className="fa-solid fa-clock" style={{ marginRight: '4px' }} />
                                Last refreshed: {lastRefreshText}
                            </span>
                        )}
                    </div>

                    <div className="header-actions">
                        {/* Auto-refresh toggle */}
                        <button
                            className={`auto-refresh-toggle${autoRefresh ? ' enabled' : ''}`}
                            onClick={() => setAutoRefresh(r => !r)}
                            title={autoRefresh ? 'Auto-refresh ON (30s) — click to disable' : 'Auto-refresh OFF — click to enable'}
                        >
                            <i className={`fa-solid fa-clock-rotate-left${autoRefresh ? ' fa-spin' : ''}`}
                               style={{ animationDuration: '3s' }} />
                            {autoRefresh ? 'Auto 30s' : 'Auto OFF'}
                        </button>

                        {/* Inactive filter toggle */}
                        <button
                            className={`toggle-button${includeInactive ? ' enabled' : ''}`}
                            onClick={() => setIncludeInactive(v => !v)}
                            title={includeInactive ? 'Showing all records (including inactive) — click to hide duplicates' : 'Hiding inactive records — click to show all history'}
                            style={{ 
                                backgroundColor: includeInactive ? 'rgba(245, 158, 11, 0.1)' : 'transparent',
                                color: includeInactive ? '#d97706' : 'inherit',
                                borderColor: includeInactive ? '#f59e0b' : 'var(--border-color)'
                            }}
                        >
                            <i className={`fa-solid fa-${includeInactive ? 'ghost' : 'eye-slash'}`} />
                            {includeInactive ? 'Showing All' : 'Active Only'}
                        </button>

                        <button
                            className="primary"
                            onClick={loadData}
                            disabled={loading}
                            style={{ minWidth: '100px' }}
                        >
                            <i className={`fa-solid fa-arrows-rotate${loading ? ' fa-spin' : ''}`} />
                            {loading ? 'Syncing…' : 'Refresh'}
                        </button>

                        <button
                            onClick={exportToExcel}
                            disabled={servicesData.length === 0}
                            title="Export full service list to Excel"
                        >
                            <i className="fa-solid fa-file-excel" style={{ color: '#1D6F42' }} />
                            Export
                        </button>
                    </div>
                </div>

                {/* Filter bar */}
                <div className="filter-bar">
                    <div className="search-wrap">
                        <i className="fa-solid fa-magnifying-glass" />
                        <input
                            type="text"
                            placeholder="Search services, clusters, IPs, ports…"
                            value={filters.search}
                            onChange={e => setFilter('search', e.target.value)}
                        />
                    </div>

                    <div style={{ position: 'relative' }}>
                        <i className="fa-solid fa-server" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', fontSize: '11px', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                        <select
                            value={filters.clusterId}
                            onChange={e => setFilter('clusterId', e.target.value === 'all' ? 'all' : Number(e.target.value))}
                            style={{ paddingLeft: '30px' }}
                        >
                            <option value="all">All Clusters</option>
                            {servicesData.map(node => (
                                <option key={node.node_id} value={node.node_id}>
                                    {node.node_name}{node.node_location ? ` (${node.node_location})` : ''}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div style={{ position: 'relative' }}>
                        <i className="fa-solid fa-cube" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', fontSize: '11px', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                        <select
                            value={filters.serviceName}
                            onChange={e => setFilter('serviceName', e.target.value)}
                            style={{ paddingLeft: '30px' }}
                        >
                            <option value="all">All Services</option>
                            {uniqueServiceNames.map(name => (
                                <option key={name} value={name}>{name}</option>
                            ))}
                        </select>
                    </div>

                    <div style={{ position: 'relative' }}>
                        <i className="fa-solid fa-location-dot" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', fontSize: '11px', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                        <select
                            value={filters.locationFilter}
                            onChange={e => setFilter('locationFilter', e.target.value as FilterState['locationFilter'])}
                            style={{ paddingLeft: '30px' }}
                        >
                            <option value="all">All Locations</option>
                            {uniqueLocations.map(loc => (
                                <option key={loc} value={loc}>{loc}</option>
                            ))}
                        </select>
                    </div>

                    <div style={{ position: 'relative' }}>
                        <i className="fa-solid fa-filter" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', fontSize: '11px', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                        <select
                            value={filters.statusFilter}
                            onChange={e => setFilter('statusFilter', e.target.value as FilterState['statusFilter'])}
                            style={{ paddingLeft: '30px' }}
                        >
                            <option value="all">All Statuses</option>
                            <option value="issues">Issues Only</option>
                            <option value="DOWN">Down</option>
                            <option value="DEGRADED">Degraded</option>
                            <option value="UP">Healthy</option>
                            <option value="UNKNOWN">Unknown</option>
                        </select>
                    </div>

                    <div style={{ position: 'relative' }}>
                        <i className="fa-solid fa-arrow-down-wide-short" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', fontSize: '11px', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                        <select
                            value={sortBy}
                            onChange={e => setSortBy(e.target.value as SortOption)}
                            style={{ paddingLeft: '30px' }}
                        >
                            <option value="severity">Sort: Severity</option>
                            <option value="name">Sort: Name</option>
                            <option value="cluster">Sort: Cluster</option>
                            <option value="availability">Sort: Availability</option>
                            <option value="lastChecked">Sort: Last Checked</option>
                        </select>
                    </div>

                    {hasActiveFilters && (
                        <button
                            onClick={() => { setFilters(DEFAULT_FILTERS); setSortBy('severity'); }}
                            title="Clear all filters"
                            style={{ color: 'var(--status-down)', borderColor: 'rgba(239,68,68,0.3)', fontSize: '12px' }}
                        >
                            <i className="fa-solid fa-xmark" />
                            Clear
                        </button>
                    )}
                </div>
            </header>

            {/* ── KPI Row ─────────────────────────────────────────────────── */}
            <SummaryKpiRow stats={globalStats} loading={loading && allServiceModels.length === 0} />

            {/* ── Quick Filter Chips ──────────────────────────────────────── */}
            <QuickFilterChips
                active={filters.statusFilter}
                stats={globalStats}
                onChange={v => setFilter('statusFilter', v)}
            />

            {/* ── Main 2-column layout ────────────────────────────────────── */}
            <div className="dashboard-layout">

                {/* ── Left column: services ─────────────────────────────── */}
                <main className="dashboard-main">

                    {/* Loading skeleton */}
                    {loading && allServiceModels.length === 0 && (
                        <div className="card" style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>
                            <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '28px', display: 'block', marginBottom: '14px', color: 'var(--primary)' }} />
                            Loading service data…
                        </div>
                    )}

                    {/* Problem Services (DOWN / DEGRADED / UNKNOWN) */}
                    {problemServices.length > 0 && (
                        <section>
                            <div className="section-header section-header--problem">
                                <h2 className="section-title">
                                    <i className="fa-solid fa-triangle-exclamation" />
                                    Problem Services
                                    <span className="section-count alert">{problemServices.length}</span>
                                </h2>
                            </div>
                            <div className="services-grid">
                                {problemServices.map(model => (
                                    <ServiceStatusCard
                                        key={model.serviceKey}
                                        model={model}
                                        onInstanceClick={handleInstanceClick}
                                        onSwaggerClick={inst => handleSwaggerClick(inst, model.appName)}
                                    />
                                ))}
                            </div>
                        </section>
                    )}

                    {/* Healthy Services (UP) */}
                    {healthyServices.length > 0 && (
                        <section>
                            <div className="section-header section-header--healthy">
                                <h2 className="section-title">
                                    <i className="fa-solid fa-circle-check" style={{ color: 'var(--status-up)' }} />
                                    Healthy Services
                                    <span className="section-count">{healthyServices.length}</span>
                                </h2>
                                <button
                                    className="section-toggle"
                                    onClick={() => setHealthySectionCollapsed(c => !c)}
                                >
                                    <i className={`fa-solid fa-chevron-${healthySectionCollapsed ? 'down' : 'up'}`} />
                                    {healthySectionCollapsed ? 'Show' : 'Hide'}
                                </button>
                            </div>

                            {!healthySectionCollapsed && (
                                <div className="service-compact-list">
                                    {healthyServices.map(model => (
                                        <ServiceCompactRow
                                            key={model.serviceKey}
                                            model={model}
                                            onInstanceClick={handleInstanceClick}
                                            onSwaggerClick={inst => handleSwaggerClick(inst, model.appName)}
                                        />
                                    ))}
                                </div>
                            )}
                        </section>
                    )}

                    {/* Empty state */}
                    {!loading && filteredServices.length === 0 && (
                        <EmptyState
                            message={
                                allServiceModels.length === 0
                                    ? 'No services discovered. Check that your Eureka nodes are reachable.'
                                    : 'No services match the current filters.'
                            }
                            icon={allServiceModels.length === 0 ? 'fa-satellite-dish' : 'fa-magnifying-glass'}
                        />
                    )}

                </main>

                {/* ── Right column: alerts + cluster health ────────────── */}
                <aside className="dashboard-side">
                    <AlertsPanel
                        alerts={groupedAlerts}
                        onAlertClick={handleAlertClick}
                    />
                    <ClusterHealthPanel clusters={clusterSummaries} />
                </aside>

            </div>

            {/* ── Instance Detail Modal ───────────────────────────────────── */}
            {selectedInstance && (
                <div className="modal-overlay" onClick={() => setSelectedInstance(null)}>
                    <div
                        className="modal-content"
                        onClick={e => e.stopPropagation()}
                        style={{ maxWidth: '820px', padding: 0, overflow: 'hidden' }}
                    >
                        {/* ── Header bar ── */}
                        <div style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                            padding: '14px 20px',
                            borderBottom: '1px solid var(--border-color)',
                            backgroundColor: 'var(--bg-surface)',
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <div style={{
                                    width: '30px', height: '30px', borderRadius: 'var(--radius-md)',
                                    backgroundColor: 'rgba(79,70,229,0.08)',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    flexShrink: 0,
                                }}>
                                    <i className="fa-solid fa-cube" style={{ fontSize: '13px', color: 'var(--primary)' }} />
                                </div>
                                <div>
                                    <div style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-main)', lineHeight: 1.2 }}>
                                        {selectedInstance.appName}
                                    </div>
                                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.2, display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <span className="mono">{selectedInstance.inst.ipAddr}:{selectedInstance.inst.port}</span>
                                        <span
                                            className={`badge ${selectedInstance.inst.status === 'UP' ? 'up' : 'down'}`}
                                            style={{ fontSize: '9px', padding: '1px 5px' }}
                                        >
                                            {selectedInstance.inst.status}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                {selectedInstance.inst.swaggerUrl && (
                                    <button
                                        onClick={() => handleSwaggerClick(selectedInstance.inst, selectedInstance.appName)}
                                        style={{ fontSize: '12px', padding: '5px 10px', display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--primary)', borderColor: 'rgba(79,70,229,0.3)', backgroundColor: 'rgba(79,70,229,0.05)' }}
                                    >
                                        <i className="fa-solid fa-book-open" style={{ fontSize: '11px' }} />
                                        API Docs
                                    </button>
                                )}
                                <button
                                    onClick={() => setSelectedInstance(null)}
                                    style={{ border: 'none', background: 'none', fontSize: '16px', padding: '4px', color: 'var(--text-muted)' }}
                                >
                                    <i className="fa-solid fa-xmark" />
                                </button>
                            </div>
                        </div>

                        {/* ── Body ── */}
                        <div style={{ padding: '20px', backgroundColor: 'var(--bg-main)', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>

                            {/* ── Left column: meta + history ── */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

                                {/* Meta card */}
                                <div style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
                                    {[
                                        { label: 'Source Cluster', icon: 'fa-server', value: selectedInstance.nodeName },
                                        { label: 'Network Endpoint', icon: 'fa-link', value: `${selectedInstance.inst.ipAddr}:${selectedInstance.inst.port}`, mono: true },
                                        { label: 'Instance ID', icon: 'fa-fingerprint', value: selectedInstance.inst.instanceId, mono: true },
                                    ].map((row, i) => (
                                        <div key={row.label} style={{
                                            padding: '10px 14px',
                                            borderBottom: i < 2 ? '1px solid var(--border-color)' : 'none',
                                            display: 'flex', alignItems: 'center', gap: '10px',
                                        }}>
                                            <i className={`fa-solid ${row.icon}`} style={{ fontSize: '11px', color: 'var(--primary)', width: '14px', textAlign: 'center', flexShrink: 0 }} />
                                            <div style={{ minWidth: 0 }}>
                                                <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '2px' }}>{row.label}</div>
                                                <div className={row.mono ? 'mono' : ''} style={{ fontSize: '12px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.value}</div>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* Status history card */}
                                <div style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '14px', flex: 1 }}>
                                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600, marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <i className="fa-solid fa-clock-rotate-left" />
                                        Status History
                                    </div>
                                    <div style={{ position: 'relative', paddingLeft: '16px' }}>
                                        <div style={{ position: 'absolute', left: '3px', top: 0, bottom: 0, width: '1px', backgroundColor: 'var(--border-color)' }} />
                                        {instanceHistory.length > 0 ? instanceHistory.map(h => {
                                            const isUp = h.status === 'UP';
                                            const isInactive = h.status === 'INACTIVE';
                                            const dotColor = isUp ? 'var(--status-up)' : isInactive ? 'var(--text-muted)' : 'var(--status-down)';
                                            return (
                                                <div key={h.id} style={{ position: 'relative', marginBottom: '12px' }}>
                                                    <div style={{ position: 'absolute', left: '-16px', top: '5px', width: '7px', height: '7px', borderRadius: '50%', backgroundColor: dotColor, boxShadow: '0 0 0 2px var(--bg-surface)' }} />
                                                    <div style={{ fontSize: '12px', fontWeight: 600, color: isUp ? 'var(--status-up)' : isInactive ? 'var(--text-muted)' : 'var(--status-down)' }}>{h.status}</div>
                                                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{new Date(h.timestamp).toLocaleString()}</div>
                                                </div>
                                            );
                                        }) : (
                                            <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '4px 0' }}>No history recorded yet.</div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* ── Right column: actuator data ── */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxHeight: '520px', overflowY: 'auto' }}>
                                {detailsLoading ? (
                                    <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)' }}>
                                        <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '24px', display: 'block', marginBottom: '12px', color: 'var(--primary)' }} />
                                        <div style={{ fontSize: '13px' }}>Fetching actuator telemetry…</div>
                                    </div>
                                ) : (
                                    <>
                                        {instanceDetails?.health && Object.keys(instanceDetails.health).length > 0 && (
                                            <div style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
                                                <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                        <i className="fa-solid fa-heart-pulse" />
                                                        Health
                                                    </div>
                                                    {instanceDetails.health.status && (
                                                        <span className={`badge ${instanceDetails.health.status === 'UP' ? 'up' : 'down'}`} style={{ fontSize: '10px' }}>
                                                            {instanceDetails.health.status}
                                                        </span>
                                                    )}
                                                </div>
                                                <pre className="mono" style={{ fontSize: '11px', overflowX: 'auto', margin: 0, padding: '12px 14px', backgroundColor: 'var(--bg-main)', lineHeight: 1.6 }}>
                                                    {JSON.stringify(instanceDetails.health, null, 2)}
                                                </pre>
                                            </div>
                                        )}
                                        {instanceDetails?.info && Object.keys(instanceDetails.info).length > 0 && (
                                            <div style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
                                                <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-color)' }}>
                                                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                        <i className="fa-solid fa-circle-info" />
                                                        Application Info
                                                    </div>
                                                </div>
                                                <pre className="mono" style={{ fontSize: '11px', overflowX: 'auto', margin: 0, padding: '12px 14px', backgroundColor: 'var(--bg-main)', lineHeight: 1.6 }}>
                                                    {JSON.stringify(instanceDetails.info, null, 2)}
                                                </pre>
                                            </div>
                                        )}
                                        {!instanceDetails?.health && !instanceDetails?.info && (
                                            <div style={{ textAlign: 'center', padding: '40px 20px', backgroundColor: 'var(--bg-surface)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 'var(--radius-md)' }}>
                                                <div style={{
                                                    width: '40px', height: '40px', borderRadius: '50%',
                                                    backgroundColor: 'rgba(239,68,68,0.08)',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    margin: '0 auto 12px',
                                                }}>
                                                    <i className="fa-solid fa-plug-circle-xmark" style={{ fontSize: '16px', color: 'var(--status-down)' }} />
                                                </div>
                                                <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-main)', marginBottom: '6px' }}>Actuator unreachable</div>
                                                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                                                    Could not connect to <span className="mono">/actuator/health</span> or <span className="mono">/actuator/info</span>.
                                                </div>
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
            {/* ── Swagger Modal ───────────────────────────────────────────── */}
            {swaggerModal && (
                <div className="modal-overlay" onClick={() => setSwaggerModal(null)}>
                    <div
                        className="modal-content"
                        onClick={e => e.stopPropagation()}
                        style={{ maxWidth: '520px', padding: 0, overflow: 'hidden' }}
                    >
                        {/* ── Modal header bar ── */}
                        <div style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                            padding: '14px 20px',
                            borderBottom: '1px solid var(--border-color)',
                            backgroundColor: 'var(--bg-surface)',
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <div style={{
                                    width: '30px', height: '30px', borderRadius: 'var(--radius-md)',
                                    backgroundColor: 'rgba(79,70,229,0.08)',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    flexShrink: 0,
                                }}>
                                    <i className="fa-solid fa-book-open" style={{ fontSize: '13px', color: 'var(--primary)' }} />
                                </div>
                                <div>
                                    <div style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-main)', lineHeight: 1.2 }}>
                                        API Docs
                                    </div>
                                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.2 }}>
                                        {swaggerModal.appName}
                                        {swaggerModal.inst.ipAddr && (
                                            <span className="mono" style={{ marginLeft: '6px', opacity: 0.7 }}>
                                                {swaggerModal.inst.ipAddr}:{swaggerModal.inst.port}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>
                            <button
                                onClick={() => setSwaggerModal(null)}
                                style={{ border: 'none', background: 'none', fontSize: '16px', padding: '4px', color: 'var(--text-muted)' }}
                            >
                                <i className="fa-solid fa-xmark" />
                            </button>
                        </div>

                        {/* ── Body ── */}
                        <div style={{ padding: '20px', backgroundColor: 'var(--bg-main)' }}>

                            {/* Loading */}
                            {swaggerProbing && (
                                <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-muted)' }}>
                                    <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '24px', display: 'block', marginBottom: '12px', color: 'var(--primary)' }} />
                                    <div style={{ fontSize: '13px' }}>Fetching API docs…</div>
                                </div>
                            )}

                            {/* Reachable */}
                            {!swaggerProbing && swaggerProbe?.reachable && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

                                    {/* Title + version + description */}
                                    <div style={{
                                        backgroundColor: 'var(--bg-surface)',
                                        border: '1px solid var(--border-color)',
                                        borderRadius: 'var(--radius-md)',
                                        padding: '16px',
                                        display: 'flex', flexDirection: 'column', gap: '10px',
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }}>
                                            <span style={{ fontWeight: 700, fontSize: '16px', color: 'var(--text-main)', lineHeight: 1.3 }}>
                                                {swaggerProbe.title ?? swaggerModal.appName}
                                            </span>
                                            {swaggerProbe.version && (
                                                <span className="badge up" style={{ fontSize: '11px', flexShrink: 0, marginTop: '2px' }}>
                                                    {swaggerProbe.version}
                                                </span>
                                            )}
                                        </div>
                                        {swaggerProbe.description && (
                                            <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.6 }}>
                                                {swaggerProbe.description}
                                            </p>
                                        )}
                                    </div>

                                    {/* Stats row */}
                                    {(swaggerProbe.endpoint_count !== null || swaggerProbe.tags.length > 0) && (
                                        <div style={{ display: 'flex', gap: '10px' }}>
                                            {swaggerProbe.endpoint_count !== null && (
                                                <div style={{
                                                    flex: 1, backgroundColor: 'var(--bg-surface)',
                                                    border: '1px solid var(--border-color)',
                                                    borderRadius: 'var(--radius-md)', padding: '12px',
                                                    textAlign: 'center',
                                                }}>
                                                    <div style={{ fontSize: '22px', fontWeight: 700, color: 'var(--primary)', lineHeight: 1.1, marginBottom: '4px' }}>
                                                        {swaggerProbe.endpoint_count}
                                                    </div>
                                                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                                        Endpoints
                                                    </div>
                                                </div>
                                            )}
                                            {swaggerProbe.tags.length > 0 && (
                                                <div style={{
                                                    flex: 1, backgroundColor: 'var(--bg-surface)',
                                                    border: '1px solid var(--border-color)',
                                                    borderRadius: 'var(--radius-md)', padding: '12px',
                                                    textAlign: 'center',
                                                }}>
                                                    <div style={{ fontSize: '22px', fontWeight: 700, color: 'var(--secondary)', lineHeight: 1.1, marginBottom: '4px' }}>
                                                        {swaggerProbe.tags.length}
                                                    </div>
                                                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                                        Tag{swaggerProbe.tags.length !== 1 ? 's' : ''}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Tags */}
                                    {swaggerProbe.tags.length > 0 && (
                                        <div style={{
                                            backgroundColor: 'var(--bg-surface)',
                                            border: '1px solid var(--border-color)',
                                            borderRadius: 'var(--radius-md)', padding: '14px',
                                        }}>
                                            <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '10px', fontWeight: 600 }}>
                                                Tags
                                            </div>
                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                                {swaggerProbe.tags.map(tag => (
                                                    <span key={tag} className="badge" style={{ fontSize: '11px' }}>{tag}</span>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Open button */}
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                        <a
                                            href={swaggerProbe.swagger_url!}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            style={{ textDecoration: 'none' }}
                                        >
                                            <button className="primary" style={{ width: '100%', justifyContent: 'center', padding: '10px' }}>
                                                <i className="fa-solid fa-arrow-up-right-from-square" />
                                                Open Swagger UI
                                            </button>
                                        </a>
                                        <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center', wordBreak: 'break-all' }}>
                                            {swaggerProbe.swagger_url}
                                        </div>
                                    </div>

                                </div>
                            )}

                            {/* Not reachable */}
                            {!swaggerProbing && swaggerProbe && !swaggerProbe.reachable && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                    <div style={{
                                        textAlign: 'center', padding: '28px 20px',
                                        backgroundColor: 'var(--bg-surface)',
                                        border: '1px solid rgba(239,68,68,0.2)',
                                        borderRadius: 'var(--radius-md)',
                                    }}>
                                        <div style={{
                                            width: '40px', height: '40px', borderRadius: '50%',
                                            backgroundColor: 'rgba(239,68,68,0.08)',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            margin: '0 auto 12px',
                                        }}>
                                            <i className="fa-solid fa-circle-exclamation" style={{ fontSize: '18px', color: 'var(--status-down)' }} />
                                        </div>
                                        <div style={{ fontWeight: 600, fontSize: '14px', color: 'var(--text-main)', marginBottom: '6px' }}>
                                            Swagger UI not reachable
                                        </div>
                                        <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '16px' }}>
                                            The service did not respond at the expected path.
                                        </div>
                                        <div className="mono" style={{
                                            fontSize: '11px', color: 'var(--text-muted)',
                                            wordBreak: 'break-all', padding: '8px 12px',
                                            backgroundColor: 'var(--bg-main)',
                                            borderRadius: 'var(--radius-sm)',
                                            border: '1px solid var(--border-color)',
                                        }}>
                                            {swaggerProbe.swagger_url}
                                        </div>
                                    </div>
                                </div>
                            )}

                        </div>
                    </div>
                </div>
            )}

        </div>
    );
}
