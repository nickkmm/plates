type CustomerNameProps = {
  customer: { id: number; name: string };
  /** customers.manage: the name opens the customer on /customers. */
  linked: boolean;
};

// A customer created or linked by the approval. Only users who may open
// /customers get the link.
export function CustomerName({ customer, linked }: CustomerNameProps) {
  if (!linked) return <>{customer.name}</>;
  return (
    <a
      href={`/customers?customer=${customer.id}`}
      className="rounded-sm font-medium underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {customer.name}
    </a>
  );
}
