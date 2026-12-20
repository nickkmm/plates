export const PAYMENT_METHODS = ["EFECTIVO", "TRANSFERENCIA", "CRÉDITO", "OTROS"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PLATE_TYPES = [
  "MOTO PARTICULAR",
  "CARRO PARTICULAR",
  "MOTO CARRO PARTICULAR",
  "MOTO CARRO PÚBLICO",
  "CARRO PÚBLICO",
  "REMOLQUE",
  "ORNAMENTAL",
] as const;
export type PlateType = (typeof PLATE_TYPES)[number];
