import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { DeclarationList } from "./declaration-list";
import { ATTENDED_SUMMARY, MANY_CARDS_SUMMARY, storySummary } from "./story-fixtures";

const meta = {
  title: "Features/Declarations/DeclarationList",
  component: DeclarationList,
  args: {
    items: [storySummary(12), MANY_CARDS_SUMMARY, ATTENDED_SUMMARY],
    selectedId: 14,
    loading: false,
    error: null,
    onRetry: fn(),
    filtered: false,
    onClearFilters: fn(),
    onSelect: fn(),
    onOpen: fn(),
  },
  decorators: [(Story) => <div className="max-w-96"><Story /></div>],
} satisfies Meta<typeof DeclarationList>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Rows: Story = {};
export const RowsDark: Story = { ...Rows, ...dark };

export const OneRow: Story = { args: { items: [storySummary(12)], selectedId: null } };
export const OneRowDark: Story = { ...OneRow, ...dark };

export const Loading: Story = { args: { loading: true } };
export const LoadingDark: Story = { ...Loading, ...dark };

export const Empty: Story = { args: { items: [] } };
export const EmptyDark: Story = { ...Empty, ...dark };

export const NoMatch: Story = { args: { items: [], filtered: true } };
export const NoMatchDark: Story = { ...NoMatch, ...dark };

export const Failed: Story = { args: { error: "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo." } };
export const FailedDark: Story = { ...Failed, ...dark };
