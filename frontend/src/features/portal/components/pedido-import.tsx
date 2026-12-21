"use client";

import { FileDropzone } from "@/components/file-dropzone";
import { toastSuccess } from "@/components/toast";
import { useImportPedido } from "@/features/portal/api/use-line-mutations";
import { importedMessage, importErrorLines, MAX_IMPORT_BYTES, plateCount } from "@/features/portal/schemas";

const XLSX = ".xlsx";

export function PedidoImport({ storedPlates }: { storedPlates: number }) {
  const upload = useImportPedido();
  const error = upload.error;
  const rows = error?.code === "invalid_fields" ? importErrorLines(error.fields) : [];
  const message = error ? [error.message, ...rows].join(" ") : null;

  return (
    <section aria-labelledby="import-title" className="flex flex-col gap-3">
      <h2 id="import-title" className="text-base font-semibold">
        Importar Excel
      </h2>
      <FileDropzone
        accept={[XLSX]}
        acceptLabel="Excel (.xlsx)"
        maxSizeBytes={MAX_IMPORT_BYTES}
        label="Arrastra el Excel del pedido aquí o elígelo"
        progress={upload.isPending ? 50 : null}
        progressLabel="Importando"
        error={message}
        onFile={(file) =>
          upload.mutate(file, {
            onSuccess: (pedido) => toastSuccess(importedMessage(Math.max(plateCount(pedido.lines) - storedPlates, 0))),
          })
        }
      />
    </section>
  );
}
