import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { CardPhotoThumbnails } from "./card-photo-thumbnails";

const PHOTO = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#dfe7ef"/></svg>',
)}`;

const meta = {
  title: "Components/CardPhotoThumbnails",
  component: CardPhotoThumbnails,
  args: { plate: "ABC123", photos: { front: PHOTO, back: PHOTO } },
} satisfies Meta<typeof CardPhotoThumbnails>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const BothSides: Story = {};
export const BothSidesDark: Story = { ...BothSides, ...dark };

export const OneSide: Story = { args: { photos: { front: PHOTO, back: null } } };
