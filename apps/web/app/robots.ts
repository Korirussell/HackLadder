import type { MetadataRoute } from "next";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.hackladder.com";
const AI_CRAWLERS = [
  "GPTBot", "ChatGPT-User", "OAI-SearchBot", "ClaudeBot", "Claude-Web", "anthropic-ai", "CCBot",
  "Google-Extended", "Bytespider", "Amazonbot", "Applebot-Extended", "meta-externalagent",
  "FacebookBot", "PerplexityBot", "Diffbot", "cohere-ai", "Omgilibot", "ImagesiftBot", "Timpibot",
];
// SEO-tool crawlers: they bring no visitors, and walk every profile after each publish (§15 2026-11-18).
const SEO_CRAWLERS = [
  "AhrefsBot", "SemrushBot", "MJ12bot", "DotBot", "BLEXBot", "DataForSeoBot", "Barkrowler",
  "serpstatbot", "SeekportBot", "AwarioBot", "PetalBot", "MauiBot", "ZoominfoBot", "SEOkicks",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/admin", "/me", "/claim", "/sign-in", "/auth", "/api", "/corrections", "/search", "/add"] },
      // AI crawlers: no search traffic in return, and every page they fetch is a regeneration (§15 2026-10-23).
      { userAgent: AI_CRAWLERS, disallow: "/" },
      { userAgent: SEO_CRAWLERS, disallow: "/" },
    ],
    sitemap: `${SITE}/sitemap.xml`,
  };
}
