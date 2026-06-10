import { TransitionType } from '@/lib/outageAnalytics';

interface TransitionBadgeProps {
    status: TransitionType;
    size?: 'sm' | 'md';
    showIcon?: boolean;
}

const CONFIG: Record<string, { cls: string; icon: string }> = {
    UP:       { cls: 'badge up',       icon: 'fa-circle-check' },
    DOWN:     { cls: 'badge down',     icon: 'fa-circle-xmark' },
    INACTIVE: { cls: 'badge degraded', icon: 'fa-circle-minus' },
};

export default function TransitionBadge({
    status,
    size = 'md',
    showIcon = true,
}: TransitionBadgeProps) {
    const cfg = CONFIG[status] ?? { cls: 'badge unknown', icon: 'fa-circle-question' };
    return (
        <span
            className={cfg.cls}
            style={size === 'sm' ? { fontSize: '10px', padding: '1px 6px' } : undefined}
        >
            {showIcon && (
                <i
                    className={`fa-solid ${cfg.icon}`}
                    style={{ marginRight: '4px', fontSize: '9px' }}
                />
            )}
            {status || 'UNKNOWN'}
        </span>
    );
}
