import { DownloadIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDownloadCashSummaryPdf } from "@/features/cash-summary/api/use-download-cash-summary-pdf";
import type { DateRange } from "@/lib/dates";

// Descargar PDF: the API's PDF of the range on screen, disabled while it
// downloads.
export function DownloadPdfButton({ range }: { range: DateRange }) {
  const download = useDownloadCashSummaryPdf();
  return (
    <Button variant="ghost" loading={download.isPending} onClick={() => download.mutate(range)}>
      {!download.isPending && <DownloadIcon aria-hidden="true" />}
      Descargar PDF
    </Button>
  );
}
