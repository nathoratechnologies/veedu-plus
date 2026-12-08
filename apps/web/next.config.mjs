/** @type {import('next').NextConfig} */
const preview = process.env.STATIC_PREVIEW === '1';

const nextConfig = {
  transpilePackages: ['@veedu/shared'],
  // STATIC_PREVIEW=1 builds a plain static copy (no server) for quick preview links.
  ...(preview ? { output: 'export', assetPrefix: '.', images: { unoptimized: true } } : {}),
};
export default nextConfig;
