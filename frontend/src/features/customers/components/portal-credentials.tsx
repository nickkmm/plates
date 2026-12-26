"use client";

import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { CopyField } from "@/features/customers/components/copy-field";

type PortalCredentialsProps = {
  username: string;
  /** The temporary password, shown only here and only until Listo. */
  temporaryPassword: string;
  onCopy: (value: string, what: "username" | "password") => void;
  onDone: () => void;
};

// Shown once after Crear usuario: what staff hand to the customer. The box
// takes focus when it appears, since the form that had it is gone.
export function PortalCredentials({ username, temporaryPassword, onCopy, onDone }: PortalCredentialsProps) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <div
      role="region"
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-4 rounded-lg border border-warning bg-warning-tint p-4"
    >
      <h4 id={`${id}-title`} ref={heading} tabIndex={-1} className="text-base font-semibold text-foreground outline-none">
        Copia la contraseña ahora
      </h4>
      <CopyField id={`${id}-username`} label="Correo" value={username} onCopy={() => onCopy(username, "username")} />
      <CopyField
        id={`${id}-password`}
        label="Contraseña temporal"
        value={temporaryPassword}
        onCopy={() => onCopy(temporaryPassword, "password")}
      />
      <p className="text-sm leading-normal text-foreground">
        El usuario deberá cambiarla la primera vez que ingrese. Después de Listo no podrás verla de nuevo.
      </p>
      <Button variant="default" onClick={onDone} className="self-start">
        Listo
      </Button>
    </div>
  );
}
