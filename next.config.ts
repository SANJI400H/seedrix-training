import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  // Self-contained server build for the Docker image (deploy/aws).
  output: "standalone",
  // teacher documents and workbooks are sent through server actions
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  images: {
    formats: ["image/avif", "image/webp"],
  },
};

export default withNextIntl(nextConfig);
