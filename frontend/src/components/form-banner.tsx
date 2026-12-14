// The one message at the top of a form for an error no field owns.
export function FormBanner({ message }: { message: string }) {
  return (
    <div role="alert" className="rounded-lg border border-danger bg-danger-tint px-3 py-2.5 text-sm leading-normal text-danger">
      {message}
    </div>
  );
}
