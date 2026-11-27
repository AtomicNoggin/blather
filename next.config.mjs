/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // The linked GrapesJS forks live outside the Turbopack project root.
    turbopackAdditionalRoots: {
      grapesjsMjml: {
        path: '../grapesjs-mjml',
      },
      grapesjsProsemirror: {
        path: '../grapesjs-prosemirror',
      },
    },
  },
};

export default nextConfig;
