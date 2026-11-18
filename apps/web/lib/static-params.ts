/**
 * Slugs to prerender at build time, or just the placeholder (which renders the 404) if the
 * database is slow or down. Every other slug renders on its first visit anyway, so a build must
 * never fail over this: on 2026-11-04 to 11-18 every deploy failed because `ladder` passed the
 * anon role's 3s statement timeout while three build workers queried at once.
 * Cache Components needs at least one param.
 */
export async function staticSlugs(load: () => Promise<string[]>): Promise<{ slug: string }[]> {
  try {
    const slugs = await load();
    if (slugs.length) return slugs.map((slug) => ({ slug }));
  } catch (error) {
    console.warn(`Prerendering no pages for this route: ${error instanceof Error ? error.message : String(error)}`);
  }
  return [{ slug: "_" }];
}
