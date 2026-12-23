import "server-only";

import { createHmac } from "node:crypto";
import { isIPv6 } from "node:net";

function network(ip: string): string {
  if (!isIPv6(ip)) return ip;
  const [head, tail] = ip.split("%")[0].split("::");
  const front = head ? head.split(":") : [];
  const back = tail ? tail.split(":") : [];
  const groups = [...front, ...Array(Math.max(0, 8 - front.length - back.length)).fill("0"), ...back];
  return groups.slice(0, 4).map((g) => Number.parseInt(g, 16).toString(16)).join(":");
}

export function visitorHash(forwardedFor: string | null, day: Date, secret = process.env.REVALIDATE_SECRET): string | null {
  const ip = forwardedFor?.split(",")[0].trim();
  if (!ip || !secret) return null;
  return createHmac("sha256", secret).update(`${day.toISOString().slice(0, 10)}|${network(ip)}`).digest("hex").slice(0, 32);
}
