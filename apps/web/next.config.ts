const nextConfig = {
  transpilePackages: ["@repo/ui"],
  turbopack: {
    resolveAlias: {
      "@/lib/utils": "../../packages/ui/src/lib/utils",
    },
  },
}

export default nextConfig