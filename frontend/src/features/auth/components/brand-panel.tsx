import Image from "next/image";

// The dark INGSE panel beside the login form: the logo and the slogan.
export function BrandPanel({ slogan }: { slogan: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 bg-ink-800 px-6 py-8 text-center md:w-1/2 md:gap-8 md:py-12">
      <Image
        src="/logo_ingse.png"
        alt="INGSE"
        width={114}
        height={143}
        priority
        className="h-auto w-16 md:w-28"
      />
      <p className="max-w-md text-3xl font-bold text-balance text-brand-red md:text-5xl">{slogan}</p>
    </div>
  );
}
