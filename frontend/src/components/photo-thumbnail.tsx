"use client";

import { cn } from "cn";
import { RotateCcwIcon, ZoomInIcon, ZoomOutIcon } from "lucide-react";
import { type KeyboardEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const FAILED = "No pudimos cargar la foto";

// The zoom steps, each a fixed width of the photo inside its frame.
const ZOOM_STEPS = [
  { percent: 100, image: "max-h-[70vh] w-full object-contain" },
  { percent: 150, image: "w-[150%] max-w-none" },
  { percent: 200, image: "w-[200%] max-w-none" },
  { percent: 300, image: "w-[300%] max-w-none" },
] as const;
const LAST = ZOOM_STEPS.length - 1;

type PhotoThumbnailProps = {
  /** The photo's URL, for the thumbnail, the zoom and the new tab. */
  src: string;
  /** The accessible name of the button and the zoom's title ("Cédula, frente"). */
  label: string;
};

function ZoomButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled: boolean; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} disabled={disabled} onClick={onClick}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

// A small photo that opens the full-size one in a dialog, with zoom controls
// (also + / - / 0 on the keyboard) and a link to open it in a new tab. The
// zoomed photo scrolls inside its own frame. The image loads lazily; a failed
// load says so in its place. Esc closes the zoom and focus returns to the
// thumbnail.
export function PhotoThumbnail({ src, label }: PhotoThumbnailProps) {
  const [failed, setFailed] = useState(false);
  const [step, setStep] = useState(0);
  const zoomIn = () => setStep((current) => Math.min(current + 1, LAST));
  const zoomOut = () => setStep((current) => Math.max(current - 1, 0));

  function onKeyDown(event: KeyboardEvent) {
    if (failed || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "+" || event.key === "=") zoomIn();
    else if (event.key === "-") zoomOut();
    else if (event.key === "0") setStep(0);
    else return;
    event.preventDefault();
  }

  const zoom = ZOOM_STEPS[step];
  return (
    <Dialog onOpenChange={(open) => !open && setStep(0)}>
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
      <DialogContent closeLabel="Cerrar" className="max-w-3xl" onKeyDown={onKeyDown}>
        <DialogTitle className="pr-10 font-semibold">{label}</DialogTitle>
        <DialogDescription className="sr-only">La foto en tamaño completo. Acerca o aleja con + y -, y vuelve al tamaño original con 0.</DialogDescription>
        {failed ? (
          <p className="py-10 text-center text-sm text-muted-foreground">{FAILED}</p>
        ) : (
          <>
            <div
              tabIndex={0}
              role="group"
              aria-label={`${label}, al ${zoom.percent} %`}
              className="max-h-[70vh] overflow-auto rounded-md bg-white focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- see the thumbnail */}
              <img src={src} alt={label} onError={() => setFailed(true)} className={cn("block bg-white", zoom.image)} />
            </div>
            <TooltipProvider>
              <div className="flex items-center gap-1">
                <ZoomButton label="Alejar" onClick={zoomOut} disabled={step === 0}>
                  <ZoomOutIcon aria-hidden="true" />
                </ZoomButton>
                <span aria-live="polite" className="min-w-14 text-center text-sm tabular-nums text-foreground">
                  {zoom.percent} %
                </span>
                <ZoomButton label="Acercar" onClick={zoomIn} disabled={step === LAST}>
                  <ZoomInIcon aria-hidden="true" />
                </ZoomButton>
                <ZoomButton label="Restablecer" onClick={() => setStep(0)} disabled={step === 0}>
                  <RotateCcwIcon aria-hidden="true" />
                </ZoomButton>
              </div>
            </TooltipProvider>
          </>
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
