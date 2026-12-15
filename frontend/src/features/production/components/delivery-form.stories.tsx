import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn, userEvent, within } from "storybook/test";
import { DeliveryDraftProvider } from "../context/delivery-draft-context";
import { type ProductionOrder, notReadyMessage } from "../schemas";
import { DeliveryForm } from "./delivery-form";
import { DeliveryFormFooter } from "./delivery-form-footer";

const plate = (id: number, plate_type: string, plate_number: string | null): ProductionOrder["plates"][number] => ({
  id,
  plate_type,
  plate_number,
  plate_to: null,
  quantity: 1,
  city: null,
  reason: null,
  vehicle_brand: null,
  is_voided: false,
  is_plate_annulled: false,
  is_batch_replacement: false,
  material: null,
});

const ORDER: Pick<ProductionOrder, "order_number" | "customer" | "plates"> = {
  order_number: "8001",
  customer: "TRANSITOS SAS",
  plates: [
    plate(1, "CARRO PARTICULAR", "ABC123"),
    plate(2, "MOTO PÚBLICO", "XYZ99D"),
    plate(3, "REMOLQUE", "R12345"),
    plate(4, "CARRO PARTICULAR", null),
  ],
};

// Draws a stroke across the pad with real pointer events.
function sign(canvasElement: HTMLElement) {
  const pad = within(canvasElement).getByRole("img", { name: "Firma de quien recibe" });
  const rect = pad.getBoundingClientRect();
  const path = [[0.1, 0.6], [0.2, 0.35], [0.3, 0.62], [0.45, 0.3], [0.6, 0.6], [0.8, 0.45], [0.9, 0.5]];
  const fire = (type: string, [x, y]: number[]) =>
    pad.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        isPrimary: true,
        pointerId: 1,
        pointerType: "mouse",
        clientX: rect.left + x * rect.width,
        clientY: rect.top + y * rect.height,
      }),
    );
  fire("pointerdown", path[0]);
  path.slice(1).forEach((point) => fire("pointermove", point));
  fire("pointerup", path[path.length - 1]);
}

type StoryArgs = React.ComponentProps<typeof DeliveryForm> & { ready?: boolean };

// The form with the panel's footer under it, both inside the draft they share.
const meta = {
  title: "Features/Production/DeliveryForm",
  component: DeliveryForm,
  args: { order: ORDER, formId: "delivery-form", defaultName: "", onSubmit: fn() },
  render: ({ ready = true, ...args }) => (
    <DeliveryDraftProvider>
      <div className="flex max-w-md flex-col gap-4">
        <DeliveryForm {...args} />
        <div className="flex justify-end gap-2 border-t pt-4">
          <DeliveryFormFooter formId="delivery-form" onCancel={() => {}} pending={args.pending} ready={ready} />
        </div>
      </div>
    </DeliveryDraftProvider>
  ),
} satisfies Meta<StoryArgs>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Empty: Story = {};
export const EmptyDark: Story = { ...Empty, ...dark };

export const Filled: Story = {
  args: { defaultName: "JUAN PEREZ" },
  play: async ({ canvasElement }) => {
    await userEvent.type(within(canvasElement).getByLabelText("Documento (opcional)"), "1032456789");
    sign(canvasElement);
  },
};
export const FilledDark: Story = { ...Filled, ...dark };

export const Submitting: Story = { args: { defaultName: "JUAN PEREZ", pending: true } };
export const SubmittingDark: Story = { ...Submitting, ...dark };

export const Conflict: Story = {
  args: { defaultName: "JUAN PEREZ", banner: notReadyMessage("delivered"), ready: false },
};
export const ConflictDark: Story = { ...Conflict, ...dark };

export const FieldErrors: Story = {
  args: {
    defaultName: "JUAN PEREZ",
    fieldErrors: {
      received_by_document: "El documento de quien recibe puede tener hasta 30 caracteres.",
      signature: "La firma está en blanco. Pide a quien recibe que firme de nuevo.",
    },
  },
};
export const FieldErrorsDark: Story = { ...FieldErrors, ...dark };
