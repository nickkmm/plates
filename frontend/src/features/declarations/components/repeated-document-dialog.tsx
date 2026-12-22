import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { RepeatedDocument } from "@/features/declarations/schemas";

type RepeatedDocumentDialogProps = {
  repeated: RepeatedDocument | null;
  saving: boolean;
  onCancel: () => void;
  onAnswer: (customerName: string | null) => void;
};

export function RepeatedDocumentDialog({ repeated, saving, onCancel, onAnswer }: RepeatedDocumentDialogProps) {
  return (
    <AlertDialog open={repeated !== null} onOpenChange={(open) => !open && onCancel()}>
      {repeated && (
        <AlertDialogContent
          key={`${repeated.person.name} ${repeated.person.document_number}`}
          className="data-[size=default]:sm:max-w-md"
        >
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-semibold">Este documento ya es de otro cliente</AlertDialogTitle>
            <AlertDialogDescription>
              La declaración dice {repeated.person.name}, documento {repeated.person.document_number}. Usa el cliente que
              ya tiene ese documento, o crea otro.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul aria-label="Clientes con este documento" className="flex flex-col gap-2 text-sm">
            {repeated.customers.map(({ name }) => (
              <li key={name} className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 font-semibold break-words">{name}</span>
                <Button variant="ghost" disabled={saving} aria-label={`Usar este cliente: ${name}`} onClick={() => onAnswer(name)}>
                  Usar este cliente
                </Button>
              </li>
            ))}
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Cancelar</AlertDialogCancel>
            <Button loading={saving} onClick={() => onAnswer(null)}>
              Crear cliente nuevo
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  );
}
