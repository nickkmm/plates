import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FileDropzone } from "@/components/file-dropzone";

const MB = 1024 * 1024;

function setup() {
  const onFile = vi.fn();
  const { container } = render(
    <FileDropzone
      accept={["application/pdf", ".xlsx"]}
      acceptLabel="PDF o Excel"
      maxSizeBytes={10 * MB}
      onFile={onFile}
    />,
  );
  const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
  return { onFile, input, zone: screen.getByRole("button") };
}

function file(name: string, type: string, size = 100) {
  const result = new File(["x"], name, { type });
  Object.defineProperty(result, "size", { value: size });
  return result;
}

describe("FileDropzone", () => {
  it("refuses a wrong type", () => {
    const { onFile, input } = setup();

    fireEvent.change(input, { target: { files: [file("foto.png", "image/png")] } });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Este tipo de archivo no se admite. Sube un archivo PDF o Excel.",
    );
    expect(onFile).not.toHaveBeenCalled();
  });

  it("refuses a file over the limit", () => {
    const { onFile, zone } = setup();

    fireEvent.drop(zone, {
      dataTransfer: { files: [file("pedido.pdf", "application/pdf", 11 * MB)] },
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "El archivo pesa más de 10 MB. Sube uno más liviano.",
    );
    expect(onFile).not.toHaveBeenCalled();
  });

  it("passes an accepted file, by type or by extension", () => {
    const { onFile, input, zone } = setup();
    const pdf = file("pedido.pdf", "application/pdf");
    const xlsx = file("pedido.xlsx", "");

    fireEvent.drop(zone, { dataTransfer: { files: [pdf] } });
    fireEvent.change(input, { target: { files: [xlsx] } });

    expect(onFile).toHaveBeenNthCalledWith(1, pdf);
    expect(onFile).toHaveBeenNthCalledWith(2, xlsx);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("highlights the zone while a file is dragged over it", () => {
    const { zone } = setup();

    fireEvent.dragEnter(zone);
    expect(zone).toHaveAttribute("data-dragging", "true");
    fireEvent.dragLeave(zone);
    expect(zone).toHaveAttribute("data-dragging", "false");
  });

  it("shows the progress the screen reports", () => {
    render(
      <FileDropzone accept={[".pdf"]} maxSizeBytes={MB} fileName="pedido.pdf" progress={40} />,
    );

    expect(screen.getByRole("progressbar", { name: "Subiendo pedido.pdf" })).toHaveAttribute(
      "value",
      "40",
    );
  });
});
