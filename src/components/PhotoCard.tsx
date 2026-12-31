"use client";

import { Camera, UserRound } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { savePhoto } from "@/lib/dashboard-actions";
import type { Lang } from "@/lib/i18n";

type Text = Record<"title" | "hint" | "shown" | "add" | "change" | "remove" | "bad" | "saving", string>;

/** Phone photos are often larger than a request may be, so the browser makes a smaller copy first. */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1000 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("no image"))), "image/jpeg", 0.88));
}

/** A coach's profile photo: add, change or remove it. */
export function PhotoCard({ lang, slaaId, hasPhoto, shown, name, text }: {
  lang: Lang; slaaId: string; hasPhoto: boolean; shown: boolean; name: string; text: Text;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [bad, setBad] = useState(false);
  // a new address after each change, so the new photo replaces the old one on screen
  const [version, setVersion] = useState(0);

  const send = (fill: (form: FormData) => void | Promise<void>) => start(async () => {
    setBad(false);
    const form = new FormData();
    form.set("lang", lang);
    form.set("slaaId", slaaId);
    try {
      await fill(form);
    } catch {
      setBad(true);
      return;
    }
    setVersion((v) => v + 1);
    await savePhoto(form);
  });

  return (
    <div className="portal-card" id="profile-photo">
      <h2 className="portal-h2">{text.title}</h2>
      <div className="mt-4 flex flex-wrap items-center gap-5">
        {hasPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element -- private, only for this coach
          <img key={version} src={`/api/my-photo?r=${encodeURIComponent(slaaId)}&v=${version}`} alt={name} width={96} height={96}
            className={`size-24 shrink-0 rounded-2xl bg-line object-cover ${pending ? "opacity-50" : ""}`} />
        ) : (
          <span aria-hidden className="grid size-24 shrink-0 place-items-center rounded-2xl bg-line text-muted"><UserRound className="size-10" /></span>
        )}
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-3">
          <p className="text-sm text-muted">{hasPhoto && shown ? text.shown : text.hint}</p>
          <div className="flex flex-wrap gap-2">
            <input ref={input} type="file" accept="image/jpeg,image/png" className="sr-only" tabIndex={-1} aria-label={text.title}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) send(async (form) => form.set("photo", await shrink(file), "photo.jpg"));
              }} />
            <button type="button" disabled={pending} aria-busy={pending || undefined} onClick={() => input.current?.click()} className="dash-btn">
              <Camera className="size-4" aria-hidden /> {pending ? text.saving : hasPhoto ? text.change : text.add}
            </button>
            {hasPhoto && (
              <button type="button" disabled={pending} onClick={() => send((form) => form.set("remove", "1"))} className="dash-btn-ghost">{text.remove}</button>
            )}
          </div>
          {bad && <p role="alert" className="text-sm font-semibold text-red-700">{text.bad}</p>}
        </div>
      </div>
    </div>
  );
}
