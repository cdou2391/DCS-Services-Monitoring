"use client";

import React, { useEffect, useState } from 'react';
import { EurekaNode, getNodes, createNode, updateNode, deleteNode } from '@/lib/api';

export default function NodesPage() {
    const [nodes, setNodes] = useState<EurekaNode[]>([]);
    const [name, setName] = useState('');
    const [url, setUrl] = useState('');
    const [location, setLocation] = useState<string>('');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [loading, setLoading] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    const loadNodes = async () => {
        setLoading(true);
        try {
            const data = await getNodes();
            setNodes(data);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadNodes();
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormError(null);
        try {
            const data = { name, url, location: location || null, is_enabled: true };
            if (editingId) {
                await updateNode(editingId, data);
                setEditingId(null);
            } else {
                await createNode(data);
            }
            setName('');
            setUrl('');
            setLocation('');
            loadNodes();
        } catch (err: any) {
            setFormError(err.message ?? "Failed to save node");
        }
    };

    const handleEdit = (node: EurekaNode) => {
        setName(node.name);
        setUrl(node.url);
        setLocation(node.location ?? '');
        setEditingId(node.id);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleDelete = async (id: number) => {
        if (!confirm("Are you sure you want to delete this node?")) return;
        try {
            await deleteNode(id);
            loadNodes();
        } catch (err) {
            console.error(err);
        }
    };

    const toggleEnabled = async (node: EurekaNode) => {
        try {
            await updateNode(node.id, { is_enabled: !node.is_enabled });
            loadNodes();
        } catch (err) {
            console.error(err);
        }
    };

    return (
        <div className="nodes-root">
            <header className="page-header" style={{ marginBottom: "32px", borderBottom: "1px solid var(--border-color)", paddingBottom: "16px" }}>
                <h1>Node Management</h1>
            </header>

            <div className="dashboard-layout">
                <main className="dashboard-main">
                    <div className="card">
                        <div className="card-header">
                            <h3 className="card-title">Configured Nodes</h3>
                            <button className="primary" onClick={loadNodes} disabled={loading} style={{ padding: "6px 12px", fontSize: "12px" }}>
                                <i className={`fa-solid fa-arrows-rotate ${loading ? 'fa-spin' : ''}`}></i>
                                Refresh
                            </button>
                        </div>

                        <div style={{ overflowX: "auto" }}>
                            <table>
                                <thead>
                                    <tr>
                                        <th>Name</th>
                                        <th>Location</th>
                                        <th>URL</th>
                                        <th>Status</th>
                                        <th style={{ textAlign: "right" }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {nodes.map(node => (
                                        <tr key={node.id}>
                                            <td style={{ fontWeight: "600" }}>{node.name}</td>
                                            <td>
                                                <span className={`badge ${node.location === 'PDC' ? 'up' : node.location === 'DR' ? 'degraded' : ''}`} style={{ opacity: node.location ? 1 : 0.6 }}>
                                                    {node.location ?? '—'}
                                                </span>
                                            </td>
                                            <td className="mono" style={{ fontSize: "13px", color: "var(--text-muted)" }}>{node.url}</td>
                                            <td>
                                                <span className={`badge ${node.is_enabled ? 'up' : 'down'}`}>
                                                    <i className={`fa-solid ${node.is_enabled ? 'fa-circle-check' : 'fa-circle-xmark'}`} style={{ marginRight: "6px" }}></i>
                                                    {node.is_enabled ? 'Active' : 'Disabled'}
                                                </span>
                                            </td>
                                            <td style={{ textAlign: "right" }}>
                                                <div className="flex-gap" style={{ justifyContent: "flex-end" }}>
                                                    <button onClick={() => toggleEnabled(node)} title={node.is_enabled ? 'Disable' : 'Enable'}>
                                                        <i className={`fa-solid ${node.is_enabled ? 'fa-toggle-on' : 'fa-toggle-off'}`} style={{ color: node.is_enabled ? 'var(--status-up)' : 'var(--text-muted)' }}></i>
                                                    </button>
                                                    <button onClick={() => handleEdit(node)} title="Edit Node">
                                                        <i className="fa-solid fa-pen-to-square"></i>
                                                    </button>
                                                    <button className="danger" onClick={() => handleDelete(node.id)} title="Delete Node">
                                                        <i className="fa-solid fa-trash"></i>
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                    {nodes.length === 0 && !loading && (
                                        <tr>
                                            <td colSpan={5} style={{ textAlign: "center", padding: "48px", color: "var(--text-muted)" }}>
                                                <i className="fa-solid fa-inbox" style={{ fontSize: "24px", display: "block", marginBottom: "12px" }}></i>
                                                No nodes configured yet.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </main>

                <aside className="dashboard-side">
                    <div className="card">
                        <div className="card-header">
                            <h3 className="card-title">{editingId ? 'Edit Node' : 'Register New Node'}</h3>
                        </div>

                        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "20px" }} onChange={() => setFormError(null)}>
                            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                <label style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>DisplayName</label>
                                <input
                                    type="text"
                                    value={name}
                                    onChange={e => setName(e.target.value)}
                                    placeholder="Production Cluster"
                                    required
                                    style={{ padding: "10px 12px" }}
                                />
                            </div>

                            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                <label style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>Location</label>
                                <select
                                    value={location}
                                    onChange={e => setLocation(e.target.value)}
                                    style={{ padding: "10px 12px" }}
                                >
                                    <option value="">— Select —</option>
                                    <option value="PDC">PDC</option>
                                    <option value="DR">DR</option>
                                </select>
                                <span style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                                    Primary Data Center (PDC) or Disaster Recovery (DR).
                                </span>
                            </div>

                            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                <label style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>Eureka Server URL</label>
                                <input
                                    type="url"
                                    value={url}
                                    onChange={e => setUrl(e.target.value)}
                                    placeholder="http://10.0.0.1:8761/eureka/"
                                    required
                                    style={{ padding: "10px 12px" }}
                                />
                                <span style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                                    Full URL including /eureka/ path if applicable.
                                </span>
                            </div>

                            {formError && (
                                <div className="settings-message error">
                                    <i className="fa-solid fa-circle-exclamation" />
                                    {formError}
                                </div>
                            )}

                            <div style={{ display: "flex", gap: "12px", marginTop: "8px" }}>
                                <button type="submit" className="primary" style={{ flex: 1 }}>
                                    <i className={`fa-solid ${editingId ? 'fa-save' : 'fa-plus'}`}></i>
                                    {editingId ? 'Save Changes' : 'Add Node'}
                                </button>
                                {editingId && (
                                    <button type="button" onClick={() => { setEditingId(null); setName(''); setUrl(''); setLocation(''); }} style={{ flex: 1 }}>
                                        Cancel
                                    </button>
                                )}
                            </div>
                        </form>
                    </div>

                    <div className="card" style={{ backgroundColor: "rgba(79, 70, 229, 0.02)", borderColor: "var(--primary-soft)" }}>
                        <h4 style={{ fontSize: "13px", color: "var(--primary)", marginBottom: "8px" }}>
                            <i className="fa-solid fa-circle-info" style={{ marginRight: "8px" }}></i>
                            Node Clustering
                        </h4>
                        <p style={{ fontSize: "12px", color: "var(--text-muted)", lineHeight: "1.6" }}>
                            Adding multiple nodes allows you to aggregate services from different Eureka registries into a single unified view.
                        </p>
                    </div>
                </aside>
            </div>
        </div>
    );
}
