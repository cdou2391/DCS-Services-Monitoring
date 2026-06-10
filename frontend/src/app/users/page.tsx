"use client";

import React, { useState, useEffect } from 'react';
import { getUsers, createUser, deactivateUser, fetchLdapUser, type UserResponse, type UserCreate } from '@/lib/api';
import { useAuth } from '@/components/AuthProvider';

export default function UsersPage() {
    const { user } = useAuth();
    const [users, setUsers] = useState<UserResponse[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Modal state
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalSubmitting, setModalSubmitting] = useState(false);
    const [fetchingLdap, setFetchingLdap] = useState(false);
    const [modalError, setModalError] = useState<string | null>(null);

    // Form state
    const [username, setUsername] = useState('');
    const [fullname, setFullname] = useState('');
    const [email, setEmail] = useState('');
    const [role, setRole] = useState('user');

    const handleFetchLdap = async () => {
        if (!username) {
            setModalError('Please enter a username first');
            return;
        }
        setFetchingLdap(true);
        setModalError(null);
        try {
            const info = await fetchLdapUser(username);
            if (info.fullname) setFullname(info.fullname);
            if (info.email) setEmail(info.email);
        } catch (err: any) {
            setModalError(err.message || 'Failed to fetch LDAP user info');
        } finally {
            setFetchingLdap(false);
        }
    };

    const fetchUsers = async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await getUsers();
            setUsers(data);
        } catch (err: any) {
            setError(err.message || 'Failed to fetch users');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (user && user.role === 'admin') {
            fetchUsers();
        }
    }, [user]);

    const handleCreateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        setModalError(null);
        setModalSubmitting(true);

        try {
            const newUser: UserCreate = {
                username,
                fullname,
                email: email || null,
                role
            };
            await createUser(newUser);
            setIsModalOpen(false);
            // Reset form
            setUsername('');
            setFullname('');
            setEmail('');
            setRole('user');
            // Refresh table
            fetchUsers();
        } catch (err: any) {
            setModalError(err.message || 'Failed to create user');
        } finally {
            setModalSubmitting(false);
        }
    };

    const handleDeactivate = async (id: number, usernameToDeact: string) => {
        if (!confirm(`Are you sure you want to deactivate ${usernameToDeact}? They will no longer be able to sign in.`)) return;

        try {
            await deactivateUser(id);
            fetchUsers();
        } catch (err: any) {
            alert(err.message || 'Failed to deactivate user');
        }
    };

    if (user && user.role !== 'admin') {
        return (
            <div className="card" style={{ marginTop: '20px', padding: '32px', textAlign: 'center' }}>
                <i className="fa-solid fa-lock" style={{ fontSize: '32px', color: 'var(--status-down)', marginBottom: '16px' }}></i>
                <h2>Access Denied</h2>
                <p style={{ color: 'var(--text-muted)' }}>You must be an administrator to view this page.</p>
            </div>
        );
    }

    return (
        <div className="settings-root">
            <header className="page-header">
                <div className="header-top">
                    <div>
                        <h1 className="header-title">
                            <i className="fa-solid fa-users" style={{ color: 'var(--primary)' }} />
                            User Management
                        </h1>
                        <span className="last-refresh">Manage dashboard administrators and operators</span>
                    </div>
                    <div className="header-actions">
                        <button className="primary" onClick={() => setIsModalOpen(true)}>
                            <i className="fa-solid fa-user-plus"></i> Add User
                        </button>
                        <button onClick={fetchUsers} disabled={loading}>
                            <i className={`fa-solid fa-rotate-right ${loading ? 'fa-spin' : ''}`}></i>
                        </button>
                    </div>
                </div>
            </header>

            {error && (
                <div className="settings-message error">
                    <i className="fa-solid fa-circle-exclamation"></i>
                    {error}
                </div>
            )}

            <div className="card">
                {loading && users.length === 0 ? (
                    <div className="settings-loading">
                        <i className="fa-solid fa-spinner fa-spin"></i> Loading users...
                    </div>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                            <thead>
                                <tr>
                                    <th style={{ textAlign: 'left', padding: '12px', borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: '12px', textTransform: 'uppercase' }}>Username</th>
                                    <th style={{ textAlign: 'left', padding: '12px', borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: '12px', textTransform: 'uppercase' }}>Full Name</th>
                                    <th style={{ textAlign: 'left', padding: '12px', borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: '12px', textTransform: 'uppercase' }}>Email</th>
                                    <th style={{ textAlign: 'left', padding: '12px', borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: '12px', textTransform: 'uppercase' }}>Role</th>
                                    <th style={{ textAlign: 'left', padding: '12px', borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: '12px', textTransform: 'uppercase' }}>Status</th>
                                    <th style={{ textAlign: 'right', padding: '12px', borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: '12px', textTransform: 'uppercase' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {users.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
                                            No users found.
                                        </td>
                                    </tr>
                                ) : (
                                    users.map(u => (
                                        <tr key={u.id} style={{ borderBottom: '1px solid var(--bg-surface-hover)' }}>
                                            <td style={{ padding: '12px', fontWeight: 600 }}>{u.username}</td>
                                            <td style={{ padding: '12px' }}>{u.fullname}</td>
                                            <td style={{ padding: '12px', color: 'var(--text-muted)' }}>{u.email || '—'}</td>
                                            <td style={{ padding: '12px' }}>
                                                <span className="badge" style={{ backgroundColor: u.role === 'admin' ? 'rgba(79, 70, 229, 0.1)' : 'var(--bg-surface-hover)', color: u.role === 'admin' ? 'var(--primary)' : 'var(--text-muted)', borderColor: u.role === 'admin' ? 'rgba(79, 70, 229, 0.2)' : 'var(--border-color)' }}>
                                                    {u.role}
                                                </span>
                                            </td>
                                            <td style={{ padding: '12px' }}>
                                                {u.is_active ? (
                                                    <span className="badge up">Active</span>
                                                ) : (
                                                    <span className="badge down">Deactivated</span>
                                                )}
                                            </td>
                                            <td style={{ padding: '12px', textAlign: 'right' }}>
                                                {u.is_active && u.username !== user?.username && (
                                                    <button 
                                                        onClick={() => handleDeactivate(u.id, u.username)}
                                                        className="danger" 
                                                        style={{ padding: '4px 10px', fontSize: '11px', background: 'transparent' }}
                                                    >
                                                        Deactivate
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* CREATE USER MODAL */}
            {isModalOpen && (
                <div className="modal-overlay">
                    <div className="modal-content" style={{ maxWidth: '500px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px' }}>
                            <h2 style={{ fontSize: '16px', margin: 0 }}>Add New User</h2>
                            <button 
                                onClick={() => setIsModalOpen(false)} 
                                style={{ background: 'transparent', border: 'none', padding: '4px', color: 'var(--text-muted)', cursor: 'pointer' }}
                            >
                                <i className="fa-solid fa-xmark" style={{ fontSize: '16px' }}></i>
                            </button>
                        </div>

                        {modalError && (
                            <div className="settings-message error" style={{ padding: '10px' }}>
                                <i className="fa-solid fa-circle-exclamation"></i>
                                {modalError}
                            </div>
                        )}

                        <form onSubmit={handleCreateUser} className="settings-form">
                            <div className="settings-field">
                                <label className="settings-label">LDAP Username *</label>
                                <div style={{ display: 'flex', gap: '8px' }}>
                                    <input 
                                        type="text" 
                                        value={username} 
                                        onChange={(e) => setUsername(e.target.value)} 
                                        placeholder="e.g. jdoe" 
                                        required 
                                        style={{ flex: 1 }}
                                    />
                                    <button 
                                        type="button" 
                                        onClick={handleFetchLdap} 
                                        disabled={fetchingLdap || !username}
                                        style={{ whiteSpace: 'nowrap' }}
                                    >
                                        {fetchingLdap ? <i className="fa-solid fa-spinner fa-spin"></i> : <i className="fa-solid fa-magnifying-glass"></i>} Fetch
                                    </button>
                                </div>
                                <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>This must match their Active Directory login.</span>
                            </div>

                            <div className="settings-field">
                                <label className="settings-label">Full Name *</label>
                                <input 
                                    type="text" 
                                    value={fullname} 
                                    onChange={(e) => setFullname(e.target.value)} 
                                    placeholder="e.g. John Doe" 
                                    required 
                                />
                            </div>

                            <div className="settings-field">
                                <label className="settings-label">Email Address</label>
                                <input 
                                    type="email" 
                                    value={email} 
                                    onChange={(e) => setEmail(e.target.value)} 
                                    placeholder="jdoe@example.com" 
                                />
                            </div>

                            <div className="settings-field">
                                <label className="settings-label">System Role *</label>
                                <select value={role} onChange={(e) => setRole(e.target.value)} required style={{ padding: '8px 12px' }}>
                                    <option value="user">Operator (Read-Only)</option>
                                    <option value="admin">Administrator</option>
                                </select>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px', paddingTop: '16px', borderTop: '1px solid var(--border-color)' }}>
                                <button type="button" onClick={() => setIsModalOpen(false)}>Cancel</button>
                                <button type="submit" className="primary" disabled={modalSubmitting}>
                                    {modalSubmitting ? <span style={{ display: 'flex', gap: '6px', alignItems: 'center' }}><i className="fa-solid fa-spinner fa-spin"></i> Saving...</span> : 'Create User'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
