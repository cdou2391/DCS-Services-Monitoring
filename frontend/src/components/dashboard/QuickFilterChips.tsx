import { FilterState, DashboardStats } from '@/lib/serviceHealth';

type QuickFilter = FilterState['statusFilter'];

interface ChipDef {
    id: QuickFilter;
    label: string;
    icon: string;
}

const CHIPS: ChipDef[] = [
    { id: 'all',      label: 'All',      icon: 'fa-list' },
    { id: 'issues',   label: 'Issues',   icon: 'fa-triangle-exclamation' },
    { id: 'DOWN',     label: 'Down',     icon: 'fa-circle-xmark' },
    { id: 'DEGRADED', label: 'Degraded', icon: 'fa-circle-exclamation' },
    { id: 'UP',       label: 'Healthy',  icon: 'fa-circle-check' },
    { id: 'UNKNOWN',  label: 'Unknown',  icon: 'fa-circle-question' },
];

interface QuickFilterChipsProps {
    active: QuickFilter;
    stats: DashboardStats;
    onChange: (filter: QuickFilter) => void;
}

export default function QuickFilterChips({ active, stats, onChange }: QuickFilterChipsProps) {
    const countFor = (id: QuickFilter): number => {
        switch (id) {
            case 'all':      return stats.totalServices;
            case 'issues':   return stats.downServices + stats.degradedServices + stats.unknownServices;
            case 'UP':       return stats.upServices;
            case 'DEGRADED': return stats.degradedServices;
            case 'DOWN':     return stats.downServices;
            case 'UNKNOWN':  return stats.unknownServices;
        }
    };

    return (
        <div className="chips-row">
            {CHIPS.map(chip => (
                <button
                    key={chip.id}
                    className={`chip${active === chip.id ? ' active' : ''}`}
                    onClick={() => onChange(chip.id)}
                >
                    <i className={`fa-solid ${chip.icon}`} />
                    {chip.label}
                    <span className="chip-count">{countFor(chip.id)}</span>
                </button>
            ))}
        </div>
    );
}
