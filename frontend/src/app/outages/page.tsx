"use client";

import React, { useEffect, useState, useMemo } from 'react';
import { getOutageHistory } from '@/lib/api';
import {
    OutageRecord,
    NormalizedEvent,
    OutageFilterState,
    OutageSortOption,
    QuickFilter,
    DEFAULT_OUTAGE_FILTERS,
    normalizeEvents,
    computeOutageStats,
    buildServiceGroups,
    detectFlapping,
    computeClusterStats,
    computeEndpointHotspots,
    filterEvents,
    sortEvents,
    getUniqueValues,
    formatAge,
    ServiceGroup,
    ClusterStats,
    EndpointHotspot,
} from '@/lib/outageAnalytics';
import TransitionBadge from '@/components/outages/TransitionBadge';

// ─── Constants ────────────────────────────────────────────────────────────────

const ANALYTICS_LIMIT = 500;
const TABLE_PAGE_SIZE = 50;

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function OutagesPage() {
    // ── Raw / fetch state ─────────────────────────────────────────────────────
    const [rawEvents, setRawEvents] = useState<OutageRecord[]>([]);
    const [serverTotal, setServerTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

    // ── Filter / sort state ───────────────────────────────────────────────────
    const [filters, setFilters] = useState<OutageFilterState>(DEFAULT_OUTAGE_FILTERS);
    const [sortBy, setSortBy] = useState<OutageSortOption>('newest');

    // ── UI state ──────────────────────────────────────────────────────────────
    const [tablePage, setTablePage] = useState(1);
    const [groupedCollapsed, setGroupedCollapsed] = useState(false);
    const [criticalCollapsed, setCriticalCollapsed] = useState(false);

    // ── Data fetching ─────────────────────────────────────────────────────────

    const fetchHistory = async () => {
        setLoading(true);
        try {
            const data = await getOutageHistory({ limit: ANALYTICS_LIMIT });
            setRawEvents(data.items);
            setServerTotal(data.total);
            setLastRefresh(new Date());
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchHistory();
        const interval = setInterval(fetchHistory, 30000);
        return () => clearInterval(interval);
    }, []);

    // Reset table page when filters change
    useEffect(() => { setTablePage(1); }, [filters, sortBy]);

    // ── Derived / memoised data ───────────────────────────────────────────────

    const normalizedEvents = useMemo(
        () => normalizeEvents(rawEvents),
        [rawEvents]
    );

    const flapping = useMemo(
        () => detectFlapping(normalizedEvents),
        [normalizedEvents]
    );

    const flappingKeys = useMemo(
        () => new Set(flapping.map(f => f.serviceClusterKey)),
        [flapping]
    );

    const stats = useMemo(
        () => computeOutageStats(normalizedEvents, flapping),
        [normalizedEvents, flapping]
    );

    const filteredEvents = useMemo(
        () => filterEvents(normalizedEvents, filters, flappingKeys),
        [normalizedEvents, filters, flappingKeys]
    );

    const sortedEvents = useMemo(
        () => sortEvents(filteredEvents, sortBy),
        [filteredEvents, sortBy]
    );

    const serviceGroups = useMemo(
        () => buildServiceGroups(filteredEvents),
        [filteredEvents]
    );

    const clusterStats = useMemo(
        () => computeClusterStats(filteredEvents),
        [filteredEvents]
    );

    const endpointHotspots = useMemo(
        () => computeEndpointHotspots(filteredEvents),
        [filteredEvents]
    );

    const recentCritical = useMemo(
        () => sortedEvents.filter(e => e.isCritical).slice(0, 10),
        [sortedEvents]
    );

    const paginatedEvents = useMemo(() => {
        const start = (tablePage - 1) * TABLE_PAGE_SIZE;
        return sortedEvents.slice(start, start + TABLE_PAGE_SIZE);
    }, [sortedEvents, tablePage]);

    const totalTablePages = Math.ceil(sortedEvents.length / TABLE_PAGE_SIZE);

    const uniqueClusters = useMemo(
        () => getUniqueValues(normalizedEvents, 'clusterName'),
        [normalizedEvents]
    );

    const uniqueServices = useMemo(
        () => getUniqueValues(normalizedEvents, 'serviceName'),
        [normalizedEvents]
    );

    const uniqueStatuses = useMemo(
        () => getUniqueValues(normalizedEvents, 'transitionStatus'),
        [normalizedEvents]
    );

    // ── Filter helpers ────────────────────────────────────────────────────────

    const setFilter = <K extends keyof OutageFilterState>(
        key: K, value: OutageFilterState[K]
    ) => setFilters(prev => ({ ...prev, [key]: value }));

    const hasActiveFilters =
        filters.search !== '' ||
        filters.cluster !== '' ||
        filters.service !== '' ||
        filters.status !== '' ||
        filters.quickFilter !== 'all';

    const applyServiceFilter = (serviceName: string) => {
        setFilters(prev => ({ ...prev, service: serviceName, quickFilter: 'all' }));
        setTablePage(1);
        setTimeout(() => {
            document.getElementById('event-history-section')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
    };

    const applyClusterFilter = (clusterName: string) => {
        setFilters(prev => ({ ...prev, cluster: clusterName, quickFilter: 'all' }));
        setTablePage(1);
    };

    const lastRefreshText = lastRefresh
        ? lastRefresh.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        : null;

    // ─────────────────────────────────────────────────────────────────────────
    // RENDER
    // ─────────────────────────────────────────────────────────────────────────

    return (
        <div>

            {/* ── Sticky Header ─────────────────────────────────────────── */}
            <header className="page-header">
                <div className="header-top">
                    <div>
                        <h1 className="header-title" style={{ fontSize: '16px' }}>
                            <i className="fa-solid fa-triangle-exclamation" style={{ color: 'var(--status-down)', fontSize: '15px' }} />
                            Service Outages
                        </h1>
                        <span className="last-refresh">
                            Historical status-transition log · {lastRefreshText
                                ? `Refreshed ${lastRefreshText}`
                                : 'Loading…'}
                            {serverTotal > ANALYTICS_LIMIT && (
                                <span style={{ marginLeft: '8px', color: 'var(--status-warn)' }}>
                                    <i className="fa-solid fa-circle-exclamation" style={{ marginRight: '3px', fontSize: '10px' }} />
                                    Showing last {ANALYTICS_LIMIT} of {serverTotal} events
                                </span>
                            )}
                        </span>
                    </div>
                    <div className="header-actions">
                        <button
                            className="primary"
                            onClick={fetchHistory}
                            disabled={loading}
                            style={{ minWidth: '90px' }}
                        >
                            <i className={`fa-solid fa-arrows-rotate${loading ? ' fa-spin' : ''}`} />
                            {loading ? 'Loading…' : 'Refresh'}
                        </button>
                    </div>
                </div>

                {/* Filter bar */}
                <div className="filter-bar">
                    <div className="search-wrap">
                        <i className="fa-solid fa-magnifying-glass" />
                        <input
                            type="text"
                            placeholder="Search service, cluster, IP, port, status…"
                            value={filters.search}
                            onChange={e => setFilter('search', e.target.value)}
                        />
                    </div>

                    <select
                        value={filters.cluster}
                        onChange={e => setFilter('cluster', e.target.value)}
                    >
                        <option value="">All Clusters</option>
                        {uniqueClusters.map(c => (
                            <option key={c} value={c}>{c}</option>
                        ))}
                    </select>

                    <select
                        value={filters.service}
                        onChange={e => setFilter('service', e.target.value)}
                    >
                        <option value="">All Services</option>
                        {uniqueServices.map(s => (
                            <option key={s} value={s}>{s}</option>
                        ))}
                    </select>

                    <select
                        value={filters.status}
                        onChange={e => setFilter('status', e.target.value)}
                    >
                        <option value="">All Statuses</option>
                        {uniqueStatuses.map(s => (
                            <option key={s} value={s}>{s}</option>
                        ))}
                    </select>

                    <select
                        value={sortBy}
                        onChange={e => setSortBy(e.target.value as OutageSortOption)}
                    >
                        <option value="newest">Sort: Newest</option>
                        <option value="oldest">Sort: Oldest</option>
                        <option value="service">Sort: Service</option>
                        <option value="cluster">Sort: Cluster</option>
                        <option value="severity">Sort: Severity</option>
                    </select>

                    {hasActiveFilters && (
                        <button
                            onClick={() => setFilters(DEFAULT_OUTAGE_FILTERS)}
                            style={{ fontSize: '12px', color: 'var(--status-down)', borderColor: 'rgba(239,68,68,0.3)' }}
                        >
                            <i className="fa-solid fa-xmark" /> Clear
                        </button>
                    )}
                </div>
            </header>

            {/* ── KPI Row ───────────────────────────────────────────────── */}
            <KpiRow stats={stats} loading={loading && rawEvents.length === 0} />

            {/* ── Quick Filter Chips ────────────────────────────────────── */}
            <div className="chips-row">
                {([
                    { id: 'all',      label: 'All',        icon: 'fa-list',                count: stats.totalEvents },
                    { id: 'critical', label: 'Critical',   icon: 'fa-triangle-exclamation', count: stats.downEvents + stats.inactiveEvents },
                    { id: 'down',     label: 'Down',       icon: 'fa-circle-xmark',         count: stats.downEvents },
                    { id: 'inactive', label: 'Inactive',   icon: 'fa-circle-minus',         count: stats.inactiveEvents },
                    { id: 'recovery', label: 'Recoveries', icon: 'fa-circle-check',         count: stats.recoveryEvents },
                    { id: 'flapping', label: 'Flapping',   icon: 'fa-rotate',               count: stats.flappingServices },
                    { id: '24h',      label: 'Last 24h',   icon: 'fa-clock',                count: stats.eventsLast24h },
                    { id: '7d',       label: 'Last 7d',    icon: 'fa-calendar-week',        count: null },
                ] as { id: QuickFilter; label: string; icon: string; count: number | null }[]).map(chip => (
                    <button
                        key={chip.id}
                        className={`chip${filters.quickFilter === chip.id ? ' active' : ''}`}
                        onClick={() => setFilter('quickFilter', chip.id)}
                    >
                        <i className={`fa-solid ${chip.icon}`} />
                        {chip.label}
                        {chip.count !== null && (
                            <span className="chip-count">{chip.count}</span>
                        )}
                    </button>
                ))}
            </div>

            {/* ── 2-column layout ───────────────────────────────────────── */}
            <div className="dashboard-layout">

                {/* ── Left column ─────────────────────────────────────── */}
                <main className="dashboard-main">

                    {/* Loading skeleton */}
                    {loading && rawEvents.length === 0 && (
                        <div className="card" style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>
                            <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '28px', display: 'block', marginBottom: '14px', color: 'var(--primary)' }} />
                            Loading event history…
                        </div>
                    )}

                    {/* ── Recent Critical Transitions ─────────────────── */}
                    {recentCritical.length > 0 && (
                        <section>
                            <div className="section-header section-header--problem">
                                <h2 className="section-title">
                                    <i className="fa-solid fa-circle-exclamation" />
                                    Recent Critical Transitions
                                    <span className="section-count alert">{recentCritical.length}</span>
                                </h2>
                                <button
                                    className="section-toggle"
                                    onClick={() => setCriticalCollapsed(c => !c)}
                                >
                                    <i className={`fa-solid fa-chevron-${criticalCollapsed ? 'down' : 'up'}`} />
                                    {criticalCollapsed ? 'Show' : 'Hide'}
                                </button>
                            </div>

                            {!criticalCollapsed && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                    {recentCritical.map(event => (
                                        <CriticalEventRow
                                            key={event.id}
                                            event={event}
                                            onServiceClick={applyServiceFilter}
                                        />
                                    ))}
                                </div>
                            )}
                        </section>
                    )}

                    {/* ── Grouped Outage Timeline ──────────────────────── */}
                    {serviceGroups.length > 0 && (
                        <section>
                            <div className="section-header">
                                <h2 className="section-title">
                                    <i className="fa-solid fa-layer-group" />
                                    Grouped Outage Timeline
                                    <span className="section-count">{serviceGroups.length}</span>
                                </h2>
                                <button
                                    className="section-toggle"
                                    onClick={() => setGroupedCollapsed(c => !c)}
                                >
                                    <i className={`fa-solid fa-chevron-${groupedCollapsed ? 'down' : 'up'}`} />
                                    {groupedCollapsed ? 'Show' : 'Hide'}
                                </button>
                            </div>

                            {!groupedCollapsed && (
                                <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto auto auto', gap: 0 }}>
                                        {/* Header */}
                                        <GroupedHeader />
                                        {/* Rows */}
                                        {serviceGroups.map(group => (
                                            <GroupRow
                                                key={group.serviceClusterKey}
                                                group={group}
                                                onServiceClick={applyServiceFilter}
                                            />
                                        ))}
                                    </div>
                                </div>
                            )}
                        </section>
                    )}

                    {/* ── Full Event History Table ─────────────────────── */}
                    <section id="event-history-section">
                        <div className="section-header section-header--healthy">
                            <h2 className="section-title">
                                <i className="fa-solid fa-table-list" />
                                Event History
                                <span className="section-count">{sortedEvents.length}</span>
                                {filteredEvents.length !== normalizedEvents.length && (
                                    <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>
                                        &nbsp;(filtered from {normalizedEvents.length})
                                    </span>
                                )}
                            </h2>
                        </div>

                        {!loading && sortedEvents.length === 0 ? (
                            <div className="card" style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>
                                <i className="fa-solid fa-magnifying-glass" style={{ fontSize: '28px', display: 'block', marginBottom: '12px', opacity: 0.3 }} />
                                No events match the current filters.
                            </div>
                        ) : (
                            <>
                                <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                                    <div className="table-scroll-container">
                                        <table>
                                            <thead>
                                                <tr>
                                                    <th style={{ padding: '10px 16px', whiteSpace: 'nowrap' }}>Time</th>
                                                    <th style={{ padding: '10px 16px' }}>Service</th>
                                                    <th style={{ padding: '10px 16px' }}>Cluster</th>
                                                    <th style={{ padding: '10px 16px' }}>Endpoint</th>
                                                    <th style={{ padding: '10px 16px' }}>Transition</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {loading && paginatedEvents.length === 0 ? (
                                                    <tr>
                                                        <td colSpan={5} style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                                                            <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '8px' }} />
                                                            Loading…
                                                        </td>
                                                    </tr>
                                                ) : (
                                                    paginatedEvents.map(event => (
                                                        <EventTableRow
                                                            key={event.id}
                                                            event={event}
                                                            onServiceClick={applyServiceFilter}
                                                            onClusterClick={applyClusterFilter}
                                                        />
                                                    ))
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                {/* Pagination */}
                                <div className="pagination-bar">
                                    <span>
                                        Showing{' '}
                                        <strong>{sortedEvents.length ? (tablePage - 1) * TABLE_PAGE_SIZE + 1 : 0}</strong>
                                        {' '}–{' '}
                                        <strong>{Math.min(tablePage * TABLE_PAGE_SIZE, sortedEvents.length)}</strong>
                                        {' '}of{' '}
                                        <strong>{sortedEvents.length}</strong> events
                                    </span>
                                    <div className="pagination-controls">
                                        <button
                                            onClick={() => setTablePage(p => Math.max(1, p - 1))}
                                            disabled={tablePage === 1}
                                        >
                                            <i className="fa-solid fa-chevron-left" /> Prev
                                        </button>
                                        <span style={{ fontWeight: 600, padding: '0 8px' }}>
                                            {tablePage} / {totalTablePages || 1}
                                        </span>
                                        <button
                                            onClick={() => setTablePage(p => Math.min(totalTablePages, p + 1))}
                                            disabled={tablePage >= totalTablePages}
                                        >
                                            Next <i className="fa-solid fa-chevron-right" />
                                        </button>
                                    </div>
                                </div>
                            </>
                        )}
                    </section>

                </main>

                {/* ── Right column: analytical panels ─────────────────── */}
                <aside className="dashboard-side">

                    {/* Top Unstable Services */}
                    <SidebarPanel
                        title="Top Unstable Services"
                        icon="fa-arrow-trend-up"
                        emptyMessage="No services with multiple transitions."
                    >
                        {serviceGroups.slice(0, 6).map((g, i) => (
                            <div
                                key={g.serviceClusterKey}
                                className="outage-sidebar-item"
                                onClick={() => applyServiceFilter(g.serviceName)}
                                title="Click to filter by this service"
                            >
                                <span className="rank-badge">{i + 1}</span>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontSize: '12px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {g.serviceName}
                                    </div>
                                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {g.clusterName}
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                                    {g.isFlapping && <div className="flapping-dot" title="Flapping" />}
                                    <span className="badge" style={{ fontSize: '11px' }}>{g.transitionCount}</span>
                                </div>
                            </div>
                        ))}
                    </SidebarPanel>

                    {/* Top Affected Clusters */}
                    <SidebarPanel
                        title="Top Affected Clusters"
                        icon="fa-server"
                        emptyMessage="No cluster data."
                    >
                        {clusterStats.slice(0, 5).map((c, i) => (
                            <div
                                key={c.clusterName}
                                className="outage-sidebar-item"
                                onClick={() => applyClusterFilter(c.clusterName)}
                                title="Click to filter by this cluster"
                            >
                                <span className="rank-badge">{i + 1}</span>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontSize: '12px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {c.clusterName}
                                    </div>
                                    <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                                        {c.affectedServices} service{c.affectedServices !== 1 ? 's' : ''}
                                    </div>
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', flexShrink: 0, gap: '2px' }}>
                                    <span className="badge" style={{ fontSize: '11px' }}>{c.totalEvents} total</span>
                                    {c.criticalEvents > 0 && (
                                        <span className="badge down" style={{ fontSize: '10px', padding: '1px 5px' }}>{c.criticalEvents} critical</span>
                                    )}
                                </div>
                            </div>
                        ))}
                    </SidebarPanel>

                    {/* Flapping Services */}
                    <SidebarPanel
                        title="Flapping Services"
                        icon="fa-rotate"
                        iconColor="var(--status-warn)"
                        emptyMessage="No flapping detected in last 24h."
                        emptyIcon="fa-check-circle"
                    >
                        {flapping.slice(0, 5).map(f => (
                            <div
                                key={f.serviceClusterKey}
                                className="outage-sidebar-item"
                                onClick={() => {
                                    setFilter('quickFilter', 'flapping');
                                    applyServiceFilter(f.serviceName);
                                }}
                                title="Click to filter flapping events for this service"
                            >
                                <div className="flapping-dot" />
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontSize: '12px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {f.serviceName}
                                    </div>
                                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {f.clusterName} · {formatAge(f.latestTimestamp)}
                                    </div>
                                </div>
                                <span className="badge degraded" style={{ fontSize: '10px', padding: '1px 5px', flexShrink: 0 }}>
                                    {f.transitionCount}×
                                </span>
                            </div>
                        ))}
                    </SidebarPanel>

                    {/* Endpoint Hotspots */}
                    <SidebarPanel
                        title="Endpoint Hotspots"
                        icon="fa-location-dot"
                        emptyMessage="No endpoint data."
                    >
                        {endpointHotspots.slice(0, 5).map((h, i) => (
                            <div
                                key={h.endpointKey}
                                className="outage-sidebar-item"
                                onClick={() => setFilter('search', h.endpointKey)}
                                title="Click to search for this endpoint"
                            >
                                <span className="rank-badge">{i + 1}</span>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div className="mono" style={{ fontSize: '11px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {h.endpointKey}
                                    </div>
                                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {h.serviceName}
                                    </div>
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', flexShrink: 0, gap: '2px' }}>
                                    <span className="badge" style={{ fontSize: '11px' }}>{h.totalEvents}</span>
                                    {h.criticalEvents > 0 && (
                                        <span className="badge down" style={{ fontSize: '10px', padding: '1px 5px' }}>{h.criticalEvents}</span>
                                    )}
                                </div>
                            </div>
                        ))}
                    </SidebarPanel>

                </aside>
            </div>
        </div>
    );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

// KPI row
function KpiRow({ stats, loading }: { stats: ReturnType<typeof computeOutageStats>; loading: boolean }) {
    const cards = [
        { label: 'Total Events',    value: stats.totalEvents,      icon: 'fa-list',                color: 'var(--primary)' },
        { label: 'Last 24h',        value: stats.eventsLast24h,    icon: 'fa-clock',               color: 'var(--text-muted)' },
        { label: 'Services',        value: stats.distinctServices, icon: 'fa-cubes',               color: 'var(--text-muted)' },
        { label: 'Endpoints',       value: stats.distinctEndpoints,icon: 'fa-microchip',           color: 'var(--text-muted)' },
        { label: 'Down',            value: stats.downEvents,       icon: 'fa-circle-xmark',        color: 'var(--status-down)',  alert: true },
        { label: 'Inactive',        value: stats.inactiveEvents,   icon: 'fa-circle-minus',        color: 'var(--status-warn)',  alert: true },
        { label: 'Recoveries',      value: stats.recoveryEvents,   icon: 'fa-circle-check',        color: 'var(--status-up)' },
        { label: 'Flapping',        value: stats.flappingServices, icon: 'fa-rotate',              color: 'var(--status-warn)',  alert: true },
    ];

    return (
        <div className="kpi-row">
            {cards.map(card => {
                const isAlert = !!(card.alert && card.value > 0);
                return (
                    <div
                        key={card.label}
                        className={`kpi-card${isAlert ? ' kpi-card--alert' : ''}`}
                        style={isAlert ? {
                            borderLeftColor: card.color,
                            backgroundColor: card.color === 'var(--status-down)'
                                ? 'var(--status-down-bg)' : 'var(--status-warn-bg)',
                        } : undefined}
                    >
                        <div className="kpi-icon" style={{ color: isAlert ? card.color : card.color }}>
                            <i className={`fa-solid ${card.icon}`} />
                        </div>
                        <div className="kpi-value" style={{ color: loading ? 'var(--text-muted)' : isAlert ? card.color : 'var(--text-main)' }}>
                            {loading ? '—' : card.value}
                        </div>
                        <div className="kpi-label">{card.label}</div>
                    </div>
                );
            })}
        </div>
    );
}

// A single critical event row (compact card style)
function CriticalEventRow({
    event,
    onServiceClick,
}: {
    event: NormalizedEvent;
    onServiceClick: (name: string) => void;
}) {
    return (
        <div
            className="card"
            style={{
                padding: '8px 12px',
                borderLeft: `3px solid ${event.transitionStatus === 'DOWN' ? 'var(--status-down)' : 'var(--status-warn)'}`,
                backgroundColor: event.transitionStatus === 'DOWN' ? 'var(--status-down-bg)' : 'var(--status-warn-bg)',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
            }}
        >
            <TransitionBadge status={event.transitionStatus} size="sm" />
            <div style={{ flex: 1, minWidth: 0 }}>
                <span
                    style={{ fontWeight: 700, fontSize: '12px', cursor: 'pointer', color: 'var(--text-main)' }}
                    onClick={() => onServiceClick(event.serviceName)}
                    title="Click to filter"
                >
                    {event.serviceName}
                </span>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginLeft: '8px' }}>
                    {event.clusterName}
                </span>
            </div>
            <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                {event.endpointKey}
            </span>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                {formatAge(event.eventTimestamp)}
            </span>
        </div>
    );
}

// Grouped timeline header row
function GroupedHeader() {
    const cellStyle: React.CSSProperties = {
        padding: '8px 12px',
        fontSize: '11px',
        fontWeight: 700,
        color: 'var(--text-muted)',
        textTransform: 'uppercase',
        letterSpacing: '0.04em',
        backgroundColor: 'var(--bg-main)',
        borderBottom: '1px solid var(--border-color)',
    };
    return (
        <>
            <div style={cellStyle}>Service / Cluster</div>
            <div style={{ ...cellStyle, textAlign: 'center' }}>Events</div>
            <div style={{ ...cellStyle, textAlign: 'center' }}>Endpoints</div>
            <div style={{ ...cellStyle, whiteSpace: 'nowrap' }}>Latest</div>
            <div style={cellStyle}>Status</div>
        </>
    );
}

// A single grouped timeline row
function GroupRow({
    group,
    onServiceClick,
}: {
    group: ServiceGroup;
    onServiceClick: (name: string) => void;
}) {
    const cellBase: React.CSSProperties = {
        padding: '7px 12px',
        borderBottom: '1px solid var(--border-color)',
        backgroundColor: 'var(--bg-surface)',
        fontSize: '12px',
        display: 'flex',
        alignItems: 'center',
    };

    return (
        <>
            <div
                style={{ ...cellBase, gap: '8px', cursor: 'pointer' }}
                onClick={() => onServiceClick(group.serviceName)}
                title="Click to filter"
            >
                {group.isFlapping && <div className="flapping-dot" title="Flapping" />}
                <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {group.serviceName}
                    </div>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {group.clusterName}
                    </div>
                </div>
            </div>
            <div style={{ ...cellBase, justifyContent: 'center' }}>
                <span className="badge">{group.transitionCount}</span>
            </div>
            <div style={{ ...cellBase, justifyContent: 'center' }}>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{group.affectedEndpoints.length}</span>
            </div>
            <div style={{ ...cellBase, fontSize: '11px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                {formatAge(group.latestTimestamp)}
            </div>
            <div style={{ ...cellBase, gap: '5px' }}>
                <TransitionBadge status={group.latestStatus} size="sm" />
                {group.hasRecovery && (
                    <span className="badge up" style={{ fontSize: '10px', padding: '1px 5px' }} title="Had a recovery event">
                        <i className="fa-solid fa-rotate-right" style={{ marginRight: '3px', fontSize: '9px' }} />
                        REC
                    </span>
                )}
            </div>
        </>
    );
}

// Full event table row
function EventTableRow({
    event,
    onServiceClick,
    onClusterClick,
}: {
    event: NormalizedEvent;
    onServiceClick: (name: string) => void;
    onClusterClick: (name: string) => void;
}) {
    const rowClass = event.isCritical
        ? 'event-row-critical'
        : event.isRecovery
        ? 'event-row-recovery'
        : '';

    return (
        <tr className={rowClass}>
            <td style={{ padding: '8px 16px', whiteSpace: 'nowrap' }}>
                <div style={{ fontSize: '12px', fontWeight: 600 }}>
                    {event.eventTimestamp.toLocaleDateString()}
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    {event.eventTimestamp.toLocaleTimeString()}
                </div>
            </td>
            <td style={{ padding: '8px 16px' }}>
                <span
                    style={{ fontWeight: 600, fontSize: '12px', cursor: 'pointer', color: 'var(--text-main)' }}
                    onClick={() => onServiceClick(event.serviceName)}
                    title="Filter by this service"
                >
                    {event.serviceName}
                </span>
            </td>
            <td style={{ padding: '8px 16px' }}>
                <span
                    className="badge"
                    style={{ cursor: 'pointer', fontSize: '11px' }}
                    onClick={() => onClusterClick(event.clusterName)}
                    title="Filter by this cluster"
                >
                    {event.clusterName}
                </span>
            </td>
            <td style={{ padding: '8px 16px' }}>
                <div className="mono" style={{ fontSize: '11px' }}>{event.endpointKey}</div>
                {event.instanceId && (
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '180px' }}>
                        {event.instanceId}
                    </div>
                )}
            </td>
            <td style={{ padding: '8px 16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <TransitionBadge status={event.transitionStatus} size="sm" />
                    {event.isRecovery && (
                        <span title="Recovery event" style={{ fontSize: '10px', color: 'var(--status-up)' }}>
                            <i className="fa-solid fa-rotate-right" />
                        </span>
                    )}
                </div>
            </td>
        </tr>
    );
}

// Generic sidebar panel wrapper
function SidebarPanel({
    title,
    icon,
    iconColor,
    children,
    emptyMessage,
    emptyIcon,
}: {
    title: string;
    icon: string;
    iconColor?: string;
    children: React.ReactNode;
    emptyMessage: string;
    emptyIcon?: string;
}) {
    const hasChildren = React.Children.count(children) > 0;
    return (
        <div className="card" style={{ padding: '10px 12px' }}>
            <div className="card-header" style={{ marginBottom: '6px', paddingBottom: '7px' }}>
                <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '12px' }}>
                    <i className={`fa-solid ${icon}`} style={{ color: iconColor ?? 'var(--primary)', fontSize: '11px' }} />
                    {title}
                </h3>
            </div>
            {hasChildren ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    {children}
                </div>
            ) : (
                <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                    <i className={`fa-solid ${emptyIcon ?? 'fa-inbox'}`} style={{ display: 'block', fontSize: '20px', marginBottom: '8px', opacity: 0.3 }} />
                    {emptyMessage}
                </div>
            )}
        </div>
    );
}
