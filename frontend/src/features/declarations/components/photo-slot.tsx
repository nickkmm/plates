"use client";

import { CameraIcon, ImageIcon, Loader2Icon } from "lucide-react";
import { useRef } from "react";
import { errorIdOf, hintIdOf } from "@/components/form-field";
import { PhotoThumbnail } from "@/components/photo-thumbnail";
import { Button } from "@/components/ui/button";
import type { PhotoKey } from "@/features/declarations/attachments";
import { useAttachmentActions, useAttachments } from "@/features/declarations/context/attachments-context";
import { formatFileSize, PHOTO_TYPES } from "@/features/declarations/photo-file";

type PhotoSlotProps = { photoKey: PhotoKey; label: string; hint?: string };

// One required photo: its frame (dashed while empty, as the road ahead in the
// step indicator) beside the two ways to fill it, which stay to replace it.
export function PhotoSlot({ photoKey, label, hint }: PhotoSlotProps) {
  const { photos, preparing, errors } = useAttachments();
  const { choosePhoto } = useAttachmentActions();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const photo = photos[photoKey];
  const busy = preparing.has(photoKey);
  const error = errors[photoKey];
  const labelId = `${photoKey}-label`;
  const takeLabel = photo ? "Tomar otra" : "Tomar foto";
  const chooseLabel = photo ? "Elegir otra" : "Elegir foto";
  const describedBy = [error && errorIdOf(photoKey), hint && hintIdOf(photoKey)].filter(Boolean).join(" ") || undefined;

  const input = {
    type: "file",
    hidden: true,
    accept: PHOTO_TYPES.join(","),
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      // Choosing the same file again must fire another change.
      event.target.value = "";
      if (file) void choosePhoto(photoKey, file);
    },
  } as const;

  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2">
      <p id={labelId} className="text-sm leading-normal font-medium">
        {label}
      </p>
      {hint && (
        <p id={hintIdOf(photoKey)} className="text-sm leading-normal text-muted-foreground">
          {hint}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {photo && !busy ? (
          <PhotoThumbnail key={photo.url} src={photo.url} label={label} />
        ) : (
          <div
            aria-hidden="true"
            className="flex h-24 w-32 shrink-0 items-center justify-center rounded-md border-2 border-dashed border-input text-muted-foreground"
          >
            {busy ? <Loader2Icon className="size-6 animate-spin motion-reduce:animate-none" /> : <ImageIcon className="size-6" />}
          </div>
        )}
        <div className="flex min-w-36 flex-1 flex-col gap-2">
          <Button
            id={photoKey}
            type="button"
            variant={photo ? "ghost" : "default"}
            aria-describedby={describedBy}
            aria-label={`${takeLabel}, ${label}`}
            onClick={() => camera.current?.click()}
          >
            <CameraIcon aria-hidden="true" />
            {takeLabel}
          </Button>
          <Button
            type="button"
            variant="ghost"
            aria-describedby={describedBy}
            aria-label={`${chooseLabel}, ${label}`}
            onClick={() => gallery.current?.click()}
          >
            <ImageIcon aria-hidden="true" />
            {chooseLabel}
          </Button>
        </div>
      </div>
      <input ref={camera} capture="environment" {...input} />
      <input ref={gallery} {...input} />
      <p aria-live="polite" className="text-sm leading-normal text-muted-foreground empty:hidden">
        {busy ? "Preparando la foto" : photo && `Foto lista, ${formatFileSize(photo.file.size)}`}
      </p>
      {error && (
        <p id={errorIdOf(photoKey)} className="text-sm leading-normal text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
