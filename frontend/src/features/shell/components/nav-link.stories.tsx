import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { FileSignatureIcon } from "lucide-react";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { NavItem } from "@/features/shell/nav";
import { NavLink } from "./nav-link";

const DECLARATIONS: NavItem = {
  id: "declarations",
  label: "Declaraciones",
  href: "/declarations",
  permission: "declarations.review",
  icon: FileSignatureIcon,
  legacy: false,
  countLabel: "por revisar",
};

const meta = {
  title: "Features/Shell/NavLink",
  component: NavLink,
  args: { item: DECLARATIONS, active: false, count: 3 },
  decorators: [
    (Story) => (
      <TooltipProvider>
        <ul className="w-64">
          <li>
            <Story />
          </li>
        </ul>
      </TooltipProvider>
    ),
  ],
} satisfies Meta<typeof NavLink>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const WithCount: Story = {};
export const WithCountDark: Story = { ...WithCount, ...dark };

export const ActiveWithCount: Story = { args: { active: true, count: 128 } };
export const ActiveWithCountDark: Story = { ...ActiveWithCount, ...dark };

/** Nothing waits: no chip. */
export const Zero: Story = { args: { count: 0 } };
export const ZeroDark: Story = { ...Zero, ...dark };

/** The icon rail: the chip sits on the icon. */
export const Collapsed: Story = {
  args: { collapsed: true },
  decorators: [(Story) => <div className="w-[4.25rem]"><Story /></div>],
};
export const CollapsedDark: Story = { ...Collapsed, ...dark };
