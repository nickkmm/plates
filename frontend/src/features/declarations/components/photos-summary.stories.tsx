import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PhotosSummary } from "./photos-summary";
import { STORY_PHOTO } from "./story-fixtures";

const photo = { file: new File([], "foto.jpg", { type: "image/jpeg" }), url: STORY_PHOTO };

const meta = {
  title: "Features/Declarations/PhotosSummary",
  component: PhotosSummary,
  args: {
    cardIndices: [0, 1],
    photos: {
      declarant_id_front: photo,
      declarant_id_back: photo,
      card_0_front: photo,
      card_0_back: photo,
      card_0_used_plates: photo,
      card_1_front: photo,
      card_1_back: photo,
    },
  },
} satisfies Meta<typeof PhotosSummary>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The second card's plates were lost: it has no used-plates photo. */
export const TwoCards: Story = {};
