/** @type {import('next').NextConfig} */
const nextConfig = {
 reactStrictMode: true,
 experimental: {
 // The local grapesjs-mjml subproject lives at../grapesjs-mjml, outside
 // the Turbopack project root. Register it as an additional root so
 // Turbopack crosses the packages/grapesjs-mjml symlink to its target.
 turbopackAdditionalRoots: {
 grapesjsMjml: {
 path: '../grapesjs-mjml',
 },
 },
 },
};

export default nextConfig;
