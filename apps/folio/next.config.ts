import type { NextConfig } from "next";
import path from "path";

const STRATEGY_API_URL = process.env.STRATEGY_API_URL ?? "http://localhost:8000";

const nextConfig: NextConfig = {
  transpilePackages: ["@folio/db"],
  turbopack: {
    root: path.resolve(__dirname, "../.."),
  },
  async rewrites() {
    return {
      fallback: [
        {
          source: "/api/strategy/:path*",
          destination: `${STRATEGY_API_URL}/:path*`,
        },
      ],
    };
  },
  async redirects() {
    return [
      // Folio UI routes — moved under /folio/*
      { source: "/accounts", destination: "/folio/accounts", permanent: true },
      { source: "/accounts/:path*", destination: "/folio/accounts/:path*", permanent: true },
      { source: "/investments", destination: "/folio/investments", permanent: true },
      { source: "/investments/:path*", destination: "/folio/investments/:path*", permanent: true },
      { source: "/upload", destination: "/folio/upload", permanent: true },
      { source: "/upload/:path*", destination: "/folio/upload/:path*", permanent: true },
      { source: "/settings", destination: "/folio/settings", permanent: true },
      { source: "/settings/:path*", destination: "/folio/settings/:path*", permanent: true },
      // Folio API routes — moved under /api/folio/*
      { source: "/api/accounts", destination: "/api/folio/accounts", permanent: true },
      { source: "/api/accounts/:path*", destination: "/api/folio/accounts/:path*", permanent: true },
      { source: "/api/activity", destination: "/api/folio/activity", permanent: true },
      { source: "/api/activity/:path*", destination: "/api/folio/activity/:path*", permanent: true },
      { source: "/api/holdings", destination: "/api/folio/holdings", permanent: true },
      { source: "/api/holdings/:path*", destination: "/api/folio/holdings/:path*", permanent: true },
      { source: "/api/platforms", destination: "/api/folio/platforms", permanent: true },
      { source: "/api/platforms/:path*", destination: "/api/folio/platforms/:path*", permanent: true },
      { source: "/api/prices", destination: "/api/folio/prices", permanent: true },
      { source: "/api/prices/:path*", destination: "/api/folio/prices/:path*", permanent: true },
      { source: "/api/scan", destination: "/api/folio/scan", permanent: true },
      { source: "/api/scan/:path*", destination: "/api/folio/scan/:path*", permanent: true },
      { source: "/api/settings", destination: "/api/folio/settings", permanent: true },
      { source: "/api/settings/:path*", destination: "/api/folio/settings/:path*", permanent: true },
      { source: "/api/transactions", destination: "/api/folio/transactions", permanent: true },
      { source: "/api/transactions/:path*", destination: "/api/folio/transactions/:path*", permanent: true },
      { source: "/api/widgets", destination: "/api/folio/widgets", permanent: true },
      { source: "/api/widgets/:path*", destination: "/api/folio/widgets/:path*", permanent: true },
      // Strategy redesign — old routes move under /strategy/order-flow/*
      { source: "/strategy/backtest", destination: "/strategy/order-flow/backtest", permanent: true },
      { source: "/strategy/backtest/:id", destination: "/strategy/order-flow/backtest/:id", permanent: true },
      // symbol routes: only uppercase [A-Z0-9]+ segments, and NOT the reserved names
      { source: "/strategy/:symbol((?!order-flow$|backtest$|backtest/.*$)[A-Z0-9]+)", destination: "/strategy/order-flow/chart/:symbol", permanent: true },
    ];
  },
};

export default nextConfig;
