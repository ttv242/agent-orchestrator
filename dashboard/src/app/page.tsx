import type { Metadata } from "next";
import { HomeOrchestrator } from "@/components/home-orchestrator";

const rawSiteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.SITE_URL ||
  "http://127.0.0.1:3001";
const siteUrl = rawSiteUrl.replace(/\/+$/, "");

const pageTitle = "Agent Orchestrator — Multi-Agent & LLM Control Plane";
const pageDescription =
  "Explore Agent Orchestrator architecture, real-time orchestration workflows, and operator access.";

export const metadata: Metadata = {
  title: pageTitle,
  description: pageDescription,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: pageTitle,
    description: pageDescription,
    url: "/",
    type: "website",
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#website`,
      name: "Agent Orchestrator Console",
      url: `${siteUrl}/`,
      description: pageDescription,
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${siteUrl}/#software`,
      name: "Agent Orchestrator",
      applicationCategory: "DeveloperApplication",
      operatingSystem: "Web",
      url: `${siteUrl}/`,
      description: pageDescription,
    },
  ],
};

const serializedJsonLd = JSON.stringify(jsonLd).replace(/</g, "\\u003c");

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializedJsonLd }}
      />
      <HomeOrchestrator />
    </>
  );
}
