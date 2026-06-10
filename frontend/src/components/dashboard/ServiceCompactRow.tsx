"use client";

import { useState } from 'react';
import { ServiceHealthModel, serviceCardId } from '@/lib/serviceHealth';
import { EurekaInstance } from '@/lib/api';

interface ServiceCompactRowProps {
    model: ServiceHealthModel;
    onInstanceClick: (nodeName: string, appName: string, inst: EurekaInstance) => void;
    onSwaggerClick: (inst: EurekaInstance) => void;
}

export default function ServiceCompactRow({ model, onInstanceClick, onSwaggerClick }: ServiceCompactRowProps) {
    const [expanded, setExpanded] = useState(false);
    const {
        serviceKey, appName, nodeName, nodeLocation,
        healthyInstanceCount, totalInstanceCount, instances,
    } = model;

    const canExpand = instances.length > 0;

    return (
        <div id={serviceCardId(serviceKey)} className="service-compact-wrap">
            <div className="service-compact-row service-compact-row__header">
                {/* Green status dot */}
                <div
                    className="service-compact-dot"
                    style={{
                        width: '6px',
                        height: '6px',
                        borderRadius: '50%',
                        flexShrink: 0,
                        backgroundColor: 'var(--status-up)',
                    }}
                />

                <span
                    className="service-compact-name"
                    style={{
                        fontWeight: 500,
                        fontSize: '13px',
                        color: 'var(--text-main)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                    }}
                >
                    {appName}
                </span>

                <span
                    className="service-compact-cluster"
                    style={{
                        fontSize: '11px',
                        color: 'var(--text-muted)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                    }}
                >
                    {nodeName}
                    {nodeLocation && (
                        <span
                            className={`badge ${nodeLocation === 'PDC' ? 'up' : 'degraded'}`}
                            style={{ fontSize: '8px', padding: '1px 4px' }}
                        >
                            {nodeLocation}
                        </span>
                    )}
                </span>

                <span
                    className="service-compact-ratio"
                    style={{
                        fontSize: '11px',
                        color: 'var(--text-muted)',
                        whiteSpace: 'nowrap',
                        fontVariantNumeric: 'tabular-nums',
                    }}
                >
                    {healthyInstanceCount}/{totalInstanceCount}
                </span>

                {canExpand ? (
                    <button
                        type="button"
                        className="service-compact-expand-btn"
                        onClick={(e) => {
                            e.stopPropagation();
                            setExpanded((v) => !v);
                        }}
                        aria-expanded={expanded}
                        title={expanded ? 'Hide instance locations' : 'Show instance locations'}
                    >
                        <i
                            className={`fa-solid fa-chevron-down service-compact-chevron${expanded ? ' service-compact-chevron--open' : ''}`}
                        />
                    </button>
                ) : (
                    <span className="service-compact-expand-placeholder" aria-hidden />
                )}

                {instances.length > 0 && (
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            onInstanceClick(nodeName, appName, instances[0]);
                        }}
                        title="View first instance details"
                        className="service-compact-external-btn"
                        style={{
                            border: 'none',
                            background: 'none',
                            padding: '2px 4px',
                            fontSize: '11px',
                            color: 'var(--text-muted)',
                            cursor: 'pointer',
                            borderRadius: 'var(--radius-sm)',
                            opacity: 0.6,
                        }}
                    >
                        <i className="fa-solid fa-arrow-up-right-from-square" />
                    </button>
                )}
            </div>

            {expanded && canExpand && (
                <div className="service-compact-expand" role="region" aria-label={`Instances for ${appName}`}>
                    {instances.map((inst) => {
                        const isUp = inst.status === 'UP';
                        return (
                            <div key={inst.instanceId} className="service-compact-instance" style={{ display: 'flex', alignItems: 'center' }}>
                                <button
                                    type="button"
                                    onClick={() => onInstanceClick(nodeName, appName, inst)}
                                    title={`${inst.status} — open details`}
                                    style={{ display: 'flex', alignItems: 'center', flex: 1, gap: '6px', background: 'none', border: 'none', padding: 0, cursor: 'pointer', minWidth: 0 }}
                                >
                                    <span
                                        className="service-compact-instance-dot"
                                        style={{
                                            width: '6px',
                                            height: '6px',
                                            borderRadius: '50%',
                                            flexShrink: 0,
                                            backgroundColor: isUp ? 'var(--status-up)' : 'var(--status-down)',
                                        }}
                                    />
                                    <span className="mono service-compact-instance-addr">
                                        {inst.ipAddr}:{inst.port}
                                    </span>
                                    {!isUp && (
                                        <span className="service-compact-instance-status">{inst.status}</span>
                                    )}
                                    <i className="fa-solid fa-arrow-up-right-from-square service-compact-instance-linkicon" />
                                </button>
                                {inst.swaggerUrl && (
                                    <button
                                        type="button"
                                        onClick={e => { e.stopPropagation(); onSwaggerClick(inst); }}
                                        title="Open Swagger UI"
                                        style={{ background: 'none', border: 'none', padding: '0 4px', cursor: 'pointer', color: 'var(--text-muted)', flexShrink: 0, lineHeight: 1 }}
                                    >
                                        <i className="fa-solid fa-book-open" style={{ fontSize: '10px' }} />
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
