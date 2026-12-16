"use client";

import { type ReactNode, useId } from "react";
import { SkeletonText } from "@/components/skeleton-variants";
import { BlockBoundary } from "@/features/dashboard/components/block-boundary";
import { BlockError } from "@/features/dashboard/components/block-error";

export type BlockState = {
  /** The request hasn't answered yet. */
  loading: boolean;
  /** The first load failed, so there is nothing to show. */
  failed: boolean;
  onRetry: () => void;
};

type BlockContentProps<T> = BlockState & {
  /** The block's part of the answer; absent when the API left it out. */
  value: T | undefined;
  skeleton: ReactNode;
  /** Returns the element that draws the value, so an error in it stays in the block. */
  children: (value: T) => ReactNode;
};

/** A block's skeleton, error or content, in its own error boundary. */
export function BlockContent<T>({ loading, failed, onRetry, value, skeleton, children }: BlockContentProps<T>) {
  if (failed) return <BlockError onRetry={onRetry} />;
  if (loading) return skeleton;
  if (value === undefined) return null;
  return <BlockBoundary onRetry={onRetry}>{children(value)}</BlockBoundary>;
}

type DashboardBlockProps<T> = Omit<BlockContentProps<T>, "skeleton"> & {
  title: string;
  description?: string;
  /** The link to the block's screen. */
  action?: ReactNode;
  /** How many lines its skeleton has. */
  lines: number;
};

/** A titled panel of the dashboard; nothing when the API left its value out. */
export function DashboardBlock<T>({ title, description, action, lines, ...content }: DashboardBlockProps<T>) {
  const titleId = useId();
  if (!content.loading && !content.failed && content.value === undefined) return null;
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div>
          <h2 id={titleId} className="text-base font-semibold">
            {title}
          </h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      <BlockContent {...content} skeleton={<SkeletonText lines={lines} label={`Cargando ${title}`} className="gap-4 py-2" />} />
    </section>
  );
}
