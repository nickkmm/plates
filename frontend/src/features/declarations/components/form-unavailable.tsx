// The form is off on the server: the API's message says where to go instead.
export function FormUnavailable({ message }: { message: string }) {
  return (
    <p role="alert" className="rounded-lg border bg-card p-4 leading-normal">
      {message}
    </p>
  );
}
