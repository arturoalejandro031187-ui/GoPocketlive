import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Inter } from "next/font/google";
import "./globals.css";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Toaster } from "sonner";
import { TrafficTracker } from "@/components/analytics/TrafficTracker";

const inter = Inter({
    subsets: ["latin"],
    variable: "--font-inter",
    display: "swap",
});

export const viewport: Viewport = {
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
};

export const metadata: Metadata = {
    title: "GoPocket Live",
    description: "Transmisiones en vivo — la nueva forma de comercio en México",
    manifest: "/manifest.webmanifest",
    appleWebApp: {
        capable: true,
        title: "GoPocket Live",
        statusBarStyle: "black-translucent",
    },
    icons: {
        icon: '/icon.svg',
        shortcut: '/icon.svg',
        apple: '/icon.svg',
    },
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="es">
            <body className={`${inter.variable} font-sans antialiased bg-black overflow-hidden`}>
                {children}
                <Suspense fallback={null}>
                    <TrafficTracker />
                </Suspense>
                <Toaster position="top-center" expand={false} richColors />
                <Analytics />
                <SpeedInsights />
            </body>
        </html>
    );
}
