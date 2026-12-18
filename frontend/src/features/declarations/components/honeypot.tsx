// A trap for bots: a person never sees it and the server drops what fills it.
export function Honeypot() {
  return (
    <div aria-hidden="true" className="absolute -left-[10000px] size-px overflow-hidden">
      <label>
        No llenar este campo
        <input type="text" name="website" defaultValue="" tabIndex={-1} autoComplete="off" />
      </label>
    </div>
  );
}
