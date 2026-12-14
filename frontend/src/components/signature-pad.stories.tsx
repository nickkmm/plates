import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { within } from "storybook/test";
import { SignaturePad } from "./signature-pad";

// Draws a stroke across the pad with real pointer events.
function sign(canvasElement: HTMLElement) {
  const pad = within(canvasElement).getByRole("img");
  const rect = pad.getBoundingClientRect();
  const path = [
    [0.1, 0.6], [0.18, 0.35], [0.24, 0.62], [0.32, 0.3], [0.4, 0.66],
    [0.5, 0.4], [0.58, 0.58], [0.68, 0.45], [0.8, 0.55], [0.9, 0.5],
  ];
  const fire = (type: string, [x, y]: number[]) =>
    pad.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        isPrimary: true,
        pointerId: 1,
        pointerType: "mouse",
        clientX: rect.left + x * rect.width,
        clientY: rect.top + y * rect.height,
      }),
    );
  fire("pointerdown", path[0]);
  path.slice(1).forEach((point) => fire("pointermove", point));
  fire("pointerup", path[path.length - 1]);
}

const meta = {
  title: "Components/SignaturePad",
  component: SignaturePad,
  args: {
    label: "Firma de quien recibe",
    clearLabel: "Borrar firma",
    description: "Firma a mano en el recuadro con el dedo, un lápiz o el mouse.",
  },
  decorators: [
    (Story) => (
      <div className="w-full max-w-lg">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SignaturePad>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const Signed: Story = {
  play: async ({ canvasElement }) => sign(canvasElement),
};

// Locks the pad once the stroke ends, as a screen does while it sends it.
export const Disabled: Story = {
  render: function Render(args) {
    const [locked, setLocked] = useState(false);
    return (
      <div onPointerUp={() => setLocked(true)}>
        <SignaturePad {...args} disabled={locked} />
      </div>
    );
  },
  play: async ({ canvasElement }) => sign(canvasElement),
};

export const Dark: Story = {
  globals: { theme: "dark" },
  play: async ({ canvasElement }) => sign(canvasElement),
};

export const Narrow: Story = {
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => sign(canvasElement),
};
