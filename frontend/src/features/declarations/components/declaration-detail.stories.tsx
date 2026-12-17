import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { TooltipProvider } from "@/components/ui/tooltip";
import { DeclarationDetail } from "./declaration-detail";
import { ReviewBar } from "./review-bar";
import { APPROVED, FLAGGED_CARD, storyCard, storyDeclaration } from "./story-fixtures";

const review = (
  <ReviewBar
    declarationId={12}
    note=""
    onNoteChange={fn()}
    onApprove={fn()}
    rejectOpen={false}
    onRejectOpenChange={fn()}
    onReject={fn()}
    saving={false}
  />
);

const meta = {
  title: "Features/Declarations/DeclarationDetail",
  component: DeclarationDetail,
  args: {
    declaration: storyDeclaration(),
    canOpenCustomers: true,
    review,
    reassignIds: new Set<number>(),
    onReassignChange: fn(),
    onNotarizedChange: fn(),
    saving: false,
  },
  decorators: [(Story) => <TooltipProvider><div className="max-w-3xl"><Story /></div></TooltipProvider>],
} satisfies Meta<typeof DeclarationDetail>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

/** Pending, one card, no flags. */
export const Pending: Story = {};
export const PendingDark: Story = { ...Pending, ...dark };

/** Pending and held by one of three cards, as a GESTOR. */
export const Held: Story = {
  args: {
    declaration: storyDeclaration({
      acting_as: "GESTOR",
      review_flags: ["card_other_owner"],
      cards: [storyCard(1), FLAGGED_CARD, storyCard(3, { plate_quantity: 1 })],
      plate_total: 5,
    }),
    reassignIds: new Set([102]),
  },
};
export const HeldDark: Story = { ...Held, ...dark };

export const Conflict: Story = { args: { banner: "La tarjeta 2 (placa XYZ98D) ya existe a nombre de otro cliente." } };
export const ConflictDark: Story = { ...Conflict, ...dark };

/** Approved and ready for its order: Crear pedido and the optional PDF. */
export const Approved: Story = { args: { declaration: APPROVED } };
export const ApprovedDark: Story = { ...Approved, ...dark };

/** Without customers.manage: the names are plain text. */
export const WithoutCustomers: Story = { args: { declaration: APPROVED, canOpenCustomers: false } };
export const WithoutCustomersDark: Story = { ...WithoutCustomers, ...dark };

export const Rejected: Story = {
  args: {
    declaration: storyDeclaration({
      status: "rejected",
      stage: "rejected",
      reviewed_at: "2026-12-15T13:00:00Z",
      reviewed_by: "ana",
      review_note: "La placa no corresponde a la tarjeta de propiedad.",
    }),
  },
};
export const RejectedDark: Story = { ...Rejected, ...dark };

export const Attended: Story = {
  args: { declaration: { ...APPROVED, stage: "attended", attended_order: { id: 77, order_number: "8123", production_status: "ready" } } },
};
export const AttendedDark: Story = { ...Attended, ...dark };

export const NoFiles: Story = {
  args: {
    declaration: storyDeclaration({
      files: { signature: null, notarized_pdf: null, id_front: null, id_back: null },
      photos_zip_url: null,
      cards: [storyCard(1, { photos: { front: null, back: null, used_plates: null } })],
    }),
  },
};
export const NoFilesDark: Story = { ...NoFiles, ...dark };
