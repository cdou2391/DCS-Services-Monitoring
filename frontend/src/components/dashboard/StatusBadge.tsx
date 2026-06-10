import { ServiceStatus } from '@/lib/serviceHealth';

interface StatusBadgeProps {
    status: ServiceStatus | string;
    size?: 'sm' | 'md';
}

const CONFIG: Record<string, { label: string; cls: string; icon: string }> = {
    UP:      { label: 'UP',      cls: 'badge up',       icon: 'fa-circle-check' },
    DEGRADED:{ label: 'DEGRADED',cls: 'badge degraded', icon: 'fa-circle-exclamation' },
    DOWN:    { label: 'DOWN',    cls: 'badge down',     icon: 'fa-circle-xmark' },
    UNKNOWN: { label: 'UNKNOWN', cls: 'badge unknown',  icon: 'fa-circle-question' },
};

export default function StatusBadge({ status, size = 'md' }: StatusBadgeProps) {
    const cfg = CONFIG[status] ?? CONFIG['UNKNOWN'];
    return (
        <span
            className={cfg.cls}
            style={size === 'sm' ? { fontSize: '11px', padding: '1px 6px' } : undefined}
        >
            <i className={`fa-solid ${cfg.icon}`} style={{ marginRight: '4px', fontSize: '10px' }} />
            {cfg.label}
        </span>
    );
}
