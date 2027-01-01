import { BiometricAuth, BiometryType } from "@aparajita/capacitor-biometric-auth";
import { isNativeApp } from "@/lib/platform";

export interface Biometrics {
  /** A fingerprint or face is set up on this phone */
  available: boolean;
  /** For use in sentences, such as "Unlock with your fingerprint" */
  name: string;
}

export async function checkBiometrics(): Promise<Biometrics> {
  if (!isNativeApp) return { available: false, name: "fingerprint" };
  const { isAvailable, biometryTypes } = await BiometricAuth.checkBiometry();
  const hasFingerprint = biometryTypes.includes(BiometryType.fingerprintAuthentication);
  return { available: isAvailable, name: hasFingerprint ? "fingerprint" : "face" };
}

/** Shows the system prompt. The phone's PIN or pattern works too. Resolves to false if not confirmed. */
export async function confirmIdentity(subtitle: string): Promise<boolean> {
  try {
    await BiometricAuth.authenticate({
      androidTitle: "FinDiary",
      androidSubtitle: subtitle,
      reason: subtitle,
      allowDeviceCredential: true,
      androidConfirmationRequired: false,
    });
    return true;
  } catch {
    return false; // cancelled, or too many attempts; the system has already said why
  }
}
