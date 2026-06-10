import React from 'react';
import "../styles/globals.css";
import type { Metadata } from 'next';
import ClientLayout from '../components/ClientLayout';
import AuthProvider from '../components/AuthProvider';

export const metadata: Metadata = {
    title: 'Eureka Services',
    description: 'Monitor your Eureka registry nodes and services.',
};

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="en">
            <head>
                <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" />
            </head>
            <body>
                <AuthProvider>
                    <ClientLayout>
                        {children}
                    </ClientLayout>
                </AuthProvider>
            </body>

        </html>
    );
}
