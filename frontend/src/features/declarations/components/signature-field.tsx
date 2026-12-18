"use client";

import { useRef, useState } from "react";
import { errorIdOf } from "@/components/form-field";
import { SignaturePad, type SignaturePadHandle } from "@/components/signature-pad";
import { Button } from "@/components/ui/button";
import { SignatureImage } from "@/features/declarations/components/signature-image";
import { useAttachmentActions, useAttachments } from "@/features/declarations/context/attachments-context";

const ID = "signature";

// The pad loses its strokes when the step closes, so the signature is kept as
// an image after every stroke, and that image is what coming back shows.
export function SignatureField() {
  const { signature, errors } = useAttachments();
  const { saveSignature, clearSignature } = useAttachmentActions();
  const [showsImage, setShowsImage] = useState(signature !== null);
  const pad = useRef<SignaturePadHandle>(null);
  const group = useRef<HTMLDivElement>(null);
  const error = errors[ID];

  const keepDrawing = () => {
    if (pad.current && !pad.current.isEmpty()) void saveSignature(pad.current.toPng());
  };
  const signAgain = () => {
    clearSignature();
    setShowsImage(false);
    // The button that had the focus is gone.
    group.current?.focus();
  };

  return (
    <div
      id={ID}
      ref={group}
      role="group"
      aria-label="Firma del declarante"
      aria-describedby={error ? errorIdOf(ID) : undefined}
      tabIndex={-1}
      className="flex flex-col gap-2 rounded-lg focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      {showsImage && signature ? (
        <div className="flex flex-col items-start gap-3">
          <SignatureImage src={signature} />
          <Button type="button" variant="ghost" onClick={signAgain}>
            Firmar de nuevo
          </Button>
        </div>
      ) : (
        <div onPointerUp={keepDrawing} onPointerCancel={keepDrawing}>
          <SignaturePad
            ref={pad}
            label="Firma del declarante, cubre todas las tarjetas de propiedad de esta declaración"
            clearLabel="Borrar firma"
            description="Firma en el recuadro con el dedo, un lápiz o el mouse."
            onChange={(isEmpty) => {
              if (isEmpty) clearSignature();
            }}
          />
        </div>
      )}
      {error && (
        <p id={errorIdOf(ID)} className="text-sm leading-normal text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
