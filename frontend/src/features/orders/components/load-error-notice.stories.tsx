import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { LoadErrorNotice } from "./load-error-notice";

const meta = {
  title: "Features/Orders/LoadErrorNotice",
  component: LoadErrorNotice,
  args: { message: "No pudimos cargar las tarifas. Escribe el valor o reintenta.", onRetry: fn() },
} satisfies Meta<typeof LoadErrorNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Failed: Story = {};

export const Retrying: Story = { args: { retrying: true } };
