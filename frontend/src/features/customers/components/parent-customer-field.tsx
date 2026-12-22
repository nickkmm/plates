"use client";

import { Combobox } from "@/components/combobox";
import { useCustomerSearch } from "@/features/customers/api/use-customer-search";
import { type CustomerRef, type CustomerSummary, CUSTOMER_SEARCH_FAILED, parentOptions } from "@/features/customers/schemas";

type ParentCustomerFieldProps = {
  value: CustomerRef | null;
  onChange: (parent: CustomerSummary | null) => void;
  customerId?: number;
  id?: string;
  error?: string;
  hint?: string;
  notice?: string;
  disabled?: boolean;
  onBlur?: () => void;
};

type Option = CustomerRef & { summary: CustomerSummary | null };

const MAX_OPTIONS = 50;
const NO_PARENT: Option = { id: 0, name: "Ninguna empresa", summary: null };

export function ParentCustomerField({ value, onChange, customerId, ...field }: ParentCustomerFieldProps) {
  const search = useCustomerSearch();

  async function options(query: string): Promise<Option[]> {
    const found = parentOptions(await search(query), customerId).slice(0, MAX_OPTIONS);
    const companies = found.map((summary) => ({ id: summary.id, name: summary.name, summary }));
    return value && !query.trim() ? [NO_PARENT, ...companies] : companies;
  }

  return (
    <Combobox<Option>
      {...field}
      label="Pertenece a"
      placeholder="Ninguna empresa"
      searchPlaceholder="Nombre o documento de la empresa"
      search={options}
      errorText={CUSTOMER_SEARCH_FAILED}
      getOptionLabel={(option) => option.name}
      getOptionValue={(option) => String(option.id)}
      value={value && { ...value, summary: null }}
      onChange={(option) => onChange(option.summary)}
    />
  );
}
