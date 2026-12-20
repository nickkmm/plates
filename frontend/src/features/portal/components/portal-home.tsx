// The placeholder of the portal home: who the user acts for and what is coming.
export function PortalHome({ customerName }: { customerName: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-2xl leading-tight font-semibold break-words">{customerName}</h1>
      <p className="text-sm leading-normal text-muted-foreground">Pronto podrás armar y enviar tus pedidos desde aquí.</p>
    </div>
  );
}
