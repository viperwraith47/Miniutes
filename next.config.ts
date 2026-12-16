import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server output, packaged inside the Electron app.
  output: "standalone",
  serverExternalPackages: ["better-sqlite3"],
  outputFileTracingRoot: process.cwd(),
};

export default nextConfig;