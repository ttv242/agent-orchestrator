import type { Metadata } from "next";
import { HomeOrchestrator } from "@/components/home-orchestrator";

export const metadata: Metadata = {
  title: "Agent Orchestrator — Multi-Agent & LLM Control Plane",
  description:
    "Explore Agent Orchestrator architecture, real-time orchestration workflows, and operator access.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Agent Orchestrator — Multi-Agent & LLM Control Plane",
    description:
      "Explore Agent Orchestrator architecture, real-time orchestration workflows, and operator access.",
    url: "/",
    type: "website",
  },
};

export default function HomePage() {
  return <HomeOrchestrator />;
}
