"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

const FAILED = "No pudimos cargar la foto";

type PhotoThumbnailProps = {
  /** The photo's URL, for the thumbnail, the zoom and the new tab. */
  src: string;
  /** The accessible name of the button and the zoom's title ("Cédula, frente"). */
  label: string;
};

// A small photo that opens the full-size one in a dialog, with a link to open
// it in a new tab. The image loads lazily; a failed load says so in its place.
// Esc closes the zoom and focus returns to the thumbnail.
export function PhotoThumbnail({ src, label }: PhotoThumbnailProps) {
  const [failed, setFailed] = useState(false);
  return (
    <Dialog>
      <DialogTrigger
        aria-label={failed ? `${label}: ${FAILED}` : label}
        className="flex h-24 w-32 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted text-xs text-muted-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {failed ? (
          <span className="px-2 text-center">{FAILED}</span>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- a cookie-authenticated /api file, not a static asset next/image could optimize
          <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} className="size-full bg-white object-cover" />
        )}
      </DialogTrigger>
      <DialogContent closeLabel="Cerrar" className="max-w-3xl">
        <DialogTitle className="pr-10 font-semibold">{label}</DialogTitle>
        <DialogDescription className="sr-only">La foto en tamaño completo</DialogDescription>
        {failed ? (
          <p className="py-10 text-center text-sm text-muted-foreground">{FAILED}</p>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- see the thumbnail
          <img src={src} alt={label} onError={() => setFailed(true)} className="max-h-[70vh] w-full rounded-md bg-white object-contain" />
        )}
        <a
          href={src}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center self-start rounded-sm text-sm font-medium underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Abrir en una pestaña nueva
        </a>
      </DialogContent>
    </Dialog>
  );
}
