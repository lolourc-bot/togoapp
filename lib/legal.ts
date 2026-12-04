/**
 * Who provides TOGO, shown in Términos y Privacidad, the botón de arrepentimiento and the botón de baja.
 * Argentine consumer rules (Ley 24.240, Res. 21/2004) require the provider's name, CUIT and address to be visible.
 */
export const LEGAL = {
  /** Razón social, or the owner's full name if TOGO is run as a persona humana (monotributo). */
  name: "Adolfo Martinez",
  cuit: "20-39391268-6",
  address: "Ushuaia, Provincia de Tierra del Fuego, Argentina",
  /** City whose courts apply to coaches and institutions (consumers always keep their own domicile). */
  courts: "la ciudad de Ushuaia, Provincia de Tierra del Fuego",
  email: "togo.training@gmail.com",
  updated: "diciembre de 2026",
};

export const MARKETPLACE_COMMISSION_PCT = 15;

/** Ventanilla Única Federal de reclamos de consumo (Secretaría de Comercio). */
export const CONSUMER_CLAIMS_URL = "https://www.argentina.gob.ar/produccion/defensadelconsumidor/formulario";
