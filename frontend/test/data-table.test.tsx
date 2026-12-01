import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createDataTableColumnHelper, DataTable } from "@/components/data-table";

type Item = { id: string; name: string; amount: number };

const helper = createDataTableColumnHelper<Item>();
const columns = helper.columns([
  helper.accessor("name", { header: "Nombre" }),
  helper.accessor("amount", { header: "Valor" }),
]);
const data: Item[] = [
  { id: "a", name: "Beta", amount: 2 },
  { id: "b", name: "Alfa", amount: 3 },
  { id: "c", name: "Gama", amount: 1 },
];

function bodyRows() {
  return screen.getAllByRole("row").slice(1);
}

function names() {
  return bodyRows().map((row) => within(row).getAllByRole("cell").at(-2)?.textContent);
}

describe("DataTable", () => {
  it("sorts by a header and reports the order with aria-sort", () => {
    render(<DataTable label="Lista" columns={columns} data={data} getRowId={(row) => row.id} />);

    const header = screen.getByRole("columnheader", { name: "Nombre" });
    expect(header).toHaveAttribute("aria-sort", "none");
    expect(names()).toEqual(["Beta", "Alfa", "Gama"]);

    fireEvent.click(within(header).getByRole("button", { name: "Nombre" }));
    expect(header).toHaveAttribute("aria-sort", "ascending");
    expect(names()).toEqual(["Alfa", "Beta", "Gama"]);

    fireEvent.click(within(header).getByRole("button", { name: "Nombre" }));
    expect(header).toHaveAttribute("aria-sort", "descending");
    expect(names()).toEqual(["Gama", "Beta", "Alfa"]);
  });

  it("calls onRowClick on a click and on Enter", () => {
    const onRowClick = vi.fn();
    render(<DataTable label="Lista" columns={columns} data={data} onRowClick={onRowClick} />);

    fireEvent.click(screen.getByText("Alfa"));
    expect(onRowClick).toHaveBeenLastCalledWith(data[1]);

    const row = bodyRows()[2];
    row.focus();
    expect(row).toHaveFocus();
    fireEvent.keyDown(row, { key: "Enter" });
    expect(onRowClick).toHaveBeenLastCalledWith(data[2]);
    expect(onRowClick).toHaveBeenCalledTimes(2);
  });

  it("reports the selected rows, one by one and all at once", () => {
    const onSelectedRowsChange = vi.fn();
    const onRowClick = vi.fn();
    render(
      <DataTable
        label="Lista"
        columns={columns}
        data={data}
        getRowId={(row) => row.id}
        enableRowSelection
        onSelectedRowsChange={onSelectedRowsChange}
        onRowClick={onRowClick}
      />,
    );

    const rowBoxes = screen.getAllByRole("checkbox", { name: "Seleccionar fila" });
    expect(rowBoxes).toHaveLength(3);
    fireEvent.click(rowBoxes[1]);
    expect(onSelectedRowsChange).toHaveBeenLastCalledWith([data[1]]);
    expect(onRowClick).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("checkbox", { name: "Seleccionar todas las filas" }));
    expect(onSelectedRowsChange).toHaveBeenLastCalledWith(data);
  });

  it("renders skeleton rows and a loading status while loading", () => {
    render(<DataTable label="Lista" columns={columns} data={data} loading loadingRows={4} />);

    expect(screen.queryByText("Alfa")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Cargando");
    expect(screen.getByRole("table", { name: "Lista" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getAllByRole("row", { hidden: true })).toHaveLength(1 + 4);
  });

  it("shows the empty slot when there are no rows", () => {
    render(<DataTable label="Lista" columns={columns} data={[]} empty={<p>Sin resultados</p>} />);

    expect(screen.getByText("Sin resultados")).toBeInTheDocument();
  });

  it("shows the error slot instead of the rows", () => {
    render(
      <DataTable label="Lista" columns={columns} data={data} error={<p>No pudimos cargar la lista</p>} />,
    );

    expect(screen.getByText("No pudimos cargar la lista")).toBeInTheDocument();
    expect(screen.queryByText("Alfa")).not.toBeInTheDocument();
  });
});
