import type { DraftSource } from "@/features/orders/draft-schema";
import type { ApiOrderDraft } from "@/features/orders/schemas";
import type { ApiError } from "@/lib/api/errors";

export type LinkedSource = Extract<DraftSource, { id: number }>;
export type LinkKind = LinkedSource["kind"];
export type DraftLink = { kind: LinkKind; id: number };

type LinkRules = {
  unusableCode: string;
  notFound: string;
  queryRoot: readonly string[];
};

export const LINK_RULES: Record<LinkKind, LinkRules> = {
  declaration: {
    unusableCode: "declaration_unusable",
    notFound: "No encontramos esa declaración. Búscala en la lista de declaraciones e intenta de nuevo.",
    queryRoot: ["declarations"],
  },
  customer_pedido: {
    unusableCode: "customer_pedido_unusable",
    notFound: "No encontramos ese pedido de cliente. Búscalo en la lista de pedidos de clientes.",
    queryRoot: ["customer-pedidos"],
  },
};

const LINK_KINDS = Object.keys(LINK_RULES) as LinkKind[];

export function isLinked(source: DraftSource): source is LinkedSource {
  return source.kind === "declaration" || source.kind === "customer_pedido";
}

export function refusedLinkKind(error: ApiError): LinkKind | null {
  return LINK_KINDS.find((kind) => LINK_RULES[kind].unusableCode === error.code) ?? null;
}

export function linkedSource({ kind, id }: DraftLink, answer: ApiOrderDraft): LinkedSource {
  if (kind === "declaration") return { kind, id, exempt_plates: answer.exempt_plates };
  return { kind, id, number: answer.header.client_order_number ?? String(id) };
}

export function linkIds(link: DraftLink | null) {
  return {
    declaration_id: link?.kind === "declaration" ? link.id : null,
    customer_pedido_id: link?.kind === "customer_pedido" ? link.id : null,
  };
}

export function linkedSourceName(source: LinkedSource): string {
  return source.kind === "declaration" ? `la declaración #${source.id}` : `el pedido de cliente ${source.number}`;
}

export function attendedText(source: DraftSource): string {
  if (!isLinked(source)) return "";
  return source.kind === "declaration"
    ? `. La declaración #${source.id} quedó atendida.`
    : `. El pedido de cliente ${source.number} quedó atendido.`;
}
