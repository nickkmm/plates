import { useId } from "react";
import { Button } from "@/components/ui/button";
import { CopyField } from "@/features/customers/components/copy-field";
import type { PortalInvitation } from "@/features/customers/schemas";

type PortalInvitationBoxProps = {
  invitation: PortalInvitation;
  onCopy: (link: string) => void;
  onDone: () => void;
};

function focusOnMount(heading: HTMLHeadingElement | null) {
  heading?.focus();
}

export function PortalInvitationBox({ invitation, onCopy, onDone }: PortalInvitationBoxProps) {
  const id = useId();
  const { user, link, email_sent: emailSent } = invitation;

  return (
    <div
      role="region"
      aria-labelledby={`${id}-title`}
      className={`flex flex-col gap-4 rounded-lg border p-4 ${emailSent ? "bg-card" : "border-warning bg-warning-tint"}`}
    >
      <h4 id={`${id}-title`} ref={focusOnMount} tabIndex={-1} className="text-base font-semibold text-foreground outline-none">
        {emailSent ? "Invitación enviada" : "No pudimos enviar el correo"}
      </h4>
      <p className="text-sm leading-normal break-words text-foreground">
        {emailSent
          ? `Enviamos a ${user.username} un enlace para crear su contraseña. También puedes copiarlo y mandárselo por WhatsApp.`
          : `El usuario ${user.username} quedó creado. Copia el enlace y mándaselo por WhatsApp para que cree su contraseña.`}
      </p>
      <CopyField id={`${id}-link`} label="Enlace" value={link} onCopy={() => onCopy(link)} />
      <p className="text-sm leading-normal text-foreground">
        El enlace vence en 7 días y sirve una sola vez. Después de Listo no podrás verlo de nuevo, pero puedes reenviar la
        invitación.
      </p>
      <Button variant="default" onClick={onDone} className="self-start">
        Listo
      </Button>
    </div>
  );
}
