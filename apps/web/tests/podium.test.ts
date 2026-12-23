import { describe, expect, it } from "vitest";

import type { EventWinner } from "@/lib/pages";
import { podiumSize, rankWinners, standing } from "@/lib/podium";

const winner = (title: string, tier: number, prizes: string[], team_rating = 1000): EventWinner => ({
  title,
  project_slug: title.toLowerCase().replaceAll(" ", "-"),
  tagline: null,
  tier,
  prizes,
  team_rating,
  members: [],
});

// Public prize names and results from calhacks-12-0.devpost.com.
const CAL_HACKS_12 = [
  winner("FaceTimeOS: AI Mac Agent", 1, ["Cal Hacks: 1st Overall"], 1074),
  winner("AI Docs", 2, ["Y Combinator: Build an Iconic YC Company - 2nd Place"], 1009),
  winner("CryptoBot", 2, ["Postman"], 1006),
  winner("Project No Cap", 2, ["Cal Hacks: 3rd Overall"], 1014),
  winner("Ted.AI", 2, ["Cal Hacks: 2nd Overall", "LiveKit: Most Creative Project"], 1124),
  winner("TrialFlow", 2, ["Regeneron: Runner-Up"], 1011),
  winner("Brydge", 3, ["Y Combinator: Build an Iconic YC Company - 1st Place"], 1006),
  winner("BallAR", 4, ["Snap: Best Use of Snap Spectacles"], 1246),
];

describe("event podium", () => {
  it("puts overall 1st, 2nd and 3rd first at Cal Hacks 12.0", () => {
    const ranked = rankWinners(CAL_HACKS_12, "Cal Hacks 12.0");
    expect(ranked.slice(0, podiumSize(ranked)).map((w) => w.title)).toEqual(["FaceTimeOS: AI Mac Agent", "Ted.AI", "Project No Cap"]);
  });

  it("puts a sponsor's 1st place ahead of its 2nd, whatever tier each was given", () => {
    const titles = rankWinners(CAL_HACKS_12, "Cal Hacks 12.0").map((w) => w.title);
    expect(titles.indexOf("Brydge")).toBeLessThan(titles.indexOf("AI Docs"));
    expect(titles.at(-1)).toBe("BallAR");
  });

  it("shows a project's highest prize, not its alphabetical first", () => {
    const [w] = rankWinners([winner("Alto", 2, ["Fetch.ai: Agents", "Track: AI Agents League", "Overall: 1st Place"])], "LA Hacks 2025");
    expect(w.prizes[0]).toBe("Overall: 1st Place");
  });

  it.each([
    ["Cal Hacks: 2nd Overall", 2, "Cal Hacks 12.0", 2],
    ["1st Place", 1, "MadHacks", 1],
    ["Grand Prize ($10k Cash)", 1, "TreeHacks 2024", 1],
    ["LA Hacks Grand Prize", 2, "LA Hacks 2024", 1],
    ["HackPSU 2nd Place", 2, "HackPSU Fall 2022", 2],
    ["Hack the 6ix: 3rd Place", 2, "Hack the 6ix 2024", 3],
    ["Best Overall Hack Runner Up", 1, "BoilerMake X", 2],
    ["Best Overall Sponsored By Vobile", 1, "HackSC", 1],
    ["Hack the North 2025: Finalists", 2, "Hack the North 2025", 4],
    ["1st, 2nd, & 3rd Best Overall", 1, "HooHacks", 4],
  ])("reads %s as an overall place", (prize, tier, event, place) => {
    expect(standing(prize, tier, event)).toEqual({ group: 0, place });
  });

  it.each([
    ["Y Combinator: Build an Iconic YC Company - 2nd Place", 2, 3],
    ["Regeneron: Grand Prize", 2, 3],
    ["Health Grand Prize", 2, 2],
    ["The Gadget Gallery - 1st Place", 2, 2],
    ["Track: Heart of The Matter", 2, 2],
    ["Best First Time Hack", 3, 3],
    ["Best First Hack", 2, 2],
    ["[MLH] Best Use of ElevenLabs", 4, 4],
    ["Cal Hacks: Best Hardware Hack", 3, 3],
  ])("does not read %s as an overall place", (prize, tier, group) => {
    expect(standing(prize, tier, "Cal Hacks 12.0").group).toBe(group);
  });

  it("breaks ties by prizes won, then team rating, never by name", () => {
    const ranked = rankWinners(
      [winner("Aardvark", 2, ["General Track"], 1010), winner("Zebra", 2, ["General Track"], 1060), winner("Yak", 2, ["Nvidia", "General Track"], 1000)],
      "HackUTD 2025",
    );
    expect(ranked.map((w) => w.title)).toEqual(["Yak", "Zebra", "Aardvark"]);
  });

  it("shows every finalist when an event names finalists instead of places", () => {
    const ranked = rankWinners(
      Array.from({ length: 12 }, (_, i) => winner(`Finalist ${i}`, 2, ["Hack the North 2025: Finalists"])),
      "Hack the North 2025",
    );
    expect(podiumSize(ranked)).toBe(12);
  });
});
