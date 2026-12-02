import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/dashboard", "/print", "/api", "/q/", "/r/", "/auth"] },
    sitemap: `${getSiteUrl()}/sitemap.xml`,
  };
}
