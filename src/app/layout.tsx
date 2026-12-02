import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "FlagForge | Feature Flag & Progressive Rollout Console",
    template: "%s | FlagForge",
  },
  description:
    "Multi-tenant feature flag, deterministic rollout, and tamper-evident SHA-256 audit platform built on Next.js 16.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <head>
        <meta name="color-scheme" content="dark" />
      </head>
      <body className="min-h-full flex flex-col bg-black text-zinc-50 selection:bg-blue-500/30 selection:text-blue-100">
        {children}
        <Toaster
          theme="dark"
          position="bottom-right"
          toastOptions={{
            className: "border border-zinc-800 bg-zinc-950 text-zinc-50",
          }}
        />
      </body>
    </html>
  );
}
