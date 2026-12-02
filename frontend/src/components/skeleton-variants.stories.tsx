import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { SkeletonBlock, SkeletonTableRows, SkeletonText } from "./skeleton-variants";

const meta = {
  title: "Components/Skeleton",
  component: SkeletonText,
} satisfies Meta<typeof SkeletonText>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Text: Story = { args: { lines: 3 } };

export const TableRows: Story = {
  render: () => (
    <div role="status" className="rounded-lg border bg-card">
      <span className="sr-only">Cargando</span>
      <table aria-hidden="true" className="w-full">
        <tbody>
          <SkeletonTableRows rows={5} columns={4} />
        </tbody>
      </table>
    </div>
  ),
};

export const Block: Story = { render: () => <SkeletonBlock className="max-w-xl" /> };
