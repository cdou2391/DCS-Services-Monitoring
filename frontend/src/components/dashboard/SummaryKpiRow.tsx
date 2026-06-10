import { DashboardStats } from '@/lib/serviceHealth';

interface KpiDef {
    label: string;
    value: number;
    icon: string;
    accentColor?: string;
    /** When non-zero, apply the accent color to value + left border */
    alertOnNonZero?: boolean;
}

interface SummaryKpiRowProps {
    stats: DashboardStats;
    loading?: boolean;
}

export default function SummaryKpiRow({ stats, loading }: SummaryKpiRowProps) {
    const cards: KpiDef[] = [
        {
            label: 'Services',
            value: stats.totalServices,
            icon: 'fa-cubes',
        },
        {
            label: 'Healthy',
            value: stats.upServices,
            icon: 'fa-circle-check',
            accentColor: 'var(--status-up)',
        },
        {
            label: 'Degraded',
            value: stats.degradedServices,
            icon: 'fa-circle-exclamation',
            accentColor: 'var(--status-warn)',
            alertOnNonZero: true,
        },
        {
            label: 'Down',
            value: stats.downServices,
            icon: 'fa-circle-xmark',
            accentColor: 'var(--status-down)',
            alertOnNonZero: true,
        },
        {
            label: 'Unknown',
            value: stats.unknownServices,
            icon: 'fa-circle-question',
        },
        {
            label: 'Instances',
            value: stats.totalInstances,
            icon: 'fa-microchip',
        },
        {
            label: 'Clusters OK',
            value: stats.healthyClusters,
            icon: 'fa-server',
            accentColor: 'var(--status-up)',
        },
        {
            label: 'Clusters ERR',
            value: stats.unhealthyClusters,
            icon: 'fa-server',
            accentColor: 'var(--status-down)',
            alertOnNonZero: true,
        },
    ];

    return (
        <div className="kpi-row">
            {cards.map(card => {
                const isAlert = !!(card.alertOnNonZero && card.value > 0);
                const accentColor = card.accentColor ?? 'var(--text-muted)';
                const valueColor = isAlert
                    ? accentColor
                    : card.accentColor && card.value > 0
                    ? accentColor
                    : 'var(--text-main)';

                return (
                    <div
                        key={card.label}
                        className={`kpi-card${isAlert ? ' kpi-card--alert' : ''}`}
                        style={isAlert ? {
                            borderLeftColor: accentColor,
                            backgroundColor: card.accentColor === 'var(--status-down)'
                                ? 'var(--status-down-bg)'
                                : 'var(--status-warn-bg)',
                        } : undefined}
                    >
                        <div className="kpi-icon" style={{ color: isAlert ? accentColor : accentColor }}>
                            <i className={`fa-solid ${card.icon}`} />
                        </div>
                        <div
                            className="kpi-value"
                            style={{ color: loading ? 'var(--text-muted)' : valueColor }}
                        >
                            {loading ? '—' : card.value}
                        </div>
                        <div className="kpi-label">{card.label}</div>
                    </div>
                );
            })}
        </div>
    );
}
