import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { TooltipProvider } from "@/components/ui/tooltip";
import { UserMenu } from "./user-menu";

const meta = {
  title: "Features/Shell/UserMenu",
  component: UserMenu,
  decorators: [
    (Story) => (
      <TooltipProvider>
        <Story />
      </TooltipProvider>
    ),
  ],
  args: { username: "ana", onLogout: () => {} },
} satisfies Meta<typeof UserMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const LongName: Story = { args: { username: "maria.fernanda.restrepo" } };

/** After "Cerrar sesión", while the request runs. */
export const LoggingOut: Story = { args: { pending: true } };
