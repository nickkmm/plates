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
import type { RepeatedDocument, RepeatedDocumentAnswer } from "@/features/declarations/schemas";

type RepeatedDocumentDialogProps = {
  repeated: RepeatedDocument | null;
  saving: boolean;
  onCancel: () => void;
  onAnswer: (answer: RepeatedDocumentAnswer) => void;
};

function companiesOf({ customers }: RepeatedDocument) {
  const companies = customers.flatMap(({ company }) => company ?? []);
  return [...new Map(companies.map((company) => [company.id, company])).values()];
}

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
                <Button variant="ghost" disabled={saving} aria-label={`Usar este cliente: ${name}`} onClick={() => onAnswer({ customer_name: name, parent_customer_id: null })}>
                  Usar este cliente
                </Button>
              </li>
            ))}
            {companiesOf(repeated).map(({ id, name }) => (
              <li key={`company-${id}`} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
                <span className="min-w-0 break-words">
                  Crear <span className="font-semibold">{repeated.person.name}</span>
                </span>
                <Button variant="ghost" disabled={saving} onClick={() => onAnswer({ customer_name: null, parent_customer_id: id })}>
                  Pertenece a {name}
                </Button>
              </li>
            ))}
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Cancelar</AlertDialogCancel>
            <Button loading={saving} onClick={() => onAnswer({ customer_name: null, parent_customer_id: null })}>
              Crear cliente nuevo
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  );
}
