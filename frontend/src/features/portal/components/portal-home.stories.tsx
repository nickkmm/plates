import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PortalHome } from "./portal-home";

const meta = {
  title: "Features/Portal/PortalHome",
  component: PortalHome,
  args: { customerName: "TRANSPORTES DEL VALLE S.A.S." },
  decorators: [
    (Story) => (
      <div className="max-w-sm">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PortalHome>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const LongName: Story = {
  args: { customerName: "COOPERATIVA DE TRANSPORTADORES ESPECIALES DEL SUROCCIDENTE COLOMBIANO LTDA" },
};
