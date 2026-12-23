import { cn } from "cn";
import type { ReactNode } from "react";

export type StatusTone = "neutral" | "success" | "warning" | "danger" | "info";

const TONE_COLORS: Record<StatusTone, string> = {
  neutral: "text-gray-500",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
  info: "text-info",
};

const TONE_SHAPES: Record<StatusTone, ReactNode> = {
  neutral: <circle cx="8" cy="8" r="5.75" fill="none" stroke="currentColor" strokeWidth="1.5" />,
  success: (
    <>
      <circle cx="8" cy="8" r="6.5" fill="currentColor" />
      <path d="m5 8.2 2.1 2.1L11 6.2" fill="none" className="stroke-card" strokeWidth="1.6" />
    </>
  ),
  warning: (
    <>
      <rect x="3.1" y="3.1" width="9.8" height="9.8" rx="1.5" transform="rotate(45 8 8)" fill="currentColor" />
      <path d="M8 4.8v3.7M8 10.2v1.3" className="stroke-card" strokeWidth="1.6" />
    </>
  ),
  danger: (
    <>
      <path d="M5.3 1.5h5.4l3.8 3.8v5.4l-3.8 3.8H5.3l-3.8-3.8V5.3z" fill="currentColor" />
      <path d="M4.8 8h6.4" className="stroke-card" strokeWidth="1.8" />
    </>
  ),
  info: (
    <>
      <rect x="2" y="2" width="12" height="12" rx="2" fill="currentColor" />
      <path d="M5 8h6M8.5 5.5 11 8l-2.5 2.5" fill="none" className="stroke-card" strokeWidth="1.6" />
    </>
  ),
};

export function SignFrame({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={cn("size-4 shrink-0", className)}>
      {children}
    </svg>
  );
}

export function StatusSign({ tone, className }: { tone: StatusTone; className?: string }) {
  return <SignFrame className={cn(TONE_COLORS[tone], className)}>{TONE_SHAPES[tone]}</SignFrame>;
}
