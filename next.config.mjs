/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Emit <title>/<meta> in <head> for every client (crawlers, link unfurlers, Lighthouse).
  htmlLimitedBots: /.*/,
  images: { remotePatterns: [{ protocol: "https", hostname: "coin-images.coingecko.com" }, { protocol: "https", hostname: "assets.coingecko.com" }] },
};
export default nextConfig;
