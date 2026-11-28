// @vitest-environment node
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

// Lints code with the project's eslint.config.mjs as if it were a file of the
// fixture project in test/fixtures/boundaries, whose src/ mirrors the real
// one. The real lint ignores that folder, and next build never reaches it.
const root = fileURLToPath(new URL("..", import.meta.url));
const eslint = new ESLint({ cwd: root, ignore: false });

async function boundaryErrors(file: string, code: string) {
  const [result] = await eslint.lintText(code, {
    filePath: `test/fixtures/boundaries/src/${file}`,
  });
  return result.messages.filter((message) => message.ruleId?.startsWith("boundaries/"));
}

describe("eslint-plugin-boundaries", () => {
  it("rejects components/ui importing a feature", async () => {
    const errors = await boundaryErrors(
      "components/ui/badge.ts",
      'import { orderForm } from "../../features/orders/components/order-form";\nexport const badge = orderForm;\n',
    );
    expect(errors).toHaveLength(1);
    expect(errors[0].severity).toBe(2);
  });

  it("rejects components/ui importing src/lib/api", async () => {
    const errors = await boundaryErrors(
      "components/ui/badge.ts",
      'import { api } from "../../lib/api/client";\nexport const badge = api;\n',
    );
    expect(errors).toHaveLength(1);
    expect(errors[0].severity).toBe(2);
  });

  it("rejects a feature importing another feature past its index.ts", async () => {
    const errors = await boundaryErrors(
      "features/production/board.ts",
      'import { orderForm } from "../orders/components/order-form";\nexport const board = orderForm;\n',
    );
    expect(errors).toHaveLength(1);
    expect(errors[0].severity).toBe(2);
  });

  it("allows the dependency direction app -> features -> components -> components/ui -> lib", async () => {
    const cases: [string, string][] = [
      ["app/orders/page.ts", 'import { orders } from "../../features/orders";\nexport const page = orders;\n'],
      [
        "features/production/board.ts",
        'import { orders } from "../orders";\nimport { dataTable } from "../../components/data-table";\nexport const board = [orders, dataTable];\n',
      ],
      ["components/data-table/index.ts", 'import { button } from "../ui/button";\nexport const table = button;\n'],
      ["components/ui/badge.ts", 'import { formatMoney } from "../../lib/format";\nexport const badge = formatMoney;\n'],
    ];
    for (const [file, code] of cases) {
      expect(await boundaryErrors(file, code), file).toEqual([]);
    }
  });
});
