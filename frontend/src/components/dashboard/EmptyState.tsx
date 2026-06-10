interface EmptyStateProps {
    message?: string;
    icon?: string;
}

export default function EmptyState({
    message = 'No services match the current filters.',
    icon = 'fa-magnifying-glass',
}: EmptyStateProps) {
    return (
        <div
            className="card"
            style={{ textAlign: 'center', padding: '64px 32px', color: 'var(--text-muted)' }}
        >
            <i
                className={`fa-solid ${icon}`}
                style={{ fontSize: '32px', display: 'block', marginBottom: '16px', opacity: 0.3 }}
            />
            <div style={{ fontSize: '14px' }}>{message}</div>
        </div>
    );
}
