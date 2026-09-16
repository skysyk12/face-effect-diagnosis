import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Native modules must stay external so Next's bundler doesn't try to pack them.
  serverExternalPackages: ["better-sqlite3", "sharp"],
};

export default nextConfig;
