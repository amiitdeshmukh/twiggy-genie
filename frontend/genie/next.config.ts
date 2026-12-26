import type { NextConfig } from "next";

const apiUrl = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

const agentUrl = (process.env.NEXT_PUBLIC_AGENT_URL || "http://127.0.0.1:8002").replace(/\/$/, "");

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: "/api/twiggy/auth/login", destination: `${apiUrl}/auth/login` },
      { source: "/api/twiggy/auth/signup", destination: `${apiUrl}/auth/signup` },
      { source: "/api/twiggy/auth/connections", destination: `${apiUrl}/auth/connections` },
      { source: "/api/twiggy/auth/connections/:id", destination: `${apiUrl}/auth/connections/:id` },
      { source: "/agent/health", destination: `${agentUrl}/health` },
      { source: "/agent/chat", destination: `${agentUrl}/chat` },
    ];
  },
};

export default nextConfig;
