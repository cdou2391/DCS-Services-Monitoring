"use client";

import React, { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from './AuthProvider';

export const StatsContext = React.createContext({
    setStats: (stats: { totalServices: number, upServices: number, downServices: number, activeNodes: number }) => { },
});

export default function ClientLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const { user, logout } = useAuth();
    const [stats, setStats] = useState({ totalServices: 0, upServices: 0, downServices: 0, activeNodes: 0 });

    if (!user && pathname === '/login') {
        return <>{children}</>;
    }

    if (!user) {
        return null;
    }

    return (
        <StatsContext.Provider value={{ setStats }}>
            <div className="app-container">
                <aside className="sidebar">
                    <div style={{ padding: "0 8px", marginBottom: "24px" }}>
                        <h1 style={{ fontSize: "18px", fontWeight: "800", color: "#ffffff", display: "flex", alignItems: "center", gap: "10px" }}>
                            <i className="fa-solid fa-satellite-dish" style={{ color: "var(--sidebar-link-active)" }}></i>
                            Monitor
                        </h1>
                    </div>

                    <nav className="sidebar-nav">
                        <Link href="/" className={`sidebar-link ${pathname === '/' ? 'active' : ''}`}>
                            <i className="fa-solid fa-chart-line"></i>
                            Dashboard
                        </Link>
                        <Link href="/nodes" className={`sidebar-link ${pathname === '/nodes' ? 'active' : ''}`}>
                            <i className="fa-solid fa-server"></i>
                            Nodes
                        </Link>
                        <Link href="/outages" className={`sidebar-link ${pathname === '/outages' ? 'active' : ''}`}>
                            <i className="fa-solid fa-triangle-exclamation"></i>
                            Outages
                        </Link>
                        <Link href="/reports" className={`sidebar-link ${pathname === '/reports' ? 'active' : ''}`}>
                            <i className="fa-solid fa-file-excel"></i>
                            Reports
                        </Link>
                        <Link href="/settings" className={`sidebar-link ${pathname === '/settings' ? 'active' : ''}`}>
                            <i className="fa-solid fa-gears"></i>
                            Settings
                        </Link>
                        {user.role === 'admin' && (
                            <Link href="/users" className={`sidebar-link ${pathname === '/users' ? 'active' : ''}`}>
                                <i className="fa-solid fa-users"></i>
                                Users
                            </Link>
                        )}
                    </nav>

                    <div style={{ height: "1px", backgroundColor: "var(--sidebar-border)", margin: "12px 0" }}></div>

                    <div className="sidebar-stats">
                        <h2>Analytics</h2>

                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "10px", padding: "0 8px" }}>
                            <span style={{ color: "var(--sidebar-text-muted)", fontSize: "13px" }}>Services</span>
                            <span style={{ fontWeight: "600", fontSize: "13px" }}>{stats.totalServices}</span>
                        </div>

                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "10px", padding: "0 8px" }}>
                            <span style={{ color: "var(--sidebar-text-muted)", fontSize: "13px" }}>Healthy</span>
                            <span className="badge up">{stats.upServices}</span>
                        </div>

                        <div style={{ display: "flex", justifyContent: "space-between", padding: "0 8px" }}>
                            <span style={{ color: "var(--sidebar-text-muted)", fontSize: "13px" }}>Issues</span>
                            <span className={`badge ${stats.downServices > 0 ? 'down' : ''}`}>{stats.downServices}</span>
                        </div>
                    </div>

                    <div style={{ marginTop: "auto", padding: "12px", borderRadius: "var(--radius-md)", backgroundColor: "rgba(255,255,255,0.03)", border: "1px solid var(--sidebar-border)" }}>
                        <div style={{ fontSize: "11px", color: "var(--sidebar-text-muted)", marginBottom: "4px" }}>Active Nodes</div>
                        <div style={{ fontSize: "14px", fontWeight: "700" }}>{stats.activeNodes} Cluster Nodes</div>
                    </div>

                    <div style={{ marginTop: "12px", borderTop: "1px solid var(--sidebar-border)", paddingTop: "12px" }}>
                        <div style={{ fontSize: "11px", color: "var(--sidebar-text-muted)", marginBottom: "8px", padding: "0 4px" }}>Signed in as <strong>{user.username}</strong></div>
                        <button 
                            onClick={logout}
                            style={{ width: "100%", textAlign: "left", padding: "8px 12px", backgroundColor: "rgba(239, 68, 68, 0.05)", border: "1px solid rgba(239, 68, 68, 0.2)", color: "var(--status-down)", cursor: "pointer", display: "flex", gap: "8px", alignItems: "center", borderRadius: "var(--radius-md)", fontSize: "13px", fontWeight: "600" }}
                        >
                            <i className="fa-solid fa-arrow-right-from-bracket"></i>
                            Logout
                        </button>
                    </div>
                </aside>

                <main className="main-content">
                    {children}
                </main>
            </div>
        </StatsContext.Provider>
    );
}
