export { customerKeys } from "@/features/customers/api/customer-keys";
export { customerQuery, useCustomer } from "@/features/customers/api/use-customer";
export { useCustomerOwnershipCards } from "@/features/customers/api/use-customer-ownership-cards";
export { useCustomers } from "@/features/customers/api/use-customers";
export { useUpdateCustomer } from "@/features/customers/api/use-update-customer";
export { CustomersScreen } from "@/features/customers/components/customers-screen";
export {
  CUSTOMER_TYPES,
  DOCUMENT_RELATIONS,
  DOCUMENT_TYPES,
  EMAIL_INVALID_MESSAGE,
  allowsAddress,
  allowsDocumentRelation,
  changedFields,
  customerFormSchema,
} from "@/features/customers/schemas";
export type {
  Customer,
  CustomerChanges,
  CustomerFilters,
  CustomerFormValues,
  CustomerSummary,
  CustomerUpdate,
  OwnershipCard,
} from "@/features/customers/schemas";
