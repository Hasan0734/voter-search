import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Default: normal Next.js server build (Vercel / Node hosting).
  // For a fully static export (Netlify / Cloudflare Pages / GitHub Pages),
  // uncomment the next line — see README "Static export" section for limits.
  // output: "export",
  webpack: (config) => {
    // pdfjs-dist optionally references `canvas` in Node; we only use it
    // client-side as a fallback parser, so stub it out.
    config.resolve.alias = { ...config.resolve.alias, canvas: false };
    return config;
  },
};

export default nextConfig;
