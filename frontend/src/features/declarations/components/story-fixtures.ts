import {
  type DeclarationCardValues,
  type DeclarationFormOptions,
  type DeclarationFormValues,
  emptyCard,
  emptyFormValues,
} from "@/features/declarations/schemas";

/** GET /api/public/declaration-form as the server answers it. */
export const FORM_OPTIONS: DeclarationFormOptions = {
  form_token: "story-form-token",
  turnstile_site_key: "",
  document_types: ["NIT", "CÉDULA", "CÉDULA DE EXTRANJERÍA", "OTROS"],
  reasons: ["DETERIORO", "PÉRDIDA"],
  vehicle_types: [
    "MOTO PARTICULAR",
    "CARRO PARTICULAR",
    "MOTO CARRO PARTICULAR",
    "MOTO CARRO PÚBLICO",
    "CARRO PÚBLICO",
    "REMOLQUE",
  ],
  max_plates_by_type: {
    "MOTO PARTICULAR": 1,
    "CARRO PARTICULAR": 2,
    "MOTO CARRO PARTICULAR": 1,
    "MOTO CARRO PÚBLICO": 1,
    "CARRO PÚBLICO": 2,
    REMOLQUE: 1,
  },
  max_cards: 30,
  data_policy: {
    title: "AUTORIZACIÓN DE TRATAMIENTO DE DATOS PERSONALES",
    paragraph_1:
      "En cumplimiento de la Ley 1581 de 2012, quien suscribe, en nombre propio y/o en representación de EL CLIENTE, autoriza a INGENIERÍA DE SEÑALIZACIÓN S.A.S. (NIT 900.773.756-0, Calle 42 # 41-47, Palmira), como Responsable del Tratamiento, para recolectar, almacenar, usar y actualizar los datos personales aquí suministrados. Los datos no serán compartidos con terceros.",
    paragraph_2_parts: [
      "El titular puede conocer, actualizar, rectificar y solicitar la supresión de sus datos a través del correo ",
      "datos@example.com",
      ". La Política de Tratamiento de Datos está disponible en ",
      "https://example.com/politica",
      ". Los datos se conservarán durante la relación comercial y el tiempo que exija la ley.",
    ],
  },
  marketing: {
    statement: "autorizo el envío de información comercial y ofertas.",
    choice_yes: "SI",
    choice_no: "NO",
  },
};

export function filledCard(card: Partial<DeclarationCardValues> = {}): DeclarationCardValues {
  return {
    ...emptyCard(0),
    vehicle_type: "CARRO PARTICULAR",
    plate_number: "HMF922",
    transit_license: "10012345678",
    registered_in: "PALMIRA",
    reason: "DETERIORO",
    plate_quantity: 2,
    ...card,
  };
}

export function filledValues(cards: DeclarationCardValues[] = [filledCard()]): DeclarationFormValues {
  return {
    ...emptyFormValues(),
    acting_as: "PROPIETARIO",
    declarant: {
      name: "Ana María Ruiz",
      document_type: "CÉDULA",
      document_number: "1032456789",
      address: "Calle 10 # 4-20",
      neighborhood: "Centro",
      municipality: "Palmira",
      phone: "3001234567",
      email: "",
    },
    cards,
  };
}
