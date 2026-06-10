"use client";

import React, { useEffect, useState } from 'react';
import { getWeeklyReport, downloadWeeklyReport, WeeklyReportData, ReportSortBy, ReportSortOrder } from '../../lib/api';

type Timeframe = 'today' | 'weekly' | 'monthly';

function timeframeDays(t: Timeframe) {
    return t === 'today' ? 1 : t === 'weekly' ? 7 : 30;
}

function SortIcon({ field, active, order }: { field: string; active: boolean; order: ReportSortOrder }) {
    if (!active) return <i className="fa-solid fa-sort" style={{ opacity: 0.3, marginLeft: 4, fontSize: 10 }} />;
    return order === 'asc'
        ? <i className="fa-solid fa-sort-up" style={{ marginLeft: 4, fontSize: 10, color: 'var(--primary)' }} />
        : <i className="fa-solid fa-sort-down" style={{ marginLeft: 4, fontSize: 10, color: 'var(--primary)' }} />;
}

export default function ReportsPage() {
    const [timeframe, setTimeframe] = useState<Timeframe>('today');
    const [report, setReport] = useState<WeeklyReportData | null>(null);
    const [loading, setLoading] = useState(true);
    const [downloading, setDownloading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Service filter + sort state (applied client-side from full data)
    const [serviceFilter, setServiceFilter] = useState<string>('');
    const [sortBy, setSortBy] = useState<ReportSortBy>('service_name');
    const [sortOrder, setSortOrder] = useState<ReportSortOrder>('asc');

    useEffect(() => {
        const fetchReport = async () => {
            setLoading(true);
            setError(null);
            try {
                // Always fetch full data; filter/sort applied locally for instant UI response
                const data = await getWeeklyReport({ days: timeframeDays(timeframe) });
                setReport(data);
            } catch (err: any) {
                setError(err.message || 'Failed to fetch the report.');
            } finally {
                setLoading(false);
            }
        };
        fetchReport();
    }, [timeframe]);

    const handleDownload = async () => {
        try {
            setDownloading(true);
            await downloadWeeklyReport({
                days: timeframeDays(timeframe),
                service_name: serviceFilter || undefined,
                sort_by: sortBy,
                sort_order: sortOrder,
            });
        } catch (err: any) {
            alert(err.message || "Failed to download report");
        } finally {
            setDownloading(false);
        }
    };

    const handleSort = (field: ReportSortBy) => {
        if (sortBy === field) {
            setSortOrder(o => o === 'asc' ? 'desc' : 'asc');
        } else {
            setSortBy(field);
            setSortOrder('asc');
        }
    };

    if (loading) {
        return (
            <div className="page-container">
                <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    <i className="fa-solid fa-circle-notch fa-spin fa-2x"></i>
                    <p style={{ marginTop: '16px' }}>Crunching analytical data...</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="page-container">
                <div className="card" style={{ padding: '24px', textAlign: 'center' }}>
                    <div style={{ color: 'var(--status-down)', fontSize: '48px', marginBottom: '16px' }}>
                        <i className="fa-solid fa-triangle-exclamation"></i>
                    </div>
                    <h3>Error Loading Report</h3>
                    <p style={{ color: 'var(--text-muted)' }}>{error}</p>
                </div>
            </div>
        );
    }

    if (!report) return null;

    // Derive filtered + sorted services client-side for instant response
    const allServiceNames = report.meta?.all_service_names ?? [];
    const filteredServices = report.data.services
        .filter(s => !serviceFilter || s.service_name === serviceFilter)
        .sort((a, b) => {
            const mult = sortOrder === 'asc' ? 1 : -1;
            if (sortBy === 'service_name') return mult * a.service_name.localeCompare(b.service_name);
            if (sortBy === 'uptime_pct') return mult * (a.uptime_pct - b.uptime_pct);
            if (sortBy === 'total_tracked_hours') return mult * (a.total_tracked_hours - b.total_tracked_hours);
            return 0;
        });

    const formatDuration = (hours: number) => {
        if (!hours) return "0m";
        let totalSeconds = hours * 3600;
        const d = Math.floor(totalSeconds / 86400);
        totalSeconds %= 86400;
        const h = Math.floor(totalSeconds / 3600);
        totalSeconds %= 3600;
        const m = Math.floor(totalSeconds / 60);
        
        const parts = [];
        if (d > 0) parts.push(`${d}d`);
        if (h > 0) parts.push(`${h}h`);
        if (m > 0) parts.push(`${m}m`);
        
        if (parts.length === 0) return "< 1m";
        return parts.join(' ');
    };

    const ProgressBar = ({ pct }: { pct: number }) => {
        const color = pct >= 99 ? 'var(--status-up)' : pct >= 90 ? 'var(--status-warning, #f59e0b)' : 'var(--status-down)';
        return (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ flex: 1, backgroundColor: 'var(--bg-surface-hover)', height: '8px', borderRadius: '4px', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', backgroundColor: color, transition: 'width 0.5s ease' }}></div>
                </div>
                <span style={{ fontSize: '12px', fontWeight: '600', minWidth: '45px', textAlign: 'right', color }}>{pct.toFixed(1)}%</span>
            </div>
        );
    }

    return (
        <div className="page-container fade-in">
            <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                    <h1 className="page-title">{timeframe === 'today' ? 'Daily' : timeframe === 'weekly' ? 'Weekly' : 'Monthly'} Status Reports</h1>
                    <p className="page-subtitle">Uptime tracking from {new Date(report.start_date).toLocaleDateString()} to {new Date(report.end_date).toLocaleDateString()}</p>
                </div>
                
                <div style={{ display: 'flex', gap: '12px' }}>
                    <div style={{ display: 'flex', backgroundColor: 'var(--bg-surface)', padding: '4px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
                        <button 
                            style={{ 
                                padding: '6px 16px', 
                                border: 'none', 
                                backgroundColor: timeframe === 'today' ? 'rgba(79, 70, 229, 0.1)' : 'transparent', 
                                color: timeframe === 'today' ? '#4f46e5' : 'var(--text-muted)', 
                                cursor: 'pointer', 
                                borderRadius: 'var(--radius-sm)',
                                fontWeight: '600',
                                fontSize: '13px'
                            }}
                            onClick={() => setTimeframe('today')}
                        >
                            Today
                        </button>
                        <button 
                            style={{ 
                                padding: '6px 16px', 
                                border: 'none', 
                                backgroundColor: timeframe === 'weekly' ? 'rgba(79, 70, 229, 0.1)' : 'transparent', 
                                color: timeframe === 'weekly' ? '#4f46e5' : 'var(--text-muted)', 
                                cursor: 'pointer', 
                                borderRadius: 'var(--radius-sm)',
                                fontWeight: '600',
                                fontSize: '13px'
                            }}
                            onClick={() => setTimeframe('weekly')}
                        >
                            Weekly
                        </button>
                        <button 
                            style={{ 
                                padding: '6px 16px', 
                                border: 'none', 
                                backgroundColor: timeframe === 'monthly' ? 'rgba(79, 70, 229, 0.1)' : 'transparent', 
                                color: timeframe === 'monthly' ? '#4f46e5' : 'var(--text-muted)', 
                                cursor: 'pointer', 
                                borderRadius: 'var(--radius-sm)',
                                fontWeight: '600',
                                fontSize: '13px'
                            }}
                            onClick={() => setTimeframe('monthly')}
                        >
                            Monthly
                        </button>
                    </div>

                    <button 
                        className="primary" 
                        onClick={handleDownload} 
                        disabled={downloading}
                        style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                    >
                        {downloading ? (
                            <><i className="fa-solid fa-spinner fa-spin"></i> Generating...</>
                        ) : (
                            <><i className="fa-solid fa-file-excel"></i> Export to Excel</>
                        )}
                    </button>
                </div>
            </div>
            
            <div style={{ display: 'flex', gap: '24px', marginBottom: '24px' }}>
                <div className="card" style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <div style={{ width: '48px', height: '48px', borderRadius: '12px', backgroundColor: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>
                        <i className="fa-solid fa-server"></i>
                    </div>
                    <div>
                        <div style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: '600' }}>MONITORED NODES</div>
                        <div style={{ fontSize: '24px', fontWeight: '700' }}>{report.data.nodes.length}</div>
                    </div>
                </div>
                <div className="card" style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <div style={{ width: '48px', height: '48px', borderRadius: '12px', backgroundColor: 'rgba(16, 185, 129, 0.1)', color: 'var(--status-up)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>
                        <i className="fa-solid fa-cubes"></i>
                    </div>
                    <div>
                        <div style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: '600' }}>MONITORED SERVICES</div>
                        <div style={{ fontSize: '24px', fontWeight: '700' }}>{report.data.services.length}</div>
                    </div>
                </div>
            </div>

            <div className="card" style={{ marginBottom: '24px', padding: 0, overflow: 'hidden' }}>
                <div className="card-header" style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', backgroundColor: 'var(--bg-surface)' }}>
                    <h2 style={{ fontSize: '16px', margin: 0 }}>Node Uptime <span style={{ fontSize: '12px', fontWeight: 'normal', color: 'var(--text-muted)', marginLeft: '8px' }}>(Last {timeframe === 'today' ? '24 Hours' : timeframe === 'weekly' ? '7 Days' : '30 Days'})</span></h2>
                </div>
                <div className="table-responsive">
                    <table className="table">
                        <thead>
                            <tr>
                                <th>NODE NAME</th>
                                <th>URL</th>
                                <th>TRACKED TIME</th>
                                <th style={{ width: '30%' }}>UPTIME</th>
                            </tr>
                        </thead>
                        <tbody>
                            {report.data.nodes.length === 0 ? (
                                <tr>
                                    <td colSpan={4} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>No node data recorded for this period.</td>
                                </tr>
                            ) : (
                                report.data.nodes.map(node => (
                                    <tr key={node.id}>
                                        <td style={{ fontWeight: '500' }}>{node.name}</td>
                                        <td style={{ color: 'var(--text-muted)', fontSize: '13px' }}>{node.url}</td>
                                        <td style={{ fontSize: '13px' }}>{formatDuration(node.total_tracked_hours)}</td>
                                        <td><ProgressBar pct={node.uptime_pct} /></td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <div className="card-header" style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', backgroundColor: 'var(--bg-surface)', flexWrap: 'wrap', gap: '12px' }}>
                    <h2 style={{ fontSize: '16px', margin: 0, whiteSpace: 'nowrap' }}>
                        Service Uptime
                        <span style={{ fontSize: '12px', fontWeight: 'normal', color: 'var(--text-muted)', marginLeft: '8px' }}>
                            (Last {timeframe === 'today' ? '24 Hours' : timeframe === 'weekly' ? '7 Days' : '30 Days'})
                        </span>
                    </h2>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        {/* Service filter dropdown */}
                        <div style={{ position: 'relative' }}>
                            <i className="fa-solid fa-filter" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 11, color: 'var(--text-muted)', pointerEvents: 'none' }} />
                            <select
                                value={serviceFilter}
                                onChange={e => setServiceFilter(e.target.value)}
                                style={{ paddingLeft: 30, paddingRight: 12, paddingTop: 6, paddingBottom: 6, fontSize: 13, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', cursor: 'pointer' }}
                            >
                                <option value="">All services ({report.data.services.length})</option>
                                {allServiceNames.map(name => (
                                    <option key={name} value={name}>{name}</option>
                                ))}
                            </select>
                        </div>
                        {/* Result count badge */}
                        {serviceFilter && (
                            <span className="badge" style={{ fontSize: 11 }}>
                                {filteredServices.length} instance{filteredServices.length !== 1 ? 's' : ''}
                            </span>
                        )}
                        {/* Clear filter */}
                        {serviceFilter && (
                            <button
                                type="button"
                                onClick={() => setServiceFilter('')}
                                style={{ fontSize: 12, color: 'var(--status-down)', border: '1px solid rgba(239,68,68,0.3)', background: 'transparent', borderRadius: 'var(--radius-sm)', padding: '4px 10px', cursor: 'pointer' }}
                            >
                                <i className="fa-solid fa-xmark" style={{ marginRight: 4 }} />
                                Clear
                            </button>
                        )}
                    </div>
                </div>
                <div className="table-responsive">
                    <table className="table">
                        <thead>
                            <tr>
                                <th
                                    style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}
                                    onClick={() => handleSort('service_name')}
                                    title="Sort by service name"
                                >
                                    SERVICE <SortIcon field="service_name" active={sortBy === 'service_name'} order={sortOrder} />
                                </th>
                                <th>INSTANCE ID</th>
                                <th>HOST:PORT</th>
                                <th
                                    style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}
                                    onClick={() => handleSort('total_tracked_hours')}
                                    title="Sort by tracked time"
                                >
                                    TRACKED TIME <SortIcon field="total_tracked_hours" active={sortBy === 'total_tracked_hours'} order={sortOrder} />
                                </th>
                                <th
                                    style={{ width: '30%', cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}
                                    onClick={() => handleSort('uptime_pct')}
                                    title="Sort by uptime"
                                >
                                    UPTIME <SortIcon field="uptime_pct" active={sortBy === 'uptime_pct'} order={sortOrder} />
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredServices.length === 0 ? (
                                <tr>
                                    <td colSpan={5} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                                        {serviceFilter ? `No instances found for "${serviceFilter}" in this period.` : 'No service data recorded for this period.'}
                                    </td>
                                </tr>
                            ) : (
                                filteredServices.map(svc => (
                                    <tr key={svc.id}>
                                        <td style={{ fontWeight: '600' }}>{svc.service_name}</td>
                                        <td style={{ fontSize: '13px', color: 'var(--text-muted)' }}>{svc.instance_id}</td>
                                        <td style={{ fontSize: '13px' }}>{svc.ip_addr}:{svc.port}</td>
                                        <td style={{ fontSize: '13px' }}>{formatDuration(svc.total_tracked_hours)}</td>
                                        <td><ProgressBar pct={svc.uptime_pct} /></td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
