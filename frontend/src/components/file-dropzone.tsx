"use client";

import { UploadIcon } from "lucide-react";
import { useId, useRef, useState, type DragEvent } from "react";
import { cn } from "@/lib/utils";

type FileDropzoneProps = {
  /** MIME types ("application/pdf", "image/*"), extensions (".xlsx") or both. */
  accept: string[];
  maxSizeBytes: number;
  onFile?: (file: File) => void;
  /** With `multiple`, every accepted file arrives here at once. */
  multiple?: boolean;
  onFiles?: (files: File[]) => void;
  /** Upload progress from 0 to 100, set by the screen; null when idle. */
  progress?: number | null;
  /** Shown with the progress; defaults to the last accepted file. */
  fileName?: string;
  disabled?: boolean;
  label?: string;
  compact?: boolean;
  /** How the accepted types read in messages, e.g. "PDF o Excel". */
  acceptLabel?: string;
  typeError?: (acceptLabel: string) => string;
  sizeError?: (maxSize: string) => string;
  progressLabel?: string;
  /** Why the screen couldn't use the last file (the server refused it); the zone's own refusal shows first. */
  error?: string | null;
};

// ".pdf" and "application/pdf" -> "PDF"; the last two joined with "o".
function describeAccept(accept: string[]): string {
  const names = [...new Set(accept.map((item) => item.replace(/^.*[./]/, "").toUpperCase()))];
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} o ${names.at(-1)}`;
}

function describeSize(bytes: number): string {
  const mb = bytes / 1024 / 1024;
  return mb >= 1 ? `${String(Math.round(mb * 10) / 10).replace(".", ",")} MB` : `${Math.round(bytes / 1024)} KB`;
}

function isAccepted(file: File, accept: string[]): boolean {
  const name = file.name.toLowerCase();
  return accept.some((item) => {
    const rule = item.toLowerCase();
    if (rule.startsWith(".")) return name.endsWith(rule);
    if (rule.endsWith("/*")) return file.type.startsWith(rule.slice(0, -1));
    return file.type === rule;
  });
}

// Drop a file on the zone or choose it (click, Enter or Space). Wrong types
// and files over the limit are refused with a message; the rest go to the
// screen, which uploads them and reports `progress`.
export function FileDropzone({
  accept,
  maxSizeBytes,
  onFile,
  multiple = false,
  onFiles,
  progress = null,
  fileName,
  disabled = false,
  label = "Arrastra un archivo aquí o elige uno",
  compact = false,
  acceptLabel = describeAccept(accept),
  typeError = (types) => `Este tipo de archivo no se admite. Sube un archivo ${types}.`,
  sizeError = (size) => `El archivo pesa más de ${size}. Sube uno más liviano.`,
  progressLabel = "Subiendo",
  error: screenError = null,
}: FileDropzoneProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [ownError, setError] = useState<string | null>(null);
  const error = ownError ?? screenError;
  const [lastName, setLastName] = useState<string | null>(null);
  const busy = disabled || progress !== null;

  const take = (files: File[]) => {
    const chosen = multiple ? files : files.slice(0, 1);
    if (chosen.length === 0) return;
    if (!chosen.every((file) => isAccepted(file, accept))) return setError(typeError(acceptLabel));
    if (chosen.some((file) => file.size > maxSizeBytes)) return setError(sizeError(describeSize(maxSizeBytes)));
    setError(null);
    setLastName(chosen.map((file) => file.name).join(", "));
    if (multiple) onFiles?.(chosen);
    else onFile?.(chosen[0]);
  };

  const onDragOver = (event: DragEvent) => {
    event.preventDefault();
    if (!busy) setDragging(true);
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (!busy) take([...event.dataTransfer.files]);
  };

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={busy}
        data-dragging={dragging}
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
        onClick={() => input.current?.click()}
        onDragEnter={onDragOver}
        onDragOver={onDragOver}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "flex w-full items-center justify-center rounded-lg border-dashed border-input bg-card text-center text-sm text-foreground outline-none transition-colors hover:bg-muted focus-visible:border-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-50 data-[dragging=true]:border-primary data-[dragging=true]:bg-muted",
          compact ? "min-h-12 flex-wrap gap-x-2 border px-4 py-2" : "min-h-32 flex-col gap-2 border-2 p-6",
        )}
      >
        <UploadIcon aria-hidden="true" className={cn("text-muted-foreground", compact ? "size-4" : "size-6")} />
        <span className="font-medium">{label}</span>
        <span id={`${id}-hint`} className="text-muted-foreground">
          {acceptLabel} · {describeSize(maxSizeBytes)} máximo
        </span>
      </button>
      <input
        ref={input}
        type="file"
        hidden
        multiple={multiple}
        accept={accept.join(",")}
        onChange={(event) => {
          take([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />
      {progress !== null && (
        <div className="flex flex-col gap-1 text-sm">
          <span className="truncate">
            {fileName ?? lastName} · {Math.round(progress)} %
          </span>
          <progress
            value={progress}
            max={100}
            aria-label={`${progressLabel} ${fileName ?? lastName ?? ""}`.trim()}
            className={cn(
              "h-2 w-full appearance-none overflow-hidden rounded-full bg-muted",
              "[&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary",
            )}
          />
        </div>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
