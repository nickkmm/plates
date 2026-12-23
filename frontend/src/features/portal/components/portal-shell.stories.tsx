import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ThemeProvider } from "next-themes";
import { StoryProviders } from "@/features/portal/story-providers";
import { PortalShell } from "./portal-shell";

const meta = {
  title: "Features/Portal/PortalShell",
  component: PortalShell,
  args: { children: <p>Contenido del portal</p> },
  parameters: { layout: "fullscreen", nextjs: { appDirectory: true, navigation: { pathname: "/portal" } } },
  decorators: [
    (Story) => (
      <ThemeProvider attribute="class">
        <StoryProviders>
          <Story />
        </StoryProviders>
      </ThemeProvider>
    ),
  ],
} satisfies Meta<typeof PortalShell>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
