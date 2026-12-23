"use client";

import { useId, useRef, useState } from "react";

import { count } from "@/lib/count-client";
import { shareTargets } from "@/lib/share-line";

import { altButtonClass, buttonClass } from "./bits";

const onPhone = () => typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches;

export function ShareButton({ path, image, title, text }: { path: string; image?: string; title: string; text: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);

  async function open() {
    const link = new URL(path, location.origin).toString();
    setUrl(link);
    setCopied(false);
    if (!onPhone()) {
      dialog.current?.showModal();
      return;
    }
    try {
      await navigator.share({ title, text, url: link });
      count("share");
    } catch {
      return;
    }
  }

  async function copy() {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    count("share");
  }

  const targets = shareTargets(url, text);
  const external = { target: "_blank", rel: "noreferrer", className: altButtonClass, onClick: () => count("share") };

  return (
    <>
      <button type="button" className={buttonClass} onClick={open}>
        Share
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={heading}
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        className="m-auto w-[min(560px,calc(100vw-32px))] overflow-hidden rounded-win border border-line bg-win p-0 text-ink shadow-win backdrop:bg-[color-mix(in_srgb,var(--ink)_35%,transparent)]"
      >
        <div className="sys flex h-[34px] items-center justify-between border-b border-line bg-chrome px-3">
          <h2 id={heading}>share.app</h2>
          <button type="button" className="rounded-md px-2 py-0.5 hover:bg-select hover:text-select-ink" onClick={() => dialog.current?.close()}>
            close
          </button>
        </div>
        <div className="grid gap-4 p-[22px]">
          {image && url && (
            // eslint-disable-next-line @next/next/no-img-element -- a generated card, already sized
            <img src={image} alt={`Share card: ${title}`} width={1200} height={630} className="h-auto w-full rounded-[10px] border border-line" />
          )}
          <p>{text}</p>
          <div className="flex flex-wrap gap-2.5">
            <button type="button" className={buttonClass} onClick={copy}>
              {copied ? "Copied" : "Copy link"}
            </button>
            {image && (
              <a href={image} download={`${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-hackladder.png`} className={altButtonClass} rel="nofollow" onClick={() => count("share")}>
                Download image
              </a>
            )}
            <a href={targets.x} {...external}>
              Post on X
            </a>
            <a href={targets.linkedin} {...external}>
              Post on LinkedIn
            </a>
          </div>
          <span role="status" className="sr-only">
            {copied ? "Link copied" : ""}
          </span>
        </div>
      </dialog>
    </>
  );
}
