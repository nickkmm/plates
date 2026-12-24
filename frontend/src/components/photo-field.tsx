"use client";

import { CameraIcon, ImageIcon, Loader2Icon, Trash2Icon } from "lucide-react";
import { type ChangeEvent, useRef } from "react";
import { errorIdOf, hintIdOf } from "@/components/form-field";
import { PhotoThumbnail } from "@/components/photo-thumbnail";
import { Button } from "@/components/ui/button";
import { PHOTO_TYPES } from "@/lib/photo-file";

type PhotoFieldProps = {
  id: string;
  label: string;
  hint?: string;
  src?: string | null;
  busy: boolean;
  status?: string | null;
  error?: string | null;
  disabled?: boolean;
  prominent?: boolean;
  onChoose: (file: File) => void;
  onRemove?: () => void;
};

export function PhotoField({
  id,
  label,
  hint,
  src,
  busy,
  status,
  error,
  disabled = false,
  prominent = true,
  onChoose,
  onRemove,
}: PhotoFieldProps) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const labelId = `${id}-label`;
  const takeLabel = src ? "Tomar otra" : "Tomar foto";
  const chooseLabel = src ? "Elegir otra" : "Elegir foto";
  const describedBy = [error && errorIdOf(id), hint && hintIdOf(id)].filter(Boolean).join(" ") || undefined;

  const input = {
    type: "file",
    hidden: true,
    accept: PHOTO_TYPES.join(","),
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (file) onChoose(file);
    },
  } as const;

  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2">
      <p id={labelId} className="text-sm leading-normal font-medium">
        {label}
      </p>
      {hint && (
        <p id={hintIdOf(id)} className="text-sm leading-normal text-muted-foreground">
          {hint}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {src && !busy ? (
          <PhotoThumbnail key={src} src={src} label={label} />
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
            id={id}
            type="button"
            variant={src || !prominent ? "ghost" : "default"}
            disabled={disabled}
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
            disabled={disabled}
            aria-describedby={describedBy}
            aria-label={`${chooseLabel}, ${label}`}
            onClick={() => gallery.current?.click()}
          >
            <ImageIcon aria-hidden="true" />
            {chooseLabel}
          </Button>
          {src && onRemove && (
            <Button type="button" variant="ghost" disabled={disabled} aria-label={`Quitar foto, ${label}`} onClick={onRemove}>
              <Trash2Icon aria-hidden="true" />
              Quitar foto
            </Button>
          )}
        </div>
      </div>
      <input ref={camera} capture="environment" {...input} />
      <input ref={gallery} {...input} />
      <p aria-live="polite" className="text-sm leading-normal text-muted-foreground empty:hidden">
        {status}
      </p>
      {error && (
        <p id={errorIdOf(id)} className="text-sm leading-normal text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
