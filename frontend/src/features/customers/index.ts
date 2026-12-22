export { customerKeys } from "@/features/customers/api/customer-keys";
export { customerQuery, useCustomer } from "@/features/customers/api/use-customer";
export { useCustomerOwnershipCards } from "@/features/customers/api/use-customer-ownership-cards";
export { useCustomers } from "@/features/customers/api/use-customers";
export { useCreatePortalUser } from "@/features/customers/api/use-create-portal-user";
export { useMunicipalities } from "@/features/customers/api/use-municipalities";
export { usePortalUsers } from "@/features/customers/api/use-portal-users";
export { useSetPortalUserActive } from "@/features/customers/api/use-set-portal-user-active";
export { useUpdateCustomer } from "@/features/customers/api/use-update-customer";
export { CustomersScreen } from "@/features/customers/components/customers-screen";
export {
  CUSTOMER_TYPES,
  DOCUMENT_RELATIONS,
  DOCUMENT_TYPES,
  EMAIL_INVALID_MESSAGE,
  PORTAL_DOCUMENT_MESSAGE,
  PORTAL_TYPE_MESSAGE,
  PORTAL_TYPES,
  allowsAddress,
  allowsDocumentRelation,
  changedFields,
  customerFormSchema,
  placePortalUserError,
  portalIneligibility,
  portalUserCount,
  portalUserSchema,
} from "@/features/customers/schemas";
export type {
  Customer,
  CustomerChanges,
  CustomerFilters,
  CustomerFormValues,
  CustomerSummary,
  CustomerUpdate,
  OwnershipCard,
  PortalIneligibility,
  PortalUser,
} from "@/features/customers/schemas";
