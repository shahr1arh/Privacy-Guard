"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { encryptData, encryptJSON } from "@/lib/crypto";
import { generateLPoA } from "@/lib/legal-templates";

// ── Zod validation schema ──────────────────────────────────────────

const onboardingSchema = z.object({
  firstName: z
    .string()
    .min(1, "First name is required")
    .max(50, "First name must be under 50 characters")
    .trim(),
  lastName: z
    .string()
    .min(1, "Last name is required")
    .max(50, "Last name must be under 50 characters")
    .trim(),
  address: z
    .string()
    .max(300, "Address must be under 300 characters")
    .trim()
    .optional()
    .or(z.literal("")),
  phoneNumber: z
    .string()
    .max(20, "Phone number must be under 20 characters")
    .trim()
    .optional()
    .or(z.literal("")),
  altEmails: z
    .string()
    .max(500)
    .trim()
    .optional()
    .or(z.literal("")),
  lpoaConsent: z.literal(true, {
    errorMap: () => ({
      message: "You must agree to the Limited Power of Attorney to continue.",
    }),
  }),
});

// ── Response types ──────────────────────────────────────────────────

type OnboardingResult =
  | { success: true; brokersTracked: number }
  | { success: false; error: string; fieldErrors?: Record<string, string[]> };

// ── Server Action ───────────────────────────────────────────────────

export async function submitOnboarding(
  formData: z.infer<typeof onboardingSchema>
): Promise<OnboardingResult> {
  // 1. Authenticate via Supabase
  const supabase = createClient();
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !authUser) {
    return { success: false, error: "Unauthorized. Please sign in again." };
  }

  // 2. Validate input
  const parsed = onboardingSchema.safeParse(formData);

  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors as Record<string, string[]>;
    return {
      success: false,
      error: "Validation failed. Please check your inputs.",
      fieldErrors,
    };
  }

  const { firstName, lastName, address, phoneNumber, altEmails, lpoaConsent } =
    parsed.data;

  try {
    // 3. Upsert the User row (id = Supabase auth.uid())
    const user = await prisma.user.upsert({
      where: { id: authUser.id },
      update: { email: authUser.email! },
      create: {
        id: authUser.id,
        email: authUser.email!,
      },
    });

    // 4. Encrypt sensitive fields
    const now = new Date();

    const encryptedFirstName = encryptData(firstName);
    const encryptedLastName = encryptData(lastName);
    const encryptedAddress = address ? encryptData(address) : null;
    const encryptedPhone = phoneNumber ? encryptData(phoneNumber) : null;
    const encryptedAlts = altEmails
      ? encryptJSON(
          altEmails
            .split(",")
            .map((e) => e.trim())
            .filter(Boolean)
        )
      : null;

    // 5. Build LPoA signature metadata
    const lpoaSignaturePayload = encryptData(
      JSON.stringify({
        consentGranted: lpoaConsent,
        signedAt: now.toISOString(),
        consentText:
          "I authorize Privacy Guard to act as my Authorized Agent and submit data deletion requests on my behalf under CCPA and GDPR.",
      })
    );

    // 6. Upsert the Profile
    await prisma.profile.upsert({
      where: { userId: user.id },
      update: {
        encryptedFirstName,
        encryptedLastName,
        encryptedPrimaryAddress: encryptedAddress,
        encryptedPhoneNumber: encryptedPhone,
        encryptedAltEmails: encryptedAlts,
        hasSignedLPoA: true,
        lpoaSignatureTimestamp: now,
        lpoaSignatureData: lpoaSignaturePayload,
      },
      create: {
        userId: user.id,
        encryptedFirstName,
        encryptedLastName,
        encryptedPrimaryAddress: encryptedAddress,
        encryptedPhoneNumber: encryptedPhone,
        encryptedAltEmails: encryptedAlts,
        hasSignedLPoA: true,
        lpoaSignatureTimestamp: now,
        lpoaSignatureData: lpoaSignaturePayload,
      },
    });

    // 7. Initialize pending deletion requests for all active brokers
    const brokers = await prisma.dataBroker.findMany({
      where: { active: true },
    });

    if (brokers.length > 0) {
      await prisma.deletionRequest.createMany({
        data: brokers.map((broker) => ({
          userId: user.id,
          brokerId: broker.id,
          status: "PENDING" as const,
          method: broker.targetType,
        })),
        skipDuplicates: true,
      });
    }

    return { success: true, brokersTracked: brokers.length };
  } catch (err) {
    console.error("[Onboarding Action] Error:", err);
    return {
      success: false,
      error: "An unexpected error occurred. Please try again.",
    };
  }
}
