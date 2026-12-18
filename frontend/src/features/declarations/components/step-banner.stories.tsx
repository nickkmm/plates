import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { StepBanner } from "./step-banner";
import { withForm } from "./story-form";

const meta = {
  title: "Features/Declarations/StepBanner",
  component: StepBanner,
} satisfies Meta<typeof StepBanner>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithProblem: Story = {
  decorators: [withForm({ banner: "Recibimos varias declaraciones desde tu conexión. Inténtalo de nuevo más tarde o acércate al mostrador de INGSE." })],
};

export const NoProblem: Story = { decorators: [withForm()] };
