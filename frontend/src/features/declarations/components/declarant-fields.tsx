import { CityField } from "@/features/declarations/components/city-field";
import { SelectField } from "@/features/declarations/components/select-field";
import { TextField } from "@/features/declarations/components/text-field";
import { MAX_LENGTHS } from "@/features/declarations/schemas";

const PAIR = "grid items-start gap-5 sm:grid-cols-2";

type DeclarantFieldsProps = { documentTypes: readonly string[]; cities: readonly string[] };

export function DeclarantFields({ documentTypes, cities }: DeclarantFieldsProps) {
  return (
    <>
      <TextField name="declarant.name" label="Nombre completo" autoComplete="name" maxLength={MAX_LENGTHS.name} />
      <div className={PAIR}>
        <SelectField name="declarant.document_type" label="Tipo de documento" options={documentTypes} />
        <TextField
          name="declarant.document_number"
          label="Número de documento"
          inputMode="numeric"
          autoComplete="off"
          maxLength={MAX_LENGTHS.document_number}
        />
      </div>
      <TextField
        name="declarant.address"
        label="Dirección de domicilio"
        autoComplete="street-address"
        maxLength={MAX_LENGTHS.address}
      />
      <div className={PAIR}>
        <TextField
          name="declarant.neighborhood"
          label="Barrio"
          autoComplete="off"
          maxLength={MAX_LENGTHS.neighborhood}
        />
        <CityField
          name="declarant.municipality"
          label="Municipio"
          cities={cities}
          maxLength={MAX_LENGTHS.municipality}
        />
      </div>
      <div className={PAIR}>
        <TextField
          name="declarant.phone"
          label="Teléfono"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={MAX_LENGTHS.phone}
        />
        <TextField
          name="declarant.email"
          label="Correo electrónico"
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={MAX_LENGTHS.email}
          optional
        />
      </div>
    </>
  );
}
