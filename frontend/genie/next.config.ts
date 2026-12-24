import type { NextConfig } from "next";

const apiUrl = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

const agentUrl = (process.env.NEXT_PUBLIC_AGENT_URL || "http://127.0.0.1:8002").replace(/\/$/, "");

const nextConfig: NextConfig = {
  async rewrites() {
    const api = ["/auth/login", "/cart", "/cart/items/:id", "/cart/coupon"].map((path) => ({
      source: `/api/twiggy${path}`,
      destination: `${apiUrl}${path}`,
    }));
    return [...api, { source: "/agent/chat", destination: `${agentUrl}/chat` }];
  },
};

export default nextConfig;
