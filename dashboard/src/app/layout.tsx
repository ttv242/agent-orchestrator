import React from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { StoreProvider } from "@/store/StoreProvider";
import { QueryProvider } from "@/components/query-provider";
import { ThemeProvider } from "@/components/theme-provider";
import { I18nProvider } from "@/components/i18n-provider";
import { DraggableHomeMenu } from "@/components/draggable-home-menu";
import { DEFAULT_LOCALE } from "@/i18n/config";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const rawSiteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.SITE_URL ||
  "http://127.0.0.1:3001";
const siteUrl = rawSiteUrl.replace(/\/+$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Agent Orchestrator Console",
    template: "%s | Agent Orchestrator Console",
  },
  description:
    "Operator control plane for Agent Orchestrator: monitor workflows, LLM routing, telemetry, and multi-layer project diagnostics.",
  openGraph: {
    title: "Agent Orchestrator Console",
    description:
      "Operator control plane for Agent Orchestrator: monitor workflows, LLM routing, telemetry, and multi-layer project diagnostics.",
    url: "/",
    siteName: "Agent Orchestrator Console",
    type: "website",
    locale: DEFAULT_LOCALE === "vi" ? "vi_VN" : "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "Agent Orchestrator Console",
    description:
      "Operator control plane for Agent Orchestrator: monitor workflows, LLM routing, telemetry, and multi-layer project diagnostics.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang={DEFAULT_LOCALE} suppressHydrationWarning className="dark">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-zinc-950 text-zinc-100`}
      >
        <StoreProvider>
          <QueryProvider>
            <ThemeProvider>
              <I18nProvider initialLocale={DEFAULT_LOCALE}>
                {children}
                <DraggableHomeMenu />
                <Toaster
                  theme="dark"
                  position="bottom-center"
                  expand={false}
                  visibleToasts={3}
                  closeButton
                  toastOptions={{
                    className:
                      "max-w-[360px] !rounded-xl !border !border-zinc-800 !bg-zinc-950/95 !text-zinc-100 !py-2.5 !px-3.5 text-xs font-mono shadow-2xl backdrop-blur-md",
                  }}
                />
              </I18nProvider>
            </ThemeProvider>
          </QueryProvider>
        </StoreProvider>
      </body>
    </html>
  );
}
