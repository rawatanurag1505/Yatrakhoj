// VER-04: the WhatsApp number is proven when it is the owner's sign-in mobile, or one they confirmed by code
export const numberProven = (b: { whatsapp: string; verifiedMobile: string | null }, ownerMobile?: string | null) =>
  b.whatsapp === `91${ownerMobile}` || b.whatsapp === b.verifiedMobile;
