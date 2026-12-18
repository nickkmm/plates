import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { TurnstileWidget } from "./turnstile-widget";

// Cloudflare's test site key, which always passes.
const meta = {
  title: "Features/Declarations/TurnstileWidget",
  component: TurnstileWidget,
  args: { siteKey: "1x00000000000000000000AA", attempts: 0, missing: false, onResponse: fn() },
} satisfies Meta<typeof TurnstileWidget>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Missing: Story = { args: { missing: true } };

/** Cloudflare's test site key that always fails. */
export const Failed: Story = { args: { siteKey: "3x00000000000000000000FF" } };
