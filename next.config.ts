import type { NextConfig } from "next";

const config: NextConfig = {
  turbopack: { root: process.cwd() },
  devIndicators: false,
  async redirects() {
    return [
      {
        source: "/music/:path*",
        destination: "/collection/:path*",
        permanent: true,
      },
    ];
  },
  outputFileTracingIncludes: {
    "/admin/reader": [
      "./node_modules/zxing-wasm/dist/reader/zxing_reader.wasm",
    ],
  },
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
};

export default config;
