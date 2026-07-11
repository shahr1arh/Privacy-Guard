/**
 * Breach checking via HaveIBeenPwned API.
 * Falls back to mock data when HIBP_API_KEY is "mock" or unset.
 */

export interface BreachResult {
  name: string;
  domain: string;
  breachDate: string;
  description: string;
  dataClasses: string[];
  isVerified: boolean;
  isSensitive: boolean;
  pwnCount: number;
}

const IS_MOCK = !process.env.HIBP_API_KEY || process.env.HIBP_API_KEY === "mock";

const MOCK_BREACHES: BreachResult[] = [
  {
    name: "LinkedIn",
    domain: "linkedin.com",
    breachDate: "2021-06-22",
    description: "In June 2021, 700 million LinkedIn user records were scraped and posted for sale, including emails, phone numbers, and professional details.",
    dataClasses: ["Email addresses", "Phone numbers", "Names", "Geographic locations", "Job titles"],
    isVerified: true,
    isSensitive: false,
    pwnCount: 700000000,
  },
  {
    name: "Adobe",
    domain: "adobe.com",
    breachDate: "2013-10-04",
    description: "In October 2013, Adobe suffered a breach exposing 153 million user records with internal IDs, usernames, emails, encrypted passwords, and password hints in plain text.",
    dataClasses: ["Email addresses", "Password hints", "Passwords", "Usernames"],
    isVerified: true,
    isSensitive: false,
    pwnCount: 153000000,
  },
  {
    name: "Dropbox",
    domain: "dropbox.com",
    breachDate: "2012-07-01",
    description: "In mid-2012, Dropbox suffered a breach affecting 68 million users. Exposed data included emails and salted hashes of passwords.",
    dataClasses: ["Email addresses", "Passwords"],
    isVerified: true,
    isSensitive: false,
    pwnCount: 68648009,
  },
  {
    name: "Canva",
    domain: "canva.com",
    breachDate: "2019-05-24",
    description: "In May 2019, Canva suffered a breach exposing 137 million user records including names, usernames, emails, and bcrypt password hashes.",
    dataClasses: ["Email addresses", "Names", "Passwords", "Usernames"],
    isVerified: true,
    isSensitive: false,
    pwnCount: 137272116,
  },
  {
    name: "Wattpad",
    domain: "wattpad.com",
    breachDate: "2020-06-01",
    description: "In June 2020, Wattpad suffered a breach exposing 271 million records including usernames, emails, IP addresses, and bcrypt password hashes.",
    dataClasses: ["Email addresses", "IP addresses", "Names", "Passwords", "Usernames"],
    isVerified: true,
    isSensitive: false,
    pwnCount: 271000000,
  },
  {
    name: "MyFitnessPal",
    domain: "myfitnesspal.com",
    breachDate: "2018-02-01",
    description: "In February 2018, Under Armour's MyFitnessPal service suffered a breach exposing 144 million accounts with usernames, emails, and SHA-1/bcrypt password hashes.",
    dataClasses: ["Email addresses", "IP addresses", "Passwords", "Usernames"],
    isVerified: true,
    isSensitive: false,
    pwnCount: 143606147,
  },
];

export async function checkBreaches(email: string): Promise<BreachResult[]> {
  if (IS_MOCK) {
    console.log(`[MOCK HIBP] Returning simulated breaches for ${email}`);
    // Simulate network delay
    await new Promise((r) => setTimeout(r, 800));
    // Return a random subset (3-6 breaches) for realism
    const count = 3 + Math.floor(Math.random() * 4);
    return MOCK_BREACHES.slice(0, count);
  }

  try {
    const response = await fetch(
      `https://haveibeenpwned.com/api/v3/breachedaccount/${encodeURIComponent(email)}?truncateResponse=false`,
      {
        headers: {
          "hibp-api-key": process.env.HIBP_API_KEY!,
          "user-agent": "PrivacyGuard-MVP",
        },
      }
    );

    if (response.status === 404) {
      return []; // No breaches found
    }

    if (!response.ok) {
      throw new Error(`HIBP API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();

    return data.map((breach: any) => ({
      name: breach.Name,
      domain: breach.Domain,
      breachDate: breach.BreachDate,
      description: breach.Description,
      dataClasses: breach.DataClasses,
      isVerified: breach.IsVerified,
      isSensitive: breach.IsSensitive,
      pwnCount: breach.PwnCount,
    }));
  } catch (err) {
    console.error("HIBP check failed:", err);
    throw err;
  }
}

export function classifySeverity(breach: BreachResult): "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" {
  const sensitiveTypes = ["Passwords", "Credit cards", "Bank account numbers", "Social security numbers"];
  const hasSensitive = breach.dataClasses.some((dc) => sensitiveTypes.includes(dc));

  if (hasSensitive && breach.pwnCount > 100_000_000) return "CRITICAL";
  if (hasSensitive) return "HIGH";
  if (breach.pwnCount > 50_000_000) return "MEDIUM";
  return "LOW";
}
