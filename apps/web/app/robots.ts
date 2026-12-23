import type { MetadataRoute } from "next";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.hackladder.com";
// AI training crawlers: no visitors in return, and every page they fetch is a regeneration
// (§15 2026-10-23). Search and answer bots (OAI-SearchBot, ChatGPT-User, PerplexityBot,
// Claude-SearchBot, Claude-User) fall under "*", so HackLadder can be cited in AI search (2026-12-16).
const AI_CRAWLERS = [
  "GPTBot", "ClaudeBot", "Claude-Web", "anthropic-ai", "CCBot",
  "Google-Extended", "Bytespider", "Amazonbot", "Applebot-Extended", "meta-externalagent",
  "FacebookBot", "Diffbot", "cohere-ai", "Omgilibot", "ImagesiftBot", "Timpibot",
];
// SEO-tool crawlers: they bring no visitors, and walk every profile after each publish (§15 2026-11-18).
const SEO_CRAWLERS = [
  "AhrefsBot", "SemrushBot", "MJ12bot", "DotBot", "BLEXBot", "DataForSeoBot", "Barkrowler",
  "serpstatbot", "SeekportBot", "AwarioBot", "PetalBot", "MauiBot", "ZoominfoBot", "SEOkicks",
];
// Link-preview bots fetch a page's og:image when someone shares it, so they keep /og/. Everyone
// else is kept off it: each card is a fresh image render (§15 2026-12-16).
const UNFURLERS = [
  "Twitterbot", "facebookexternalhit", "LinkedInBot", "Slackbot", "Discordbot", "WhatsApp",
  "TelegramBot", "redditbot", "Applebot",
];
const PRIVATE = ["/admin", "/me", "/claim", "/sign-in", "/auth", "/api", "/corrections", "/search", "/add", "/compare", "/unsubscribe"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: [...PRIVATE, "/og/"] },
      { userAgent: UNFURLERS, allow: "/", disallow: PRIVATE },
      { userAgent: AI_CRAWLERS, disallow: "/" },
      { userAgent: SEO_CRAWLERS, disallow: "/" },
    ],
    sitemap: `${SITE}/sitemap.xml`,
  };
}
