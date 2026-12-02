import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { NAV_GROUPS, type NavGroup } from "@/features/shell/nav";
import { DesktopSidebar } from "./desktop-sidebar";

function Example({ groups, collapsed = false }: { groups: readonly NavGroup[]; collapsed?: boolean }) {
  const [isCollapsed, setCollapsed] = useState(collapsed);
  return (
    <div className="flex h-[36rem]">
      <DesktopSidebar groups={groups} pathname="/records/4127" collapsed={isCollapsed} onCollapsedChange={setCollapsed} />
    </div>
  );
}

const PRODUCTION_ONLY = NAV_GROUPS.filter((group) => group.id === "production");

const meta = {
  title: "Features/Shell/Sidebar",
  component: DesktopSidebar,
  decorators: [
    (Story) => (
      <TooltipProvider>
        <Story />
      </TooltipProvider>
    ),
  ],
  args: { groups: NAV_GROUPS, pathname: "/records", collapsed: false, onCollapsedChange: () => {} },
} satisfies Meta<typeof DesktopSidebar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** An admin's sidebar, with Pedidos active (/records/4127). */
export const Expanded: Story = { render: () => <Example groups={NAV_GROUPS} /> };

export const Collapsed: Story = { render: () => <Example groups={NAV_GROUPS} collapsed /> };

export const OneGroup: Story = { render: () => <Example groups={PRODUCTION_ONLY} /> };

export const Empty: Story = { render: () => <Example groups={[]} /> };
