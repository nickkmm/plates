import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PhotoField } from "./photo-field";

const PHOTO = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#dfe7ef"/></svg>',
)}`;

const meta = {
  title: "Components/PhotoField",
  component: PhotoField,
  args: { id: "card-front", label: "Tarjeta (frente)", busy: false, onChoose: () => {} },
} satisfies Meta<typeof PhotoField>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Empty: Story = {};
export const EmptyDark: Story = { ...Empty, ...dark };

export const Uploading: Story = { args: { busy: true, disabled: true, status: "Subiendo la foto" } };
export const UploadingDark: Story = { ...Uploading, ...dark };

export const Filled: Story = { args: { src: PHOTO, status: "Foto guardada", onRemove: () => {} } };
export const FilledDark: Story = { ...Filled, ...dark };

export const Refused: Story = { args: { error: "La foto pesa más de 5 MB. Toma otra o elige una más liviana." } };
export const RefusedDark: Story = { ...Refused, ...dark };
