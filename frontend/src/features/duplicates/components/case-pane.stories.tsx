import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { ApiError } from "@/lib/api/errors";
import { CasePane } from "./case-pane";
import * as cases from "./case-story-fixtures";

const meta = {
  title: "Features/Duplicates/CasePane",
  component: CasePane,
  args: {
    reviewCase: cases.INVALID_NUMBER,
    cities: ["PALMIRA", "CALI"],
    canManageCustomers: true,
    canDeleteOrders: true,
    act: fn(),
    clearError: fn(),
    saving: false,
    error: null,
  },
  decorators: [(Story) => <div className="flex flex-col gap-4"><Story /></div>],
} satisfies Meta<typeof CasePane>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const InvalidNumber: Story = {};
export const InvalidNumberDark: Story = { ...InvalidNumber, ...dark };

export const RepeatedNumber: Story = { args: { reviewCase: cases.REPEATED_NUMBER } };
export const RepeatedNumberDark: Story = { ...RepeatedNumber, ...dark };

export const UnknownCity: Story = { args: { reviewCase: cases.UNKNOWN_CITY } };
export const UnknownCityDark: Story = { ...UnknownCity, ...dark };

export const PlateQuantity: Story = { args: { reviewCase: cases.PLATE_QUANTITY } };
export const PlateQuantityDark: Story = { ...PlateQuantity, ...dark };

export const SharedDocument: Story = { args: { reviewCase: cases.SHARED_DOCUMENT } };
export const SharedDocumentDark: Story = { ...SharedDocument, ...dark };

export const InvalidPhone: Story = { args: { reviewCase: cases.INVALID_PHONE } };
export const InvalidPhoneDark: Story = { ...InvalidPhone, ...dark };

export const WithoutCustomerPermission: Story = { args: { reviewCase: cases.SHARED_DOCUMENT, canManageCustomers: false } };
export const WithoutCustomerPermissionDark: Story = { ...WithoutCustomerPermission, ...dark };

export const Failed: Story = { args: { error: new ApiError(409, "order_delivered", "Este pedido ya se entregó con firma y no se puede eliminar.") } };
export const FailedDark: Story = { ...Failed, ...dark };

export const Saving: Story = { args: { saving: true } };
export const SavingDark: Story = { ...Saving, ...dark };
