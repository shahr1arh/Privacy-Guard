import { PrismaClient, TargetType, RiskLevel } from "@prisma/client";

const prisma = new PrismaClient();

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

const DATA_BROKERS: Array<{
  name: string;
  domain: string;
  privacyEmail: string | null;
  optOutUrl: string;
  targetType: TargetType;
  category: string;
  riskLevel: RiskLevel;
  estimatedTime: string;
  instructions: string;
}> = [
  {
    name: "Whitepages",
    domain: "whitepages.com",
    privacyEmail: "optout@whitepages.com",
    optOutUrl: "https://www.whitepages.com/suppression-requests",
    targetType: TargetType.FORM,
    category: "people-search",
    riskLevel: RiskLevel.HIGH,
    estimatedTime: "24 hours",
    instructions:
      "Search for your listing, copy the URL, and submit the suppression request form.",
  },
  {
    name: "Spokeo",
    domain: "spokeo.com",
    privacyEmail: "privacy@spokeo.com",
    optOutUrl: "https://www.spokeo.com/optout",
    targetType: TargetType.FORM,
    category: "people-search",
    riskLevel: RiskLevel.HIGH,
    estimatedTime: "48 hours",
    instructions:
      "Paste your profile URL into the opt-out page and confirm via the email verification link.",
  },
  {
    name: "Acxiom",
    domain: "acxiom.com",
    privacyEmail: "consumeradvo@acxiom.com",
    optOutUrl: "https://isapps.acxiom.com/optout/optout.aspx",
    targetType: TargetType.FORM,
    category: "data-aggregator",
    riskLevel: RiskLevel.HIGH,
    estimatedTime: "30 days",
    instructions:
      "Complete the multi-step opt-out form with your full name, address, and email.",
  },
  {
    name: "BeenVerified",
    domain: "beenverified.com",
    privacyEmail: "privacy@beenverified.com",
    optOutUrl: "https://www.beenverified.com/app/optout/search",
    targetType: TargetType.FORM,
    category: "people-search",
    riskLevel: RiskLevel.HIGH,
    estimatedTime: "24 hours",
    instructions:
      "Search for your record, select the matching listing, and submit the removal request.",
  },
  {
    name: "Radaris",
    domain: "radaris.com",
    privacyEmail: "support@radaris.com",
    optOutUrl: "https://radaris.com/control/privacy",
    targetType: TargetType.EMAIL,
    category: "people-search",
    riskLevel: RiskLevel.HIGH,
    estimatedTime: "30 days",
    instructions:
      "Email support with a CCPA deletion request, or create an account to manage listings directly.",
  },
  {
    name: "Intelius",
    domain: "intelius.com",
    privacyEmail: "privacy@intelius.com",
    optOutUrl: "https://www.intelius.com/opt-out",
    targetType: TargetType.FORM,
    category: "people-search",
    riskLevel: RiskLevel.HIGH,
    estimatedTime: "72 hours",
    instructions:
      "Search your name, locate your record, and complete the multi-step opt-out wizard.",
  },
  {
    name: "PeopleLooker",
    domain: "peoplelooker.com",
    privacyEmail: "support@peoplelooker.com",
    optOutUrl: "https://www.peoplelooker.com/optout",
    targetType: TargetType.FORM,
    category: "people-search",
    riskLevel: RiskLevel.HIGH,
    estimatedTime: "48 hours",
    instructions:
      "Navigate to the opt-out page, search for your record, and submit the removal form.",
  },
  {
    name: "Instant Checkmate",
    domain: "instantcheckmate.com",
    privacyEmail: "privacy@instantcheckmate.com",
    optOutUrl: "https://www.instantcheckmate.com/opt-out/",
    targetType: TargetType.FORM,
    category: "people-search",
    riskLevel: RiskLevel.HIGH,
    estimatedTime: "48 hours",
    instructions:
      "Find your record on the opt-out page, confirm your identity, and submit removal.",
  },
  {
    name: "TruePeopleSearch",
    domain: "truepeoplesearch.com",
    privacyEmail: null,
    optOutUrl: "https://www.truepeoplesearch.com/removal",
    targetType: TargetType.FORM,
    category: "people-search",
    riskLevel: RiskLevel.HIGH,
    estimatedTime: "24 hours",
    instructions:
      "Find your listing, click 'Remove This Record', and complete the CAPTCHA challenge.",
  },
  {
    name: "ZoomInfo",
    domain: "zoominfo.com",
    privacyEmail: "privacy@zoominfo.com",
    optOutUrl: "https://www.zoominfo.com/about/ccpa-request",
    targetType: TargetType.FORM,
    category: "b2b-data",
    riskLevel: RiskLevel.HIGH,
    estimatedTime: "30 days",
    instructions:
      "Submit the CCPA request form with your business email. Verify via the confirmation email.",
  },
  {
    name: "FastPeopleSearch",
    domain: "fastpeoplesearch.com",
    privacyEmail: null,
    optOutUrl: "https://www.fastpeoplesearch.com/removal",
    targetType: TargetType.FORM,
    category: "people-search",
    riskLevel: RiskLevel.HIGH,
    estimatedTime: "24 hours",
    instructions:
      "Locate your record and click the removal link at the bottom of your listing page.",
  },
  {
    name: "ThatsThem",
    domain: "thatsthem.com",
    privacyEmail: "support@thatsthem.com",
    optOutUrl: "https://thatsthem.com/optout",
    targetType: TargetType.FORM,
    category: "people-search",
    riskLevel: RiskLevel.MEDIUM,
    estimatedTime: "48 hours",
    instructions:
      "Search your name, find the matching record, and submit the opt-out request form.",
  },
  {
    name: "US Search",
    domain: "ussearch.com",
    privacyEmail: "privacy@ussearch.com",
    optOutUrl: "https://www.ussearch.com/opt-out/submit/",
    targetType: TargetType.EMAIL,
    category: "people-search",
    riskLevel: RiskLevel.MEDIUM,
    estimatedTime: "30 days",
    instructions:
      "Email the privacy team with your full name and a formal data deletion request.",
  },
  {
    name: "Epsilon Data Management",
    domain: "epsilon.com",
    privacyEmail: "optout@epsilon.com",
    optOutUrl: "https://www.epsilon.com/privacy-policy",
    targetType: TargetType.EMAIL,
    category: "data-aggregator",
    riskLevel: RiskLevel.HIGH,
    estimatedTime: "30 days",
    instructions:
      "Send an opt-out email to optout@epsilon.com with your full name, address, and email.",
  },
  {
    name: "LexisNexis",
    domain: "lexisnexis.com",
    privacyEmail: "privacy.information.mgr@lexisnexis.com",
    optOutUrl: "https://optout.lexisnexis.com/",
    targetType: TargetType.FORM,
    category: "data-aggregator",
    riskLevel: RiskLevel.HIGH,
    estimatedTime: "30 days",
    instructions:
      "Submit the online opt-out form. Identity verification documents may be required.",
  },
];

async function main() {
  console.log("Seeding data brokers...\n");

  let created = 0;
  let updated = 0;

  for (const broker of DATA_BROKERS) {
    const slug = slugify(broker.name);

    const existing = await prisma.dataBroker.findUnique({
      where: { name: broker.name },
    });

    await prisma.dataBroker.upsert({
      where: { name: broker.name },
      update: { ...broker, slug },
      create: { ...broker, slug },
    });

    if (existing) {
      updated++;
      console.log(`  Updated: ${broker.name} (${slug})`);
    } else {
      created++;
      console.log(`  Created: ${broker.name} (${slug})`);
    }
  }

  console.log(
    `\nDone. ${created} created, ${updated} updated. Total: ${DATA_BROKERS.length} brokers.\n`
  );
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
