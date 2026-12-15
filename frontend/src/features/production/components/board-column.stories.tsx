import { DndContext } from "@dnd-kit/core";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { BoardColumn } from "./board-column";
import { OrderCard } from "./order-card";
import { TODAY, dayFromToday, storyOrder } from "./story-fixtures";

const cards = (count: number) =>
  Array.from({ length: count }, (_, index) => (
    <li key={index}>
      <OrderCard order={storyOrder(index + 1, { delivery_date: dayFromToday(index - 1) })} today={TODAY} />
    </li>
  ));

// A column is a drop target, so it renders inside the board's DndContext.
const meta = {
  title: "Features/Production/BoardColumn",
  component: BoardColumn,
  args: { status: "pending", count: 0, emptyMessage: "Sin pedidos por realizar" },
  decorators: [
    (Story) => (
      <NuqsTestingAdapter>
        <DndContext>
          <div className="flex max-w-80">
            <Story />
          </div>
        </DndContext>
      </NuqsTestingAdapter>
    ),
  ],
} satisfies Meta<typeof BoardColumn>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Empty: Story = {};
export const EmptyDark: Story = { ...Empty, ...dark };

export const OneCard: Story = { args: { status: "in_progress", count: 1, children: cards(1) } };
export const OneCardDark: Story = { ...OneCard, ...dark };

export const ManyCards: Story = { args: { status: "ready", count: 6, children: cards(6) } };
export const ManyCardsDark: Story = { ...ManyCards, ...dark };
