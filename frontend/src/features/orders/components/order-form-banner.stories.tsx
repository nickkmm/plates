import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { OrderFormBanner } from "./order-form-banner";

const ATTENDED = "La declaración #3 ya fue atendida por el pedido 4127. Abre ese pedido para revisarla.";

const meta = {
  title: "Features/Orders/OrderFormBanner",
  component: OrderFormBanner,
  args: {
    banner: { kind: "loaded", declarationId: null, notices: [] },
    onRetry: fn(),
    canViewOrders: true,
    canReviewDeclarations: true,
  },
  decorators: [
    (Story) => (
      <div className="max-w-2xl">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof OrderFormBanner>;

export default meta;
type Story = StoryObj<typeof meta>;

export const LoadedFromFile: Story = {};

export const LoadedWithNotices: Story = {
  args: {
    banner: {
      kind: "loaded",
      declarationId: null,
      notices: ["La fecha del archivo (12/12/2027) es futura. Corrígela antes de guardar.", "Revisa el total del pedido."],
    },
  },
};

export const LoadedFromDeclaration: Story = { args: { banner: { kind: "loaded", declarationId: 3, notices: [] } } };

export const DeclarationAsText: Story = {
  args: { ...LoadedFromDeclaration.args, canReviewDeclarations: false },
};

export const DeclarationAttended: Story = {
  args: {
    banner: { kind: "declaration_refused", message: ATTENDED, attendedOrder: { id: 41, order_number: "4127" }, unlinked: false },
  },
};

export const RefusedOnSave: Story = {
  args: {
    banner: { kind: "declaration_refused", message: ATTENDED, attendedOrder: { id: 41, order_number: "4127" }, unlinked: true },
  },
};

export const NotFound: Story = {
  args: {
    banner: { kind: "error", message: "No encontramos esa declaración. Búscala en la lista de declaraciones e intenta de nuevo." },
  },
};

export const NetworkFailure: Story = {
  args: {
    banner: {
      kind: "error",
      message: "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.",
      retry: true,
    },
  },
};

export const Retrying: Story = { args: { ...NetworkFailure.args, retrying: true } };
