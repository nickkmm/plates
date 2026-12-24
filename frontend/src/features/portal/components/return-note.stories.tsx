import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ReturnNote } from "./return-note";

const meta = {
  title: "Features/Portal/ReturnNote",
  component: ReturnNote,
  args: { note: "Revisa la ciudad de la placa ABC123." },
  decorators: [(Story) => <div className="max-w-[640px]"><Story /></div>],
} satisfies Meta<typeof ReturnNote>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OneLine: Story = {};

export const ManyLines: Story = { args: { note: "Revisa la ciudad de la placa ABC123.\nLa placa KWD91G ya no se produce." } };

export const WithoutNote: Story = { args: { note: null } };
