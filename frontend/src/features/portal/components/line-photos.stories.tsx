import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { StoryProviders, storyLine } from "@/features/portal/story-providers";
import { LinePhotos } from "./line-photos";

const PHOTO = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#dfe7ef"/></svg>',
)}`;

const withPhoto = storyLine({ photos: { front: PHOTO, back: null } });

const meta = {
  title: "Features/Portal/LinePhotos",
  component: LinePhotos,
  args: { line: storyLine(), editing: false },
  decorators: [(Story) => <StoryProviders><div className="max-w-[640px]"><Story /></div></StoryProviders>],
} satisfies Meta<typeof LinePhotos>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Empty: Story = {};

export const WithPhoto: Story = { args: { line: withPhoto, editing: true } };
export const WithPhotoDark: Story = { ...WithPhoto, ...dark };
