// Single place for phone verification code delivery (Step 2)
// Replacing demo mode with a real SMS provider in the future only requires updating this module.

export interface PhoneCodeDeliveryResult {
  mode: "demo";
  displayCode: string;
}

export async function deliverPhoneVerificationCode(params: {
  phone: string;
  code: string;
}): Promise<PhoneCodeDeliveryResult> {
  return {
    mode: "demo",
    displayCode: params.code,
  };
}
