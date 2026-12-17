import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { userEvent, within } from "storybook/test";
import { PhotoThumbnail } from "./photo-thumbnail";

// A drawn card, so the story needs no server.
const PHOTO = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#dfe7ef"/><rect x="40" y="40" width="560" height="320" rx="16" fill="#fff" stroke="#8aa"/><text x="80" y="120" font-size="36" font-family="sans-serif">TARJETA DE PROPIEDAD</text></svg>',
)}`;

const meta = {
  title: "Components/PhotoThumbnail",
  component: PhotoThumbnail,
  args: { src: PHOTO, label: "Tarjeta de propiedad 1, frente" },
} satisfies Meta<typeof PhotoThumbnail>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Loaded: Story = {};
export const LoadedDark: Story = { ...Loaded, ...dark };

export const Zoomed: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Tarjeta de propiedad 1, frente" }));
  },
};
export const ZoomedDark: Story = { ...Zoomed, ...dark };

/** Zoomed to 200 %: the photo scrolls inside its frame. */
export const ZoomedIn: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Tarjeta de propiedad 1, frente" }));
    const dialog = within(canvasElement.ownerDocument.body).getByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Acercar" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Acercar" }));
  },
};
export const ZoomedInDark: Story = { ...ZoomedIn, ...dark };

export const Failed: Story = { args: { src: "/no-such-photo.jpg", label: "Cédula, frente" } };
export const FailedDark: Story = { ...Failed, ...dark };
