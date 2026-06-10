"use client";

import React, { useState, useEffect } from 'react';
import { getSmtpConfig, updateSmtpConfig, testSmtpConfig, downloadBackupAPI, restoreBackupAPI, type SmtpConfigInput } from '@/lib/api';

const API_BASE = "http://localhost:8005";

export default function Settings() {
    const [restoring, setRestoring] = useState(false);
    const [backupLoading, setBackupLoading] = useState(false);
    const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

    const [smtpLoading, setSmtpLoading] = useState(true);
    const [smtpSaving, setSmtpSaving] = useState(false);
    const [smtpTesting, setSmtpTesting] = useState(false);
    const [smtp, setSmtp] = useState<SmtpConfigInput>({
        host: '',
        port: 587,
        username: '',
        password: '',
        from_email: '',
        from_name: '',
        to_emails: '',
        use_tls: true,
        use_ssl: false,
    });

    useEffect(() => {
        getSmtpConfig()
            .then((config) => {
                if (config) {
                    setSmtp({
                        host: config.host,
                        port: config.port,
                        username: config.username ?? '',
                        password: '',
                        from_email: config.from_email,
                        from_name: config.from_name ?? '',
                        to_emails: config.to_emails,
                        use_tls: config.use_tls,
                        use_ssl: config.use_ssl,
                    });
                }
            })
            .catch(() => {})
            .finally(() => setSmtpLoading(false));
    }, []);

    const handleSmtpTest = async () => {
        setSmtpTesting(true);
        setMessage(null);
        try {
            const result = await testSmtpConfig(smtp);
            setMessage({ text: result.message, type: 'success' });
        } catch (err) {
            setMessage({ text: err instanceof Error ? err.message : 'Test failed', type: 'error' });
        } finally {
            setSmtpTesting(false);
        }
    };

    const handleSmtpSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setSmtpSaving(true);
        setMessage(null);
        try {
            await updateSmtpConfig(smtp);
            setMessage({ text: 'SMTP configuration saved.', type: 'success' });
        } catch (err) {
            setMessage({ text: err instanceof Error ? err.message : 'Failed to save', type: 'error' });
        } finally {
            setSmtpSaving(false);
        }
    };

    const handleBackup = async () => {
        setBackupLoading(true);
        setMessage(null);
        try {
            await downloadBackupAPI();
            setMessage({ text: 'Backup downloaded successfully.', type: 'success' });
        } catch (err) {
            setMessage({ text: err instanceof Error ? err.message : 'Backup failed.', type: 'error' });
        } finally {
            setBackupLoading(false);
        }
    };

    const handleRestore = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;
        if (!confirm('Restore will overwrite all data. Continue?')) return;

        setRestoring(true);
        setMessage(null);
        const formData = new FormData();
        formData.append('file', file);

        try {
            const result = await restoreBackupAPI(file);
            setMessage({ text: result.message, type: 'success' });
        } catch (err) {
            setMessage({ text: err instanceof Error ? err.message : 'Restore failed.', type: 'error' });
        } finally {
            setRestoring(false);
            event.target.value = '';
        }
    };

    return (
        <div className="settings-root">
            <header className="page-header">
                <div className="header-top">
                    <div>
                        <h1 className="header-title">
                            <i className="fa-solid fa-gears" style={{ color: 'var(--primary)' }} />
                            Settings
                        </h1>
                        <span className="last-refresh">Email alerts and database backup</span>
                    </div>
                </div>
            </header>

            {message && (
                <div className={`settings-message ${message.type}`}>
                    <i className={`fa-solid ${message.type === 'success' ? 'fa-circle-check' : 'fa-circle-exclamation'}`} />
                    {message.text}
                </div>
            )}

            <div className="settings-grid">
                {/* Notifications */}
                <section className="settings-section">
                    <div className="card settings-card">
                        <div className="card-header">
                            <h3 className="card-title">
                                <i className="fa-solid fa-bell" style={{ color: 'var(--primary)', marginRight: '8px' }} />
                                Email Notifications
                            </h3>
                        </div>
                        {smtpLoading ? (
                            <div className="settings-loading">
                                <i className="fa-solid fa-spinner fa-spin" />
                                Loading…
                            </div>
                        ) : (
                            <form onSubmit={handleSmtpSave} className="settings-form">
                                <div className="settings-form-row">
                                    <div className="settings-field">
                                        <label className="settings-label">SMTP Host</label>
                                        <input
                                            type="text"
                                            value={smtp.host}
                                            onChange={(e) => setSmtp((s) => ({ ...s, host: e.target.value }))}
                                            placeholder="smtp.example.com"
                                            required
                                        />
                                    </div>
                                    <div className="settings-field settings-field-sm">
                                        <label className="settings-label">Port</label>
                                        <input
                                            type="number"
                                            value={smtp.port}
                                            onChange={(e) => setSmtp((s) => ({ ...s, port: parseInt(e.target.value) || 587 }))}
                                            placeholder="587"
                                        />
                                    </div>
                                </div>
                                <div className="settings-form-row">
                                    <div className="settings-field">
                                        <label className="settings-label">Username</label>
                                        <input
                                            type="text"
                                            value={smtp.username ?? ''}
                                            onChange={(e) => setSmtp((s) => ({ ...s, username: e.target.value }))}
                                            placeholder="Optional"
                                        />
                                    </div>
                                    <div className="settings-field">
                                        <label className="settings-label">Password</label>
                                        <input
                                            type="password"
                                            value={smtp.password ?? ''}
                                            onChange={(e) => setSmtp((s) => ({ ...s, password: e.target.value }))}
                                            placeholder="Leave blank to keep"
                                        />
                                    </div>
                                </div>
                                <div className="settings-form-row">
                                    <div className="settings-field">
                                        <label className="settings-label">From name (optional)</label>
                                        <input
                                            type="text"
                                            value={smtp.from_name ?? ''}
                                            onChange={(e) => setSmtp((s) => ({ ...s, from_name: e.target.value }))}
                                            placeholder="DCS Services Monitoring"
                                        />
                                    </div>
                                    <div className="settings-field">
                                        <label className="settings-label">From address</label>
                                        <input
                                            type="email"
                                            value={smtp.from_email}
                                            onChange={(e) => setSmtp((s) => ({ ...s, from_email: e.target.value }))}
                                            placeholder="alerts@example.com"
                                            required
                                        />
                                    </div>
                                </div>
                                <div className="settings-form-row">
                                    <div className="settings-field">
                                        <label className="settings-label">To (comma-separated)</label>
                                        <input
                                            type="text"
                                            value={smtp.to_emails}
                                            onChange={(e) => setSmtp((s) => ({ ...s, to_emails: e.target.value }))}
                                            placeholder="admin@example.com"
                                            required
                                        />
                                    </div>
                                </div>
                                <div className="settings-form-actions">
                                    <label className="settings-check">
                                        <input
                                            type="checkbox"
                                            checked={smtp.use_tls}
                                            onChange={(e) => setSmtp((s) => ({ ...s, use_tls: e.target.checked }))}
                                        />
                                        TLS
                                    </label>
                                    <label className="settings-check">
                                        <input
                                            type="checkbox"
                                            checked={smtp.use_ssl}
                                            onChange={(e) => setSmtp((s) => ({ ...s, use_ssl: e.target.checked }))}
                                        />
                                        SSL
                                    </label>
                                    <div className="settings-buttons">
                                        <button
                                            type="button"
                                            onClick={handleSmtpTest}
                                            disabled={smtpTesting || !smtp.host || !smtp.from_email || !smtp.to_emails}
                                        >
                                            <i className={`fa-solid ${smtpTesting ? 'fa-spinner fa-spin' : 'fa-paper-plane'}`} />
                                            Send test email
                                        </button>
                                        <button
                                            type="submit"
                                            className="primary"
                                            disabled={smtpSaving || !smtp.host || !smtp.from_email || !smtp.to_emails}
                                        >
                                            <i className={`fa-solid ${smtpSaving ? 'fa-spinner fa-spin' : 'fa-save'}`} />
                                            Save
                                        </button>
                                    </div>
                                </div>
                            </form>
                        )}
                    </div>
                </section>

                {/* Data */}
                <section className="settings-section">
                    <div className="card settings-card">
                        <div className="card-header">
                            <h3 className="card-title">
                                <i className="fa-solid fa-database" style={{ color: 'var(--primary)', marginRight: '8px' }} />
                                Backup
                            </h3>
                            <button
                                className="primary"
                                onClick={handleBackup}
                                disabled={backupLoading}
                                style={{ padding: '6px 14px', fontSize: '12px' }}
                            >
                                <i className={`fa-solid ${backupLoading ? 'fa-spinner fa-spin' : 'fa-download'}`} />
                                Download
                            </button>
                        </div>
                        <p className="settings-desc">Full snapshot of nodes, services, and outage history.</p>
                    </div>

                    <div className={`card settings-card ${restoring ? 'settings-card-busy' : ''}`}>
                        <div className="card-header">
                            <h3 className="card-title">
                                <i className="fa-solid fa-file-import" style={{ color: 'var(--secondary)', marginRight: '8px' }} />
                                Restore
                            </h3>
                        </div>
                        <p className="settings-desc">Upload a .db file to replace current data.</p>
                        <div className="settings-upload-wrap">
                            <input
                                type="file"
                                accept=".db"
                                onChange={handleRestore}
                                disabled={restoring}
                                className="settings-file-input"
                            />
                            {restoring && (
                                <div className="settings-upload-overlay">
                                    <i className="fa-solid fa-spinner fa-spin" />
                                </div>
                            )}
                        </div>
                        <div className="settings-warning">
                            <i className="fa-solid fa-triangle-exclamation" />
                            Overwrites all data. Backup first.
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
}
