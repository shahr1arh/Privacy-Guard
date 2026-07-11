"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitOnboarding } from "@/app/actions/onboarding";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Shield,
  User,
  Phone,
  MapPin,
  Mail,
  FileText,
  CheckCircle,
  ChevronRight,
  ChevronLeft,
  Loader2,
  AlertCircle,
} from "lucide-react";

type Step = "profile" | "lpoa" | "complete";

export default function OnboardingPage() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [step, setStep] = useState<Step>("profile");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  // Form state
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [address, setAddress] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [altEmails, setAltEmails] = useState("");
  const [lpoaConsent, setLpoaConsent] = useState(false);

  const [brokersTracked, setBrokersTracked] = useState(0);

  function handleContinueToLPoA() {
    const errors: Record<string, string[]> = {};
    if (!firstName.trim()) errors.firstName = ["First name is required"];
    if (!lastName.trim()) errors.lastName = ["Last name is required"];

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setError(null);
    setStep("lpoa");
  }

  function handleSubmit() {
    if (!lpoaConsent) {
      setError("You must agree to the Limited Power of Attorney.");
      return;
    }

    setError(null);
    setFieldErrors({});

    startTransition(async () => {
      const result = await submitOnboarding({
        firstName,
        lastName,
        address,
        phoneNumber,
        altEmails,
        lpoaConsent: true,
      });

      if (result.success) {
        setBrokersTracked(result.brokersTracked);
        setStep("complete");
      } else {
        setError(result.error);
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors);
          // Go back to profile step if field errors are there
          if (result.fieldErrors.firstName || result.fieldErrors.lastName) {
            setStep("profile");
          }
        }
      }
    });
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg">
        {/* Step indicator */}
        <div className="flex items-center justify-center gap-2 mb-8">
          {(["profile", "lpoa", "complete"] as Step[]).map((s, i) => {
            const stepOrder = ["profile", "lpoa", "complete"];
            const currentIdx = stepOrder.indexOf(step);
            const isComplete = i < currentIdx;
            const isCurrent = i === currentIdx;

            return (
              <div key={s} className="flex items-center gap-2">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors ${
                    isCurrent
                      ? "bg-emerald-500 text-white"
                      : isComplete
                        ? "bg-emerald-500/20 text-emerald-400"
                        : "bg-slate-700 text-slate-400"
                  }`}
                >
                  {isComplete ? <CheckCircle className="w-4 h-4" /> : i + 1}
                </div>
                {i < 2 && <div className="w-12 h-0.5 bg-slate-700 rounded" />}
              </div>
            );
          })}
        </div>

        {/* Global error toast */}
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* ── Step 1: Personal Profile ── */}
        {step === "profile" && (
          <Card className="border-slate-700/50 bg-slate-800/50 backdrop-blur-sm">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                  <User className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <CardTitle className="text-lg text-white">Personal Profile</CardTitle>
                  <CardDescription>
                    We need this to match and remove your data from brokers.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* First Name */}
              <div>
                <label htmlFor="firstName" className="block text-sm font-medium text-slate-300 mb-1.5">
                  First Name *
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    id="firstName"
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className={`w-full pl-10 pr-4 py-2.5 bg-slate-900/50 border rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500 ${
                      fieldErrors.firstName ? "border-red-500" : "border-slate-600"
                    }`}
                    placeholder="John"
                  />
                </div>
                {fieldErrors.firstName && (
                  <p className="mt-1 text-xs text-red-400">{fieldErrors.firstName[0]}</p>
                )}
              </div>

              {/* Last Name */}
              <div>
                <label htmlFor="lastName" className="block text-sm font-medium text-slate-300 mb-1.5">
                  Last Name *
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    id="lastName"
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className={`w-full pl-10 pr-4 py-2.5 bg-slate-900/50 border rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500 ${
                      fieldErrors.lastName ? "border-red-500" : "border-slate-600"
                    }`}
                    placeholder="Doe"
                  />
                </div>
                {fieldErrors.lastName && (
                  <p className="mt-1 text-xs text-red-400">{fieldErrors.lastName[0]}</p>
                )}
              </div>

              {/* Address */}
              <div>
                <label htmlFor="address" className="block text-sm font-medium text-slate-300 mb-1.5">
                  Primary Address
                </label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
                  <textarea
                    id="address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-900/50 border border-slate-600 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500 min-h-[70px] resize-none"
                    placeholder="123 Main St, City, State ZIP"
                  />
                </div>
              </div>

              {/* Phone */}
              <div>
                <label htmlFor="phone" className="block text-sm font-medium text-slate-300 mb-1.5">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    id="phone"
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-900/50 border border-slate-600 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500"
                    placeholder="+1 (555) 123-4567"
                  />
                </div>
              </div>

              {/* Alt Emails */}
              <div>
                <label htmlFor="altEmails" className="block text-sm font-medium text-slate-300 mb-1.5">
                  Alternative Emails (comma-separated)
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    id="altEmails"
                    type="text"
                    value={altEmails}
                    onChange={(e) => setAltEmails(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-900/50 border border-slate-600 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500"
                    placeholder="old@email.com, work@company.com"
                  />
                </div>
              </div>

              <Button
                onClick={handleContinueToLPoA}
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white"
              >
                Continue
                <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </CardContent>
          </Card>
        )}

        {/* ── Step 2: Limited Power of Attorney ── */}
        {step === "lpoa" && (
          <Card className="border-slate-700/50 bg-slate-800/50 backdrop-blur-sm">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                  <FileText className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <CardTitle className="text-lg text-white">
                    Limited Power of Attorney
                  </CardTitle>
                  <CardDescription>
                    Authorize Privacy Guard to act on your behalf.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="bg-slate-900/60 border border-slate-600 rounded-lg p-4 max-h-72 overflow-y-auto text-sm text-slate-300 leading-relaxed mb-5 font-mono">
                <p className="font-bold text-white mb-3">
                  LIMITED POWER OF ATTORNEY FOR DATA PRIVACY ACTIONS
                </p>
                <p className="mb-2">
                  <span className="text-slate-400">PRINCIPAL:</span>{" "}
                  <span className="text-white">{firstName} {lastName}</span>
                </p>
                <p className="mb-4">
                  <span className="text-slate-400">AGENT:</span>{" "}
                  Privacy Guard Application
                </p>

                <p className="mb-3 font-semibold text-slate-200">GRANT OF AUTHORITY</p>
                <p className="mb-2">
                  The Principal hereby grants to the Agent limited power of attorney
                  to act on the Principal&apos;s behalf solely for the following purposes:
                </p>

                <p className="mb-1 font-semibold text-slate-200">1. SCOPE OF AUTHORITY</p>
                <p className="mb-2 pl-3">
                  The Agent is authorized to: (a) Submit data deletion requests to
                  data brokers, people-search websites, and data aggregators under
                  applicable privacy laws including the California Consumer Privacy
                  Act (CCPA, Cal. Civ. Code &sect;1798.100 et seq.) and the General
                  Data Protection Regulation (GDPR, Regulation (EU) 2016/679). (b)
                  Communicate with said entities regarding the status of deletion
                  requests. (c) Provide necessary identifying information of the
                  Principal for identity verification in the deletion process. (d)
                  Receive confirmations of data deletion on behalf of the Principal.
                </p>

                <p className="mb-1 font-semibold text-slate-200">2. LIMITATIONS</p>
                <p className="mb-2 pl-3">
                  This power of attorney does NOT authorize the Agent to: (a) Create
                  new accounts in the Principal&apos;s name. (b) Access, modify, or use the
                  Principal&apos;s personal data for any purpose other than facilitating
                  deletion requests. (c) Enter into contracts or financial obligations
                  on behalf of the Principal. (d) Share the Principal&apos;s personal data
                  with third parties except as necessary to fulfill deletion requests.
                </p>

                <p className="mb-1 font-semibold text-slate-200">3. DURATION</p>
                <p className="mb-2 pl-3">
                  This power of attorney is effective from the date of execution and
                  remains in effect until revoked in writing by the Principal. The
                  Principal may revoke this authorization at any time by deleting
                  their Privacy Guard account.
                </p>

                <p className="mb-1 font-semibold text-slate-200">4. GOVERNING LAW</p>
                <p className="pl-3">
                  This instrument shall be governed by the laws of the State of
                  California and applicable federal law.
                </p>
              </div>

              <label className="flex items-start gap-3 cursor-pointer mb-6 group">
                <input
                  type="checkbox"
                  checked={lpoaConsent}
                  onChange={(e) => {
                    setLpoaConsent(e.target.checked);
                    if (e.target.checked) setError(null);
                  }}
                  className="mt-0.5 w-4 h-4 rounded border-slate-600 bg-slate-900 text-emerald-500 focus:ring-emerald-500 focus:ring-offset-0"
                />
                <span className="text-sm text-slate-300 group-hover:text-slate-200 transition-colors">
                  I, <strong className="text-white">{firstName} {lastName}</strong>,
                  have read and agree to the Limited Power of Attorney above. I
                  authorize Privacy Guard to act as my Authorized Agent and submit
                  data deletion requests on my behalf under CCPA and GDPR.
                </span>
              </label>

              <div className="flex gap-3">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setStep("profile");
                    setError(null);
                  }}
                  className="flex-1"
                >
                  <ChevronLeft className="w-4 h-4 mr-1" />
                  Back
                </Button>
                <Button
                  onClick={handleSubmit}
                  disabled={!lpoaConsent || isPending}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white"
                >
                  {isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin mr-1" />
                  ) : (
                    <Shield className="w-4 h-4 mr-1" />
                  )}
                  Activate Protection
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* ── Step 3: Success ── */}
        {step === "complete" && (
          <Card className="border-slate-700/50 bg-slate-800/50 backdrop-blur-sm">
            <CardContent className="pt-8 pb-8 text-center">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-emerald-500/10 border border-emerald-500/20 mb-4">
                <CheckCircle className="w-8 h-8 text-emerald-400" />
              </div>
              <h2 className="text-xl font-bold text-white mb-2">
                Protection Activated
              </h2>
              <p className="text-slate-400 mb-1">
                Your LPoA has been digitally signed and timestamped.
              </p>
              <p className="text-slate-400 mb-6">
                <strong className="text-emerald-400">{brokersTracked}</strong> data
                brokers are now being tracked for deletion.
              </p>
              <Button
                onClick={() => router.push("/dashboard")}
                className="bg-emerald-600 hover:bg-emerald-500 text-white px-8"
              >
                Go to Dashboard
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
