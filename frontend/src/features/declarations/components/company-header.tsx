import Image from "next/image";

// Who the declaration is made to: the INGSE details of today's page, on the
// ink panel of the brand.
export function CompanyHeader() {
  return (
    <header className="top-bar-scheme border-b-4 border-brand-yellow">
      <div className="mx-auto flex w-full max-w-2xl items-start gap-4 px-4 py-5">
        <Image src="/logo_ingse.png" alt="Logo de INGSE" width={114} height={143} priority className="h-16 w-auto shrink-0" />
        <div className="flex min-w-0 flex-col gap-1 text-sm leading-normal text-muted-foreground">
          <p className="text-base leading-tight font-semibold text-foreground">INGSE SAS</p>
          <p>NIT 900.773.756-0</p>
          <p>Fabricante autorizado de la Placa Única Nacional para Vehículos</p>
          <p>Calle 42 # 41-47, Barrio Fray Luis Amigo, Palmira, Valle del Cauca</p>
          <p>Tel. 3176410267 y 3173712906</p>
          <p className="wrap-anywhere">servicioalcliente@ingse.co</p>
        </div>
      </div>
    </header>
  );
}
