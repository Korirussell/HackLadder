import { notFound } from "next/navigation";

import { getHacker } from "@/lib/data";
import { fileName, num, plural, topPercent } from "@/lib/format";
import { renderCard } from "@/lib/og";
import { proudLine } from "@/lib/share-line";
import { toTheme } from "@/lib/theme";
import { avatarUrl } from "@/lib/profile-layout";

// A hacker's rank card, in their profile theme once claimed; unclaimed profiles use Sakura (§4.7).
export async function GET(_req: Request, ctx: RouteContext<"/og/h/[slug]">) {
  const { slug } = await ctx.params;
  const h = await getHacker(slug);
  if (!h) notFound();
  const r = h.rating;
  const hasPlaced = (r?.placements ?? 0) > 0;
  const grand = (h.trophies ?? []).filter((t) => t.tier === 1).length;
  return renderCard(
    {
      file: fileName(h.display_name, "card"),
      meta: hasPlaced ? (h.tier ?? undefined) : undefined,
      numeral: hasPlaced ? (h.rank ? `#${num(h.rank)}` : undefined) : String(h.events.length),
      chip: hasPlaced ? (h.rank ? (topPercent(r?.percentile) ?? undefined) : "Inactive") : h.events.length === 1 ? "hackathon" : "hackathons",
      title: h.display_name,
      image: (h.is_claimed && avatarUrl(h.avatar_path)) || undefined,
      lines: hasPlaced
        ? [
            `Rating ${num(r?.score)} · placed at ${num(r?.placements)} of ${num(r?.events)}`,
            ...(grand ? [`${plural(grand, "grand prize")} · ${plural((h.trophies ?? []).length, "placing prize")}`] : []),
            proudLine(h),
          ]
        : [proudLine(h), plural(h.teammate_count ?? h.teammates.length, "teammate")],
      status: ["hackladder.com", `/h/${h.slug}`],
    },
    toTheme(h.profile_theme) ?? "sakura",
  );
}
