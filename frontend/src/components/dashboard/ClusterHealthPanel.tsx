import { ClusterSummary } from '@/lib/serviceHealth';

interface ClusterHealthPanelProps {
    clusters: ClusterSummary[];
}

const STATUS_CFG = {
    healthy:     { cls: 'badge up',       label: 'Healthy',      icon: 'fa-circle-check',       accent: 'var(--status-up)' },
    degraded:    { cls: 'badge degraded', label: 'Degraded',     icon: 'fa-circle-exclamation', accent: 'var(--status-warn)' },
    unreachable: { cls: 'badge down',     label: 'Unreachable',  icon: 'fa-circle-xmark',       accent: 'var(--status-down)' },
};

export default function ClusterHealthPanel({ clusters }: ClusterHealthPanelProps) {
    return (
        <div className="card" style={{ padding: '10px 12px' }}>
            <div className="card-header" style={{ marginBottom: '8px', paddingBottom: '7px' }}>
                <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                    <i className="fa-solid fa-heart-pulse" style={{ color: 'var(--status-up)', fontSize: '12px' }} />
                    Cluster Health
                </h3>
            </div>

            <div className="status-list">
                {clusters.length === 0 ? (
                    <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                        No cluster data available.
                    </div>
                ) : (
                    clusters.map(cluster => {
                        const cfg = STATUS_CFG[cluster.clusterStatus];
                        const isProblematic = cluster.clusterStatus !== 'healthy';

                        return (
                            <div
                                key={cluster.nodeId}
                                style={{
                                    padding: '9px 10px',
                                    border: '1px solid var(--border-color)',
                                    borderLeft: `3px solid ${cfg.accent}`,
                                    borderRadius: 'var(--radius-md)',
                                    backgroundColor: isProblematic
                                        ? cluster.clusterStatus === 'unreachable'
                                            ? 'rgba(239,68,68,0.02)'
                                            : 'rgba(245,158,11,0.02)'
                                        : 'var(--bg-surface)',
                                }}
                            >
                                {/* Name + status */}
                                <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '8px',
                                    marginBottom: '5px',
                                    minWidth: 0,
                                }}>
                                    <strong style={{
                                        fontSize: '12px',
                                        fontWeight: 700,
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap',
                                        flex: 1,
                                        minWidth: 0,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                    }}>
                                        {cluster.nodeName}
                                        {cluster.nodeLocation && (
                                            <span className={`badge ${cluster.nodeLocation === 'PDC' ? 'up' : 'degraded'}`} style={{ fontSize: '9px', padding: '1px 5px', flexShrink: 0 }}>
                                                {cluster.nodeLocation}
                                            </span>
                                        )}
                                    </strong>
                                    <span className={cfg.cls} style={{ fontSize: '10px', padding: '1px 6px', flexShrink: 0 }}>
                                        <i className={`fa-solid ${cfg.icon}`} style={{ marginRight: '3px', fontSize: '9px' }} />
                                        {cfg.label}
                                    </span>
                                </div>

                                {/* URL */}
                                <div style={{
                                    fontSize: '10px',
                                    color: 'var(--text-muted)',
                                    fontFamily: 'ui-monospace, monospace',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                    marginBottom: '7px',
                                }}>
                                    {cluster.nodeUrl}
                                </div>

                                {/* Compact stat pills */}
                                <div className="cluster-stats-row">
                                    <div className="cluster-stat">
                                        <div className="cluster-stat-value">{cluster.registeredServiceCount}</div>
                                        <div className="cluster-stat-label">Services</div>
                                    </div>
                                    <div className="cluster-stat">
                                        <div className="cluster-stat-value">{cluster.registeredInstanceCount}</div>
                                        <div className="cluster-stat-label">Instances</div>
                                    </div>
                                    <div className="cluster-stat">
                                        <div
                                            className="cluster-stat-value"
                                            style={{
                                                color: cluster.unhealthyServiceCount > 0
                                                    ? 'var(--status-down)'
                                                    : 'var(--text-main)',
                                            }}
                                        >
                                            {cluster.unhealthyServiceCount}
                                        </div>
                                        <div className="cluster-stat-label">Issues</div>
                                    </div>
                                </div>

                                {/* Uptime */}
                                {cluster.uptime && cluster.uptime !== 'Unknown' && (
                                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <i className="fa-solid fa-clock" style={{ fontSize: '9px' }} />
                                        {cluster.uptime}
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
}
