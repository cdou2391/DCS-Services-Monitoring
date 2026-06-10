import { ServiceHealthModel, serviceCardId, formatRelativeTime } from '@/lib/serviceHealth';
import { EurekaInstance } from '@/lib/api';
import StatusBadge from './StatusBadge';

interface ServiceStatusCardProps {
    model: ServiceHealthModel;
    onInstanceClick: (nodeName: string, appName: string, inst: EurekaInstance) => void;
    onSwaggerClick: (inst: EurekaInstance) => void;
}

const ACCENT: Record<string, string> = {
    DOWN:     'var(--status-down)',
    DEGRADED: 'var(--status-warn)',
    UNKNOWN:  'var(--border-color)',
    UP:       'var(--status-up)',
};

const BG_TINT: Record<string, string> = {
    DOWN:     'var(--status-down-bg)',
    DEGRADED: 'var(--status-warn-bg)',
    UNKNOWN:  'var(--status-unknown-bg)',
    UP:       'transparent',
};

export default function ServiceStatusCard({ model, onInstanceClick, onSwaggerClick }: ServiceStatusCardProps) {
    const {
        serviceKey, appName, nodeName, nodeLocation, serviceStatus, instances,
        healthyInstanceCount, totalInstanceCount, availabilityPercent,
        lastUpdatedTimestamp,
    } = model;

    const accent = ACCENT[serviceStatus] ?? ACCENT.UNKNOWN;
    const bgTint = BG_TINT[serviceStatus] ?? 'transparent';

    return (
        <div
            id={serviceCardId(serviceKey)}
            className="card service-status-card"
            style={{
                border: '1px solid var(--border-color)',
                borderLeft: `3px solid ${accent}`,
                backgroundColor: bgTint,
                padding: '12px 14px',
            }}
        >
            {/* ── Header: name + badge ── */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
                <div style={{ minWidth: 0 }}>
                    <div style={{
                        fontWeight: 700,
                        fontSize: '13px',
                        color: 'var(--text-main)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        lineHeight: 1.3,
                        marginBottom: '2px',
                    }}>
                        {appName}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <i className="fa-solid fa-server" style={{ fontSize: '9px' }} />
                        {nodeName}
                        {nodeLocation && (
                            <span className={`badge ${nodeLocation === 'PDC' ? 'up' : 'degraded'}`} style={{ fontSize: '9px', padding: '1px 5px' }}>
                                {nodeLocation}
                            </span>
                        )}
                        {lastUpdatedTimestamp && (
                            <span style={{ marginLeft: '4px', opacity: 0.7 }}>
                                · {formatRelativeTime(lastUpdatedTimestamp)}
                            </span>
                        )}
                    </div>
                </div>
                <StatusBadge status={serviceStatus} />
            </div>

            {/* ── Availability bar ── */}
            <div style={{ marginBottom: '10px' }}>
                <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    fontSize: '11px',
                    color: 'var(--text-muted)',
                    marginBottom: '4px',
                }}>
                    <span>{healthyInstanceCount}/{totalInstanceCount} instances healthy</span>
                    <span style={{
                        fontWeight: 700,
                        fontSize: '12px',
                        color: availabilityPercent === 0
                            ? 'var(--status-down)'
                            : availabilityPercent < 100
                            ? 'var(--status-warn)'
                            : 'var(--status-up)',
                    }}>
                        {availabilityPercent}%
                    </span>
                </div>
                <div style={{ height: '3px', borderRadius: '2px', backgroundColor: 'var(--border-color)', overflow: 'hidden' }}>
                    <div style={{
                        height: '100%',
                        width: `${availabilityPercent}%`,
                        backgroundColor: availabilityPercent === 0
                            ? 'var(--status-down)'
                            : availabilityPercent < 100
                            ? 'var(--status-warn)'
                            : 'var(--status-up)',
                        transition: 'width 0.4s ease',
                    }} />
                </div>
            </div>

            {/* ── Instance list ── */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                {instances.map(inst => {
                    const isUp = inst.status === 'UP';
                    const swaggerUrl = inst.swaggerUrl ?? null;
                    return (
                        <div
                            key={inst.instanceId}
                            className="instance-item"
                            onClick={() => onInstanceClick(nodeName, appName, inst)}
                            title={`${inst.status} — click to view details`}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '7px',
                                padding: '4px 8px',
                                borderRadius: 'var(--radius-sm)',
                                cursor: 'pointer',
                                border: `1px solid ${isUp ? 'var(--border-color)' : 'rgba(239,68,68,0.2)'}`,
                                backgroundColor: isUp ? 'var(--bg-surface)' : 'rgba(239,68,68,0.03)',
                            }}
                        >
                            {/* Status dot */}
                            <div style={{
                                width: '6px',
                                height: '6px',
                                borderRadius: '50%',
                                flexShrink: 0,
                                backgroundColor: isUp ? 'var(--status-up)' : 'var(--status-down)',
                            }} />

                            {/* IP:port */}
                            <span className="mono" style={{
                                fontSize: '11px',
                                color: 'var(--text-main)',
                                flex: 1,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                            }}>
                                {inst.ipAddr}:{inst.port}
                            </span>

                            {/* Status text — only show if DOWN to reduce noise */}
                            {!isUp && (
                                <span style={{
                                    fontSize: '10px',
                                    fontWeight: 700,
                                    color: 'var(--status-down)',
                                    letterSpacing: '0.02em',
                                    flexShrink: 0,
                                }}>
                                    {inst.status}
                                </span>
                            )}

                            {/* Swagger button */}
                            {swaggerUrl && (
                                <button
                                    title="Open Swagger UI"
                                    onClick={e => { e.stopPropagation(); onSwaggerClick(inst); }}
                                    style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--text-muted)', flexShrink: 0, lineHeight: 1 }}
                                >
                                    <i className="fa-solid fa-book-open" style={{ fontSize: '10px' }} />
                                </button>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
