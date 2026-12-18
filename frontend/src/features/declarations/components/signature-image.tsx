// The drawn signature: dark ink on white, whatever the theme.
export function SignatureImage({ src }: { src: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a data URL held in memory
    <img src={src} alt="Firma del declarante" className="h-28 w-full max-w-80 rounded-md border bg-white object-contain" />
  );
}
