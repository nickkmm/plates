// What the command palette can open: an href, a full page load when legacy.
export type Command = {
  id: string;
  label: string;
  href: string;
  legacy?: boolean;
  keywords?: string[];
};

// A group of commands a domain feature adds to the palette, from its own
// index.ts: registerCommands({ id, heading, permission, getCommands }).
export type CommandSource = {
  id: string;
  /** The group's heading in the palette, in Spanish. */
  heading: string;
  /** Shown only to users who hold it; every user when absent. */
  permission?: string;
  getCommands: (query: string) => readonly Command[] | Promise<readonly Command[]>;
};

export const commandKeys = {
  all: ["shell", "commands"] as const,
  source: (sourceId: string, query: string) => [...commandKeys.all, sourceId, query] as const,
};

// A small module-level store, read with useSyncExternalStore.
let sources: readonly CommandSource[] = [];
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

/** Adds a source to the palette; the returned function removes it. */
export function registerCommands(source: CommandSource): () => void {
  sources = [...sources.filter((entry) => entry.id !== source.id), source];
  emit();
  return () => {
    const next = sources.filter((entry) => entry !== source);
    if (next.length === sources.length) return;
    sources = next;
    emit();
  };
}

export function subscribeToSources(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const getSources = () => sources;

/** The registered sources whose permission the user holds. */
export function permittedSources(
  all: readonly CommandSource[],
  permissions: ReadonlySet<string>,
): CommandSource[] {
  return all.filter((source) => !source.permission || permissions.has(source.permission));
}

function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** The commands whose label or keywords contain the query, ignoring case and accents. */
export function filterCommands<T extends Command>(commands: readonly T[], query: string): T[] {
  const needle = normalize(query.trim());
  if (!needle) return [...commands];
  return commands.filter((command) =>
    [command.label, ...(command.keywords ?? [])].some((text) => normalize(text).includes(needle)),
  );
}
