import { NextResponse } from "next/server";
import { submitOnboarding } from "@/app/actions/onboarding";

/**
 * REST wrapper around the onboarding server action.
 * The primary onboarding flow uses the server action directly,
 * but this endpoint is kept for API consumers or testing.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();

    const result = await submitOnboarding({
      firstName: body.firstName || "",
      lastName: body.lastName || "",
      address: body.address || "",
      phoneNumber: body.phoneNumber || "",
      altEmails: body.altEmails || "",
      lpoaConsent: body.lpoaConsent ?? false,
    });

    if (result.success) {
      return NextResponse.json(result);
    }

    return NextResponse.json(result, { status: 400 });
  } catch (err) {
    console.error("Onboarding API error:", err);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
