// VER-04: the WhatsApp number is proven when it is the owner's sign-in mobile, or one they confirmed by code
export const numberProven = (b: { whatsapp: string; verifiedMobile: string | null }, owner?: { mobile: string; mobileVerifiedAt: Date | null } | null) =>
  (!!owner?.mobileVerifiedAt && b.whatsapp === `91${owner.mobile}`) || b.whatsapp === b.verifiedMobile;
