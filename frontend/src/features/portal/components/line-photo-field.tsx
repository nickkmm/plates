"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PhotoField } from "@/components/photo-field";
import { toastError } from "@/components/toast";
import { useDeleteLinePhoto, useUploadLinePhoto } from "@/features/portal/api/use-line-photo-mutations";
import { usePedidoTarget } from "@/features/portal/context/portal-pedido-context";
import { isGone, isNotEditable, type PedidoLine } from "@/features/portal/schemas";
import type { ApiError } from "@/lib/api/errors";
import { CARD_SIDE_NAMES, type CardSide } from "@/lib/card-photos";
import { formatPlate } from "@/lib/format";
import { preparePhoto } from "@/lib/photo-file";

const SIDE_TITLES: Readonly<Record<CardSide, string>> = {
  front: "¿Quitar la foto del frente?",
  back: "¿Quitar la foto del respaldo?",
};

type LinePhotoFieldProps = { line: PedidoLine; side: CardSide };

export function LinePhotoField({ line, side }: LinePhotoFieldProps) {
  const target = usePedidoTarget();
  const upload = useUploadLinePhoto(target);
  const remove = useDeleteLinePhoto(target);
  const [preparing, setPreparing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = `line-${line.id}-photo-${side}`;
  const plate = formatPlate(line.plate_number ?? "");
  const busy = preparing || upload.isPending || remove.isPending;

  function showFailure(failure: ApiError) {
    if (isNotEditable(failure) || isGone(failure)) {
      return toastError(`No pudimos cambiar la foto de la placa ${plate}: esa línea ya no se puede editar.`);
    }
    setError(failure.fields?.file ?? failure.message);
  }

  async function handleChoose(chosen: File) {
    setError(null);
    setPreparing(true);
    const prepared = await preparePhoto(chosen);
    setPreparing(false);
    if ("error" in prepared) return setError(prepared.error);
    try {
      await upload.mutateAsync({ lineId: line.id, side, file: prepared.file });
    } catch (failure) {
      showFailure(failure as ApiError);
    }
  }

  async function handleRemove() {
    setError(null);
    try {
      await remove.mutateAsync({ lineId: line.id, side });
    } catch (failure) {
      showFailure(failure as ApiError);
    }
    setConfirming(false);
  }

  function statusText(): string | null {
    if (preparing) return "Preparando la foto";
    if (upload.isPending) return "Subiendo la foto";
    return line.photos[side] ? "Foto guardada" : null;
  }

  return (
    <>
      <PhotoField
        id={id}
        label={`Tarjeta (${CARD_SIDE_NAMES[side]})`}
        src={line.photos[side]}
        busy={busy}
        disabled={busy}
        prominent={false}
        status={statusText()}
        error={error}
        onChoose={(file) => void handleChoose(file)}
        onRemove={() => setConfirming(true)}
      />
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={SIDE_TITLES[side]}
        description={`Se borra de la tarjeta de la placa ${plate} y no podrás recuperarla.`}
        confirmLabel="Quitar foto"
        onConfirm={() => void handleRemove()}
        loading={remove.isPending}
        focusOnClose={() => document.getElementById(id)}
      />
    </>
  );
}
