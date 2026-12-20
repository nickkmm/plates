import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ThemeProvider } from "next-themes";
import { TooltipProvider } from "@/components/ui/tooltip";
import { NAV_GROUPS } from "@/features/shell/nav";
import { MobileNav } from "./mobile-nav";
import { SearchButton } from "./search-button";
import { TopBar } from "@/components/top-bar";
import { UserMenu } from "@/components/user-menu";

// The theme toggle needs next-themes, as in its own story.
const meta = {
  title: "Features/Shell/TopBar",
  component: TopBar,
  decorators: [
    (Story) => (
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </ThemeProvider>
    ),
  ],
  args: {
    menu: <MobileNav groups={NAV_GROUPS} pathname="/orders" />,
    search: <SearchButton keys={["Ctrl", "K"]} onClick={() => {}} />,
    userMenu: <UserMenu username="ana" onLogout={() => {}} />,
  },
} satisfies Meta<typeof TopBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SignedIn: Story = {};

export const Narrow: Story = { globals: { viewport: { value: "mobile1" } } };

/** While the session loads: no menu, search or user. */
export const Loading: Story = { args: { menu: undefined, search: undefined, userMenu: undefined } };
