import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // sharp is used by the /media/* route handlers at request time.
  serverExternalPackages: ["sharp"],
  // The world is a plain three.js engine loaded as a separate chunk; nothing
  // here needs the image optimizer, so remote patterns stay empty on purpose.
  images: { formats: ["image/avif", "image/webp"] },
  async headers() {
    return [
      {
        // Content-hashed outputs of the asset pipeline: cache forever.
        source: "/(photos|models|basis|audio)/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
    ];
  },
};

export default nextConfig;
