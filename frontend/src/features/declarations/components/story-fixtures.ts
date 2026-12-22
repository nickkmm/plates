import {
  type Declaration,
  type DeclarationCard,
  type DeclarationCardValues,
  type DeclarationFormOptions,
  type DeclarationFormValues,
  type DeclarationSummary,
  emptyCard,
  emptyFormValues,
} from "@/features/declarations/schemas";

// A drawn card, so the photos render without the API.
export const STORY_PHOTO = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#dfe7ef"/><rect x="40" y="40" width="560" height="320" rx="16" fill="#fff" stroke="#8aa"/><text x="80" y="120" font-size="36" font-family="sans-serif">TARJETA DE PROPIEDAD</text></svg>',
)}`;

const PERSON = {
  name: "MARIA LOPEZ",
  document_type: "CC",
  document_number: "1020304050",
  address: "CRA 1 # 2-3",
  neighborhood: "CENTRO",
  municipality: "PALMIRA",
  phone: "3001112233",
  email: "maria@example.com",
};

export function storyCard(number: number, extra: Partial<DeclarationCard> = {}): DeclarationCard {
  return {
    id: 100 + number,
    number,
    reason: "DETERIORO",
    plate_quantity: 2,
    plate_number: `ABC12${number}`,
    transit_license: `1001234567${number}`,
    engine_number: "G4FC123456",
    chassis_number: "9BWZZZ377VT004251",
    vehicle_type: "CARRO PARTICULAR",
    registered_in: "PALMIRA",
    vehicle_brand: "MAZDA",
    owner_relation: "DUEÑO",
    owner: PERSON,
    review_flags: [],
    flag_details: [],
    plates_lost: false,
    can_reassign: false,
    customer: null,
    ownership_card: null,
    photos: { front: STORY_PHOTO, back: STORY_PHOTO, used_plates: STORY_PHOTO },
    ...extra,
  };
}

export const FLAGGED_CARD = storyCard(2, {
  reason: "PÉRDIDA",
  vehicle_type: "MOTO PARTICULAR",
  plate_number: "XYZ98D",
  review_flags: ["card_other_owner"],
  can_reassign: true,
  plates_lost: true,
  photos: { front: STORY_PHOTO, back: STORY_PHOTO, used_plates: null },
  flag_details: [
    {
      flag: "card_other_owner",
      title: "La tarjeta ya existe a nombre de otro cliente",
      lines: ["Licencia 10012345672, placa XYZ98D, a nombre de OTRO DUENO."],
    },
  ],
});

export function storyDeclaration(extra: Partial<Declaration> = {}): Declaration {
  return {
    id: 12,
    status: "pending_review",
    stage: "to_review",
    acting_as: "PROPIETARIO",
    created_at: "2026-12-14T15:31:00Z",
    review_flags: [],
    accepted_data_policy_at: "2026-12-14T15:31:00Z",
    accepts_marketing: null,
    declarant: PERSON,
    gestor: null,
    review_note: null,
    reviewed_at: null,
    reviewed_by: null,
    cards: [storyCard(1)],
    files: { signature: STORY_PHOTO, notarized_pdf: null, id_front: STORY_PHOTO, id_back: STORY_PHOTO },
    pdf_url: null,
    photos_zip_url: "/api/declarations/12/photos.zip",
    plate_total: 2,
    notarization: { needed: false, received: false, received_at: null, received_by: null },
    attended_order: null,
    ...extra,
  };
}

export const APPROVED = storyDeclaration({
  status: "approved",
  stage: "ready",
  acting_as: "GESTOR",
  gestor: { id: 4, name: "GESTORIA SUR" },
  reviewed_at: "2026-12-15T13:00:00Z",
  reviewed_by: "ana",
  review_note: "Revisada en mostrador",
  pdf_url: "/api/declarations/12/pdf",
  cards: [storyCard(1, { customer: { id: 5, name: "MARIA LOPEZ" }, ownership_card: { id: 8, plate_number: "ABC121", transit_license: "10012345671" } })],
});

export function storySummary(id: number, extra: Partial<DeclarationSummary> = {}): DeclarationSummary {
  return {
    id,
    stage: "to_review",
    status: "pending_review",
    acting_as: "PROPIETARIO",
    created_at: "2026-12-14T15:31:00Z",
    declarant: { name: "MARIA LOPEZ", document_type: "CC", document_number: "1020304050" },
    review_flags: [],
    cards: {
      card_count: 1,
      plate_total: 1,
      plates: ["ABC123"],
      plate_types: ["CARRO PARTICULAR"],
      reasons: [{ reason: "DETERIORO", count: 1 }],
      has_loss: false,
      flagged_numbers: [],
    },
    attended_order: null,
    ...extra,
  };
}

export const MANY_CARDS_SUMMARY = storySummary(14, {
  acting_as: "GESTOR",
  declarant: { name: "SECRETARÍA DE TRÁNSITO Y TRANSPORTE DEL MUNICIPIO DE PALMIRA VALLE", document_type: "NIT", document_number: "900123456" },
  review_flags: ["card_other_owner", "plate_made_recently"],
  cards: {
    card_count: 3,
    plate_total: 4,
    plates: ["ABC123", "XYZ98D", "R12345"],
    plate_types: ["CARRO PARTICULAR", "MOTO PARTICULAR", "REMOLQUE"],
    reasons: [{ reason: "PÉRDIDA", count: 1 }, { reason: "DETERIORO", count: 2 }],
    has_loss: true,
    flagged_numbers: [2, 3],
  },
});

export const ATTENDED_SUMMARY = storySummary(15, {
  stage: "attended",
  status: "approved",
  attended_order: { id: 77, order_number: "8123", production_status: "in_progress" },
});

// The public form.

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
  cities: ["BOGOTÁ", "BUGA", "CALI", "CANDELARIA", "MEDELLÍN", "PALMIRA", "TULUÁ"],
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