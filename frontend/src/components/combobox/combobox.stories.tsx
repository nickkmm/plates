import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { userEvent, within } from "storybook/test";
import { useState } from "react";
import { Combobox } from "./combobox";

type Person = { id: string; name: string };

const PEOPLE: Person[] = [
  { id: "1", name: "Ana Gómez" },
  { id: "2", name: "Andrés Ruiz" },
  { id: "3", name: "Transportes del Valle S.A.S." },
];

const findPeople = async (query: string) =>
  PEOPLE.filter((person) => person.name.toLowerCase().includes(query.toLowerCase()));

function Example({
  search = findPeople,
  initial = null,
  open = false,
  create = false,
  errorText,
  error,
  notice,
  required,
}: {
  search?: (query: string) => Promise<Person[]>;
  initial?: Person | null;
  open?: boolean;
  create?: boolean;
  errorText?: string;
  error?: string;
  notice?: string;
  required?: boolean;
}) {
  const [value, setValue] = useState<Person | null>(initial);
  return (
    <div className="w-80">
      <Combobox
        label="Cliente"
        placeholder="Elegir cliente"
        searchPlaceholder="Buscar cliente"
        search={search}
        getOptionLabel={(person) => person.name}
        getOptionValue={(person) => person.id}
        value={value}
        onChange={setValue}
        defaultOpen={open}
        debounceMs={0}
        errorText={errorText}
        error={error}
        notice={notice}
        required={required}
        {...(create && {
          createLabel: (query: string) => `Crear cliente "${query}"`,
          onCreate: (query: string) => setValue({ id: "new", name: query }),
        })}
      />
    </div>
  );
}

// Combobox is generic, so the stories render it through Example instead of args.
const meta = { title: "Components/Combobox" } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = { render: () => <Example /> };

export const Loading: Story = {
  render: () => <Example open search={() => new Promise<Person[]>(() => {})} />,
};

export const Results: Story = { render: () => <Example open /> };

export const Empty: Story = { render: () => <Example open search={async () => []} /> };

export const WithCreateItem: Story = {
  render: () => <Example open create search={async () => []} />,
  play: async () => {
    const input = await within(document.body).findByPlaceholderText("Buscar cliente");
    await userEvent.type(input, "Luis Pérez");
  },
};

export const SearchFailed: Story = {
  render: () => (
    <Example
      open
      create
      search={() => Promise.reject(new Error("down"))}
      errorText="No pudimos buscar. Revisa tu conexión e inténtalo de nuevo."
    />
  ),
};

export const WithError: Story = { render: () => <Example required error="Elige un cliente o crea uno nuevo." /> };

export const WithNotice: Story = {
  render: () => <Example required notice="No pudimos leer el cliente. Elígelo antes de guardar." />,
};

export const Selected: Story = { render: () => <Example initial={PEOPLE[2]} /> };
