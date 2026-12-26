import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import type { PortalInvitation } from "../schemas";
import { PortalInvitationBox } from "./portal-invitation-box";

const INVITATION: PortalInvitation = {
  user: {
    id: 1,
    username: "ana@tramites.example",
    active: true,
    created_at: "2026-12-01T15:00:00Z",
    must_change_password: true,
    last_login_at: null,
    invitation_pending: true,
  },
  link: "https://placas.ingse.co/set-password#ejemplo-de-enlace",
  email_sent: true,
};

const meta = {
  title: "Features/Customers/PortalInvitationBox",
  component: PortalInvitationBox,
  args: { invitation: INVITATION, onCopy: fn(), onDone: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PortalInvitationBox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const EmailSent: Story = {};

export const EmailNotSent: Story = { args: { invitation: { ...INVITATION, email_sent: false } } };

export const Narrow: Story = { globals: { viewport: { value: "mobile1" } } };
