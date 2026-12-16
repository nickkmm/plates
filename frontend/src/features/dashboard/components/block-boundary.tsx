"use client";

import { Component, type ReactNode } from "react";
import { BlockError } from "@/features/dashboard/components/block-error";

type BlockBoundaryProps = { onRetry: () => void; children: ReactNode };

// A block that throws while rendering shows its own error, and the others stay
// on screen. React logs the error; Reintentar asks for the data and draws again.
export class BlockBoundary extends Component<BlockBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <BlockError
        onRetry={() => {
          this.props.onRetry();
          this.setState({ failed: false });
        }}
      />
    );
  }
}
