import Image from "next/image";

// The dark INGSE panel beside the login form: faint yellow stripes that fade
// toward the bottom, the logo at the top, and the slogan with a footer line
// (wide screens only) at the bottom.
export function BrandPanel({ slogan, footer }: { slogan: string; footer: string }) {
  return (
    <div className="relative isolate flex items-center gap-4 bg-ink-800 px-4 py-4 md:w-2/5 md:flex-col md:items-start md:justify-between md:gap-8 md:p-10">
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-hazard-stripes" />
      <Image src="/logo_ingse.png" alt="INGSE" width={114} height={143} priority className="h-12 w-auto md:h-16" />
      <div className="flex flex-col gap-3">
        <p className="max-w-md text-xl leading-tight font-semibold text-brand-red md:text-3xl">{slogan}</p>
        <p className="hidden text-sm text-brand-panel-muted md:block">{footer}</p>
      </div>
    </div>
  );
}
