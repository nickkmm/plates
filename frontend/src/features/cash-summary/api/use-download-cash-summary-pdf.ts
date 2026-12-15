import { useMutation } from "@tanstack/react-query";
import { toastError } from "@/components/toast";
import { pdfFileName } from "@/features/cash-summary/schemas";
import { api } from "@/lib/api/client";
import { ApiError, NETWORK_MESSAGE, unwrap } from "@/lib/api/errors";
import type { DateRange } from "@/lib/dates";

// Saves a blob through a temporary <a download>, then frees its URL.
function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// GET /api/cash-summary/pdf through the API client rather than a plain link,
// so an expired access token is refreshed first instead of showing raw JSON.
export function useDownloadCashSummaryPdf() {
  return useMutation<void, Error, DateRange>({
    mutationFn: async (range) => {
      const blob = unwrap(await api.GET("/api/cash-summary/pdf", { params: { query: range }, parseAs: "blob" }));
      saveBlob(blob as Blob, pdfFileName(range));
    },
    onError: (error) => {
      toastError(error instanceof ApiError ? error.message : NETWORK_MESSAGE);
    },
  });
}
