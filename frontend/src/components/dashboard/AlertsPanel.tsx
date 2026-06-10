import { GroupedAlert, ServiceStatus } from '@/lib/serviceHealth';
import StatusBadge from './StatusBadge';

interface AlertsPanelProps {
    alerts: GroupedAlert[];
    onAlertClick: (serviceKey: string) => void;
}

const ALERT_ACCENT: Record<ServiceStatus, string> = {
    DOWN:     'var(--status-down)',
    DEGRADED: 'var(--status-warn)',
    UNKNOWN:  'var(--border-color)',
    UP:       'var(--border-color)',
};

const ALERT_BG: Record<ServiceStatus, string> = {
    DOWN:     'rgba(239, 68, 68, 0.03)',
    DEGRADED: 'rgba(245, 158, 11, 0.03)',
    UNKNOWN:  'transparent',
    UP:       'transparent',
};

export default function AlertsPanel({ alerts, onAlertClick }: AlertsPanelProps) {
    const hasAlerts = alerts.length > 0;

    return (
        <div
            className="card"
            style={{
                borderColor: hasAlerts ? 'rgba(239,68,68,0.3)' : 'var(--border-color)',
                backgroundColor: hasAlerts ? 'rgba(239,68,68,0.01)' : undefined,
                padding: '10px 12px',
            }}
        >
            {/* Panel header */}
            <div className="card-header" style={{ marginBottom: '8px', paddingBottom: '7px' }}>
                <h3
                    className="card-title"
                    style={{
                        color: hasAlerts ? 'var(--status-down)' : 'var(--text-main)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '7px',
                    }}
                >
                    <i className={`fa-solid ${hasAlerts ? 'fa-triangle-exclamation' : 'fa-shield-check'}`}
                       style={{ fontSize: '12px' }} />
                    Active Alerts
                    {hasAlerts && (
                        <span className="badge down" style={{ fontSize: '10px', padding: '1px 6px' }}>
                            {alerts.length}
                        </span>
                    )}
                </h3>
            </div>

            <div className="status-list">
                {hasAlerts ? (
                    alerts.map(alert => {
                        const accent = ALERT_ACCENT[alert.serviceStatus];
                        const bg = ALERT_BG[alert.serviceStatus];

                        return (
                            <button
                                key={alert.serviceKey}
                                className="alert-item"
                                onClick={() => onAlertClick(alert.serviceKey)}
                                title="Click to locate this service in the main panel"
                                style={{
                                    display: 'block',
                                    width: '100%',
                                    textAlign: 'left',
                                    cursor: 'pointer',
                                    border: '1px solid var(--border-color)',
                                    borderLeft: `3px solid ${accent}`,
                                    background: bg,
                                    borderRadius: 'var(--radius-md)',
                                    padding: '9px 10px',
                                    overflow: 'hidden',
                                    minWidth: 0,
                                }}
                            >
                                {/* Service name + badge */}
                                <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px',
                                    marginBottom: '5px',
                                    minWidth: 0,
                                }}>
                                    <span style={{
                                        fontWeight: 700,
                                        fontSize: '12px',
                                        color: 'var(--text-main)',
                                        flex: 1,
                                        minWidth: 0,
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap',
                                    }}>
                                        {alert.appName}
                                    </span>
                                    <StatusBadge status={alert.serviceStatus} size="sm" />
                                </div>

                                {/* Cluster + impact on one row */}
                                <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '8px',
                                    marginBottom: alert.affectedInstances.length > 0 ? '5px' : '0',
                                }}>
                                    <span style={{
                                        fontSize: '11px',
                                        color: 'var(--text-muted)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        minWidth: 0,
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap',
                                    }}>
                                        <i className="fa-solid fa-server" style={{ fontSize: '9px', flexShrink: 0 }} />
                                        {alert.nodeName}
                                    </span>
                                    <span style={{
                                        fontSize: '11px',
                                        fontWeight: 600,
                                        color: alert.serviceStatus === 'DOWN'
                                            ? 'var(--status-down)'
                                            : 'var(--status-warn)',
                                        whiteSpace: 'nowrap',
                                        flexShrink: 0,
                                    }}>
                                        {alert.unhealthyInstanceCount}/{alert.totalInstanceCount}
                                    </span>
                                </div>

                                {/* Affected endpoint IPs */}
                                {alert.affectedInstances.slice(0, 3).map(inst => (
                                    <div
                                        key={inst.instanceId}
                                        className="mono"
                                        style={{
                                            fontSize: '10px',
                                            color: 'var(--text-muted)',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            marginBottom: '2px',
                                            overflow: 'hidden',
                                        }}
                                    >
                                        <i className="fa-solid fa-location-dot"
                                           style={{ fontSize: '9px', color: 'var(--status-down)', flexShrink: 0 }} />
                                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                            {inst.ipAddr}:{inst.port}
                                        </span>
                                    </div>
                                ))}
                                {alert.affectedInstances.length > 3 && (
                                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontStyle: 'italic', marginTop: '2px' }}>
                                        +{alert.affectedInstances.length - 3} more
                                    </div>
                                )}
                            </button>
                        );
                    })
                ) : (
                    <div style={{ padding: '20px 12px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                        <i
                            className="fa-solid fa-circle-check"
                            style={{ color: 'var(--status-up)', fontSize: '22px', display: 'block', marginBottom: '10px', opacity: 0.5 }}
                        />
                        No active alerts.
                    </div>
                )}
            </div>
        </div>
    );
}
