import type { NextConfig } from "next";

const apiUrl = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

const nextConfig: NextConfig = {
  async rewrites() {
    return ["/auth/login", "/cart", "/cart/items/:id", "/cart/coupon"].map((path) => ({
      source: `/api/twiggy${path}`,
      destination: `${apiUrl}${path}`,
    }));
  },
};

export default nextConfig;
