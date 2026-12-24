import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { StoryProviders, storyLine } from "@/features/portal/story-providers";
import { LinePhotoField } from "./line-photo-field";

const PHOTO = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#dfe7ef"/></svg>',
)}`;

const withPhoto = storyLine({ photos: { front: PHOTO, back: null } });

const meta = {
  title: "Features/Portal/LinePhotoField",
  component: LinePhotoField,
  args: { line: storyLine(), side: "front" as const },
  decorators: [(Story) => <StoryProviders><div className="max-w-[640px]"><Story /></div></StoryProviders>],
} satisfies Meta<typeof LinePhotoField>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Empty: Story = {};

export const WithPhoto: Story = { args: { line: withPhoto } };
export const WithPhotoDark: Story = { ...WithPhoto, ...dark };
