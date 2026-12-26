import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { Button } from "@/components/ui/button";
import type { PortalUser } from "../schemas";
import { PortalUsersList } from "./portal-users-list";

function user(id: number, username: string, changes: Partial<PortalUser> = {}): PortalUser {
  return {
    id,
    username,
    active: true,
    created_at: "2026-12-01T15:00:00Z",
    must_change_password: false,
    last_login_at: "2026-12-15T19:42:00Z",
    invitation_pending: false,
    ...changes,
  };
}

const meta = {
  title: "Features/Customers/PortalUsersList",
  component: PortalUsersList,
  args: { users: [], onRetry: fn(), onToggleActive: fn(), onInviteAgain: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PortalUsersList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loading: Story = { args: { loading: true } };

export const ErrorState: Story = {
  name: "Error",
  args: { error: "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo." },
};

export const Empty: Story = {
  args: {
    emptyAction: (
      <Button variant="ghost" size="sm">
        Invitar al primer usuario
      </Button>
    ),
  },
};

export const OneUser: Story = { args: { users: [user(1, "gestor.ana")] } };

export const ManyUsers: Story = {
  args: {
    users: [
      user(1, "gestor.ana"),
      user(2, "gestor.luis", { last_login_at: null, must_change_password: true }),
      user(3, "gestor.marta", { active: false }),
    ],
  },
};

export const LongUsername: Story = {
  args: { users: [user(1, "coordinacion.tramites_vehiculares-suroccidente.palmira")] },
  globals: { viewport: { value: "mobile1" } },
};

export const Inactive: Story = { args: { users: [user(1, "gestor.marta", { active: false })] } };

export const MustChangePassword: Story = {
  args: { users: [user(1, "gestor.luis", { last_login_at: null, must_change_password: true })] },
};

export const InvitationPending: Story = {
  args: {
    users: [
      user(1, "ana@tramites.example", { last_login_at: null, must_change_password: true, invitation_pending: true }),
    ],
  },
};

export const TogglePending: Story = { args: { users: [user(1, "gestor.ana")], pendingUserId: 1 } };
