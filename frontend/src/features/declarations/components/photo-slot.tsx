"use client";

import { PhotoField } from "@/components/photo-field";
import type { PhotoKey } from "@/features/declarations/attachments";
import { useAttachmentActions, useAttachments } from "@/features/declarations/context/attachments-context";
import { formatFileSize } from "@/lib/photo-file";

type PhotoSlotProps = { photoKey: PhotoKey; label: string; hint?: string };

export function PhotoSlot({ photoKey, label, hint }: PhotoSlotProps) {
  const { photos, preparing, errors } = useAttachments();
  const { choosePhoto } = useAttachmentActions();
  const photo = photos[photoKey];
  const busy = preparing.has(photoKey);
  const ready = photo ? `Foto lista, ${formatFileSize(photo.file.size)}` : null;

  return (
    <PhotoField
      id={photoKey}
      label={label}
      hint={hint}
      src={photo?.url}
      busy={busy}
      status={busy ? "Preparando la foto" : ready}
      error={errors[photoKey]}
      onChoose={(file) => void choosePhoto(photoKey, file)}
    />
  );
}
