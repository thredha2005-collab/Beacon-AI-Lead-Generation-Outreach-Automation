import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@xenova/transformers", "sharp"],
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false
      };
    }

    if (config.watchOptions) {
      const currentIgnored = config.watchOptions.ignored;
      let newIgnored: any;
      
      if (currentIgnored instanceof RegExp) {
        newIgnored = new RegExp(`${currentIgnored.source}|supabase-db-mock\\.json`);
      } else if (typeof currentIgnored === 'string') {
        newIgnored = [currentIgnored, '**/supabase-db-mock.json'];
      } else if (Array.isArray(currentIgnored)) {
        newIgnored = [...currentIgnored, '**/supabase-db-mock.json'];
      } else {
        newIgnored = '**/supabase-db-mock.json';
      }

      config.watchOptions = {
        ...config.watchOptions,
        ignored: newIgnored
      };
    }

    return config;
  }
};

export default nextConfig;
