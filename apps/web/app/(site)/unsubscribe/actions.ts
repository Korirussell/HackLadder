"use server";

import { redirect } from "next/navigation";

import { stopEmails } from "@/lib/unsubscribe";

export async function unsubscribe(formData: FormData) {
  const stopped = await stopEmails(String(formData.get("t") ?? ""));
  redirect(`/unsubscribe?done=${stopped ? "1" : "0"}`);
}
