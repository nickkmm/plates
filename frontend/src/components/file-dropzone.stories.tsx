import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fireEvent, within } from "storybook/test";
import { FileDropzone } from "./file-dropzone";

const MB = 1024 * 1024;

// Drops a real file of `size` bytes on the zone.
function drop(canvasElement: HTMLElement, name: string, type: string, size: number) {
  const dataTransfer = new DataTransfer();
  dataTransfer.items.add(new File([new Uint8Array(size)], name, { type }));
  within(canvasElement)
    .getByRole("button")
    .dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }));
}

const meta = {
  title: "Components/FileDropzone",
  component: FileDropzone,
  args: {
    accept: ["application/pdf", ".xlsx"],
    acceptLabel: "PDF o Excel",
    maxSizeBytes: 10 * MB,
    onFile: () => {},
  },
  decorators: [
    (Story) => (
      <div className="w-96">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FileDropzone>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {};

export const Compact: Story = { args: { compact: true, label: "Importar Excel", acceptLabel: ".xlsx" } };

export const DragOver: Story = {
  play: async ({ canvasElement }) => {
    fireEvent.dragEnter(within(canvasElement).getByRole("button"));
  },
};

export const WrongTypeRejected: Story = {
  play: async ({ canvasElement }) => {
    drop(canvasElement, "foto.png", "image/png", 2000);
  },
};

export const TooLargeRejected: Story = {
  play: async ({ canvasElement }) => {
    drop(canvasElement, "pedido.pdf", "application/pdf", 12 * MB);
  },
};

export const Uploading: Story = { args: { progress: 45, fileName: "pedido-4127.pdf" } };

export const Disabled: Story = { args: { disabled: true } };

export const RefusedByTheScreen: Story = {
  args: { error: "No pudimos leer el archivo. Revisa que sea el pedido en PDF o Excel e intenta de nuevo." },
};
