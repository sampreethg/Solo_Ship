import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/seo";

const PUBLIC_ALLOW = ["/", "/welcome", "/login", "/llms.txt", "/llms-full.txt"];
const PRIVATE_DISALLOW = ["/api/", "/settings", "/rooms/join/"];

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();
  const host = siteUrl.replace(/^https?:\/\//i, "");

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: PRIVATE_DISALLOW,
      },
      // Traditional & privacy search engines
      {
        userAgent: [
          "Googlebot",
          "Google-Extended",
          "Bingbot",
          "msnbot",
          "Slurp",
          "DuckDuckBot",
          "DuckAssistBot",
          "Baiduspider",
          "YandexBot",
          "Bravebot",
          "MojeekBot",
          "Applebot",
        ],
        allow: PUBLIC_ALLOW,
        disallow: PRIVATE_DISALLOW,
      },
      // AI search & answer engines (ChatGPT, Perplexity, Claude)
      {
        userAgent: [
          "OAI-SearchBot",
          "GPTBot",
          "ChatGPT-User",
          "PerplexityBot",
          "Perplexity-User",
          "ClaudeBot",
          "Claude-SearchBot",
          "Claude-User",
        ],
        allow: PUBLIC_ALLOW,
        disallow: PRIVATE_DISALLOW,
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host,
  };
}
