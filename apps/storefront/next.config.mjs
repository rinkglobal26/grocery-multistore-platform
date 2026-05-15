/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@groceryos/ui', '@groceryos/types', '@groceryos/modules'],
  experimental: { typedRoutes: false },
};
export default nextConfig;
