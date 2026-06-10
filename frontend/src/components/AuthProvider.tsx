"use client";

import React, { createContext, useContext, useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { getMeAPI } from '../lib/api';

interface User {
    username: string;
    fullname: string | null;
    email: string | null;
    role: string;
}

interface AuthContextType {
    user: User | null;
    loading: boolean;
    logout: () => void;
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    loading: true,
    logout: () => {},
});

export const useAuth = () => useContext(AuthContext);

export default function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const router = useRouter();
    const pathname = usePathname();

    useEffect(() => {
        const initAuth = async () => {
            const token = localStorage.getItem("token");
            if (!token) {
                if (pathname !== '/login') {
                    router.push('/login');
                }
                setLoading(false);
                return;
            }

            try {
                const userData = await getMeAPI();
                setUser({
                    username: userData.username,
                    fullname: userData.fullname,
                    email: userData.email,
                    role: userData.role
                });
                
                if (pathname === '/login') {
                    router.push('/');
                }
            } catch (error) {
                // getMeAPI will trigger 401 redirect through fetchWithAuth if invalid
                setUser(null);
            } finally {
                setLoading(false);
            }
        };

        initAuth();
    }, [pathname, router]);

    const logout = () => {
        localStorage.removeItem("token");
        setUser(null);
        router.push('/login');
    };

    if (loading) {
        return (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', backgroundColor: 'var(--bg-main)' }}>
                <div style={{ color: 'var(--text-muted)' }}>Loading...</div>
            </div>
        );
    }

    return (
        <AuthContext.Provider value={{ user, loading, logout }}>
            {children}
        </AuthContext.Provider>
    );
}
