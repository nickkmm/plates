import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { initialPortalPedidoState } from "@/features/portal/context/portal-pedido-context";
import { emptyDraft } from "@/features/portal/schemas";
import { STORY_LINES, StoryProviders, storyLine } from "@/features/portal/story-providers";
import { PedidoEditor } from "./pedido-editor";

const meta = {
  title: "Features/Portal/PedidoEditor",
  component: PedidoEditor,
  decorators: [(Story) => <div className="max-w-[640px]"><Story /></div>],
} satisfies Meta<typeof PedidoEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  decorators: [(Story) => <StoryProviders><Story /></StoryProviders>],
};

export const OneLine: Story = {
  decorators: [(Story) => <StoryProviders lines={[storyLine()]}><Story /></StoryProviders>],
};

export const ManyLines: Story = {
  decorators: [(Story) => <StoryProviders lines={STORY_LINES}><Story /></StoryProviders>],
};

export const Warnings: Story = {
  decorators: [
    (Story) => (
      <StoryProviders lines={[storyLine({ warnings: ["Ya la enviaste en el P-0231"] })]}>
        <Story />
      </StoryProviders>
    ),
  ],
};

export const Saved: Story = {
  decorators: [
    (Story) => (
      <StoryProviders lines={STORY_LINES} state={{ ...initialPortalPedidoState, save: "saved" }}>
        <Story />
      </StoryProviders>
    ),
  ],
};

export const Saving: Story = {
  decorators: [
    (Story) => (
      <StoryProviders lines={STORY_LINES} state={{ ...initialPortalPedidoState, save: "saving" }}>
        <Story />
      </StoryProviders>
    ),
  ],
};

export const FieldErrors: Story = {
  decorators: [
    (Story) => (
      <StoryProviders
        state={{
          ...initialPortalPedidoState,
          newLine: { draft: emptyDraft(), touched: {}, serverErrors: { city: "No conocemos esa ciudad." }, submitted: true },
        }}
      >
        <Story />
      </StoryProviders>
    ),
  ],
};

export const Editing: Story = {
  decorators: [
    (Story) => (
      <StoryProviders
        lines={STORY_LINES}
        state={{
          ...initialPortalPedidoState,
          editing: { lineId: 1, draft: { ...emptyDraft(), plate_type: "CARRO PARTICULAR", plate_number: "ABC123", city: "CALI" }, touched: {}, serverErrors: {}, submitted: false },
        }}
      >
        <Story />
      </StoryProviders>
    ),
  ],
};
