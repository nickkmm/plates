import { useMutation, useQueryClient } from "@tanstack/react-query";
import { customerKeys } from "@/features/customers/api/customer-keys";
import type { Customer, CustomerChanges, CustomerUpdate } from "@/features/customers/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";

type UpdateVariables = { id: number; changes: CustomerChanges };

// PATCH /api/customers/{id} with only the changed fields. The answer is the
// stored customer: it becomes the detail, and the lists are refetched (a new
// name or type can move or hide the row). The ownership cards don't change.
export function useUpdateCustomer() {
  const queryClient = useQueryClient();
  return useMutation<Customer, ApiError, UpdateVariables>({
    mutationFn: async ({ id, changes }) =>
      unwrap(await api.PATCH("/api/customers/{customer_id}", { params: { path: { customer_id: id } }, body: changes as CustomerUpdate })),
    onSuccess: (customer, { id, changes }) => {
      queryClient.setQueryData(customerKeys.detail(id), customer);
      if (changes.parent_customer_id !== undefined || changes.name || changes.document_number !== undefined) {
        void queryClient.invalidateQueries({
          queryKey: customerKeys.details(),
          predicate: ({ queryKey }) => queryKey[2] !== id,
        });
      }
      void queryClient.invalidateQueries({ queryKey: customerKeys.lists() });
    },
  });
}
