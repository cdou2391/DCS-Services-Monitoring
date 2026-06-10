"use client";

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { loginAPI } from '../../lib/api';

export default function LoginPage() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const router = useRouter();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            const data = await loginAPI(username, password);
            localStorage.setItem("token", data.access_token);
            // We use standard redirect to force AuthProvider to re-mount/re-evaluate
            window.location.href = '/';
        } catch (err: any) {
            setError(err.message || 'Login failed. Please check your credentials.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="login-container">
            <style dangerouslySetInnerHTML={{__html: `
                .login-container {
                    display: flex;
                    justify-content: center;
                    align-items: center;
                    min-height: 100vh;
                    background: linear-gradient(135deg, #fdfbfb 0%, #ebedee 100%);
                    font-family: 'Inter', system-ui, sans-serif;
                }
                .login-card {
                    width: 100%;
                    max-width: 420px;
                    background: #ffffff;
                    padding: 48px 40px;
                    border-radius: 16px;
                    box-shadow: 0 20px 40px rgba(0, 0, 0, 0.04), 0 1px 3px rgba(0, 0, 0, 0.02);
                    border: 1px solid rgba(255, 255, 255, 0.5);
                    transform: translateY(0);
                    animation: slideUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
                }
                @keyframes slideUp {
                    0% { opacity: 0; transform: translateY(20px); }
                    100% { opacity: 1; transform: translateY(0); }
                }
                .login-icon-box {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    width: 56px;
                    height: 56px;
                    border-radius: 14px;
                    background: linear-gradient(135deg, rgba(79, 70, 229, 0.1) 0%, rgba(79, 70, 229, 0.05) 100%);
                    margin-bottom: 24px;
                    box-shadow: inset 0 0 0 1px rgba(79, 70, 229, 0.1);
                }
                .login-icon-box i {
                    color: #4f46e5;
                    font-size: 24px;
                }
                .login-title {
                    font-size: 24px;
                    font-weight: 700;
                    color: #111827;
                    margin: 0 0 8px 0;
                    letter-spacing: -0.02em;
                }
                .login-subtitle {
                    color: #6b7280;
                    font-size: 14px;
                    margin: 0;
                    line-height: 1.5;
                }
                .form-group {
                    margin-bottom: 20px;
                    text-align: left;
                }
                .form-label {
                    display: block;
                    font-size: 12px;
                    font-weight: 600;
                    color: #4b5563;
                    margin-bottom: 8px;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                }
                .form-input {
                    width: 100%;
                    padding: 12px 16px;
                    background-color: #f9fafb;
                    border: 1px solid #e5e7eb;
                    border-radius: 10px;
                    font-size: 15px;
                    color: #111827;
                    transition: all 0.2s ease;
                }
                .form-input:focus {
                    outline: none;
                    background-color: #ffffff;
                    border-color: #4f46e5;
                    box-shadow: 0 0 0 4px rgba(79, 70, 229, 0.1);
                }
                .form-input:disabled {
                    background-color: #f3f4f6;
                    color: #9ca3af;
                    cursor: not-allowed;
                }
                .login-button {
                    width: 100%;
                    padding: 14px;
                    margin-top: 8px;
                    background: #4f46e5;
                    color: #ffffff;
                    border: none;
                    border-radius: 10px;
                    font-size: 15px;
                    font-weight: 600;
                    cursor: pointer;
                    transition: all 0.2s ease;
                    box-shadow: 0 4px 12px rgba(79, 70, 229, 0.25);
                    display: flex;
                    justify-content: center;
                    align-items: center;
                    gap: 8px;
                }
                .login-button:hover:not(:disabled) {
                    background: #4338ca;
                    box-shadow: 0 6px 16px rgba(79, 70, 229, 0.3);
                    transform: translateY(-1px);
                }
                .login-button:active:not(:disabled) {
                    transform: translateY(1px);
                    box-shadow: 0 2px 8px rgba(79, 70, 229, 0.2);
                }
                .login-button:disabled {
                    background: #a5b4fc;
                    box-shadow: none;
                    cursor: not-allowed;
                }
                .error-message {
                    display: flex;
                    align-items: flex-start;
                    gap: 10px;
                    padding: 12px 16px;
                    background-color: #fef2f2;
                    border: 1px solid #fee2e2;
                    border-radius: 10px;
                    color: #b91c1c;
                    font-size: 13px;
                    font-weight: 500;
                    margin-bottom: 24px;
                    animation: shake 0.4s ease-in-out;
                }
                @keyframes shake {
                    0%, 100% { transform: translateX(0); }
                    25% { transform: translateX(-4px); }
                    75% { transform: translateX(4px); }
                }
            `}} />
            
            <div className="login-card">
                <div style={{ textAlign: 'center', marginBottom: '32px' }}>
                    <div className="login-icon-box">
                        <i className="fa-solid fa-satellite-dish"></i>
                    </div>
                    <h1 className="login-title">Welcome Back</h1>
                    <p className="login-subtitle">Sign in to your administration dashboard.</p>
                </div>

                {error && (
                    <div className="error-message">
                        <i className="fa-solid fa-circle-exclamation" style={{ marginTop: '2px' }}></i>
                        <div>{error}</div>
                    </div>
                )}

                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label className="form-label" htmlFor="username">Username</label>
                        <input 
                            id="username"
                            className="form-input"
                            type="text" 
                            name="username"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            placeholder="Domain account or admin"
                            required
                            disabled={loading}
                        />
                    </div>
                    
                    <div className="form-group" style={{ marginBottom: '28px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                            <label className="form-label" htmlFor="password" style={{ marginBottom: 0 }}>Password</label>
                        </div>
                        <input 
                            id="password"
                            className="form-input"
                            type="password" 
                            name="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                            required
                            disabled={loading}
                        />
                    </div>

                    <button 
                        type="submit" 
                        className="login-button" 
                        disabled={loading}
                    >
                        {loading ? (
                            <>
                                <i className="fa-solid fa-circle-notch fa-spin"></i>
                                Authenticating...
                            </>
                        ) : (
                            'Sign in securely'
                        )}
                    </button>
                </form>
            </div>
        </div>
    );
}
