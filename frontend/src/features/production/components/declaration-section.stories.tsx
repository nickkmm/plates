import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DeclarationSection } from "./declaration-section";
import { storyCard, storyDeclaration } from "./story-fixtures";

// The photos come from /api, which Storybook doesn't serve: the thumbnails
// show their failed state here (PhotoThumbnail's stories show a loaded one).
const meta = {
  title: "Features/Production/DeclarationSection",
  component: DeclarationSection,
  decorators: [(Story) => <div className="max-w-md"><Story /></div>],
  args: { declaration: storyDeclaration(12), canDownloadPdf: false },
} satisfies Meta<typeof DeclarationSection>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const OneCard: Story = {};
export const OneCardDark: Story = { ...OneCard, ...dark };

export const LossAndPdf: Story = {
  args: {
    canDownloadPdf: true,
    declaration: storyDeclaration(12, {
      cards: [
        storyCard(1),
        storyCard(2, { plate_number: "XYZ98D", vehicle_type: "MOTO PARTICULAR", reason: "PÉRDIDA", is_loss: true, has_back: false, has_used_plates: false }),
      ],
    }),
  },
};
export const LossAndPdfDark: Story = { ...LossAndPdf, ...dark };

export const WithoutPhotos: Story = {
  args: {
    declaration: storyDeclaration(12, {
      has_id_front: false,
      has_id_back: false,
      declarant_phone: null,
      cards: [storyCard(1, { has_front: false, has_back: false, has_used_plates: false, engine_number: null })],
    }),
  },
};
export const WithoutPhotosDark: Story = { ...WithoutPhotos, ...dark };
