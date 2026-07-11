Privacy Guard 🛡️

Privacy Guard is an automated, self-hosted Privacy-as-a-Service application designed to scrub your Personally Identifiable Information (PII) from the internet. 
It acts as an Authorized Agent to discover data breaches, generate legal data deletion demands, and automate the grueling opt-out process across dozens of data brokers.

Built with a modular, scalable architecture, it handles everything from end-to-end PII encryption to headless browser automation and inbound webhook parsing.

Disclaimer: This project was built for educational purposes and as a portfolio demonstration. The legal templates provided (CCPA/GDPR) are for illustrative purposes. Users are responsible for ensuring they have the legal right to send deletion requests on behalf of themselves or others.

💡 Why I Built This

I built Privacy Guard to tackle the massive asymmetry in data privacy. Data brokers easily scrape and sell personal information, but force consumers through intentional friction (dark patterns, captchas, verification loops) to remove it. I wanted to build an engineering solution to automate this legal and technical friction, utilizing headless browsers to fight back against ghost data.

✨ Core Features

🔍 Breach Discovery: Integrates with the open-source XposedOrNot API to scan and identify specific data breaches associated with your email, including password risk assessments.

🔐 Encrypted Vault: All PII (names, addresses, phone numbers) is encrypted at rest using AES-256-GCM before ever hitting the database.

⚖️ Legal Automation: Dynamically generates legally sound CCPA and GDPR Data Subject Access Requests (DSARs) attached with a digitally signed Limited Power of Attorney (LPoA).

📧 Email Dispatch & Webhook Parsing: Sends deletion requests via Resend and uses a smart inbound webhook listener to parse replies, automatically detecting if a broker deleted the data or requires human verification.

🤖 Decoupled Playwright Scraper: Includes a standalone, containerized Node.js worker that utilizes headless Chromium to automatically navigate and submit complex data broker web opt-out forms, bypassing standard anti-bot friction.

👻 Ghost Data Defense: A built-in cron job continuously monitors the internet for new breaches and re-initiates deletion requests after 90 days to ensure data brokers don't re-scrape your information.


🛠️ Tech Stack

Frontend / Core API: Next.js 14 (App Router), React, Tailwind CSS, shadcn/ui

Database & Auth: Supabase (PostgreSQL), Prisma ORM

Automation Worker: Node.js, Playwright (Headless Chromium)

Email & Routing: Resend (Outbound & Inbound Webhooks)

External APIs: XposedOrNot (Breach Intelligence)

🚀 Getting Started

Prerequisites

Node.js: v18 LTS or v20 LTS.

Supabase: A free account with a new project created.

Resend: A free account with an API key.

1. Environment Configuration

Clone the repository and create a .env file in the root directory:

git clone https://github.com/yourusername/privacy-guard.git
cd privacy-guard
cp .env.example .env


Generate a 64-character hex string for your encryption vault:

node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"


Fill out your .env file with your credentials:

# ─── Supabase Auth ───
NEXT_PUBLIC_SUPABASE_URL=https://[YOUR_PROJECT_ID].supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUz...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUz...

# ─── Database ───
DATABASE_URL="postgresql://postgres.[YOUR_PROJECT_ID]:[YOUR_PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres?pgbouncer=true"
DIRECT_URL="postgresql://postgres.[YOUR_PROJECT_ID]:[YOUR_PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres"

# ─── Encryption ───
ENCRYPTION_KEY=[Your generated 64-character hex string]

# ─── APIs ───
RESEND_API_KEY=[Your Resend API Key, or "mock" for local testing]
RESEND_FROM_EMAIL=privacy@yourdomain.com
BREACH_SCANNER_MODE=live

# ─── App ───
NEXT_PUBLIC_APP_URL=http://localhost:3000
CRON_SECRET=super-secret-local-key-123


(Note: Ensure your database password is URL-encoded if it contains special characters like @ or #)

2. Installation & Database Setup

Install the Node modules and the Playwright Chromium binaries:

npm install
npx playwright install chromium


Push the database schema to Supabase and seed the initial Data Broker directory:

npm run db:push
npm run db:seed


3. Running the Application

To handle both the web UI and the headless automation, you need to run two processes simultaneously.

Terminal 1: The Core App (Next.js)

npm run dev


Navigate to http://localhost:3000 to create an account and view the dashboard.

Terminal 2: The Automation Worker (Playwright)

npx tsx worker/scraper.ts


This worker will poll the database every 15 seconds. When you trigger a form-based removal from the dashboard, this worker will launch Chromium and execute the opt-out.

🌐 Deployment Notes

To deploy Privacy Guard to production, the architecture must remain decoupled due to serverless execution limits:

The Web App (Vercel): Deploy the Next.js application to Vercel. Ensure you add all environment variables in the Vercel dashboard.

The Worker (Railway / Render): Deploy the background worker using the provided Dockerfile.worker. Standard serverless functions timeout after 10-15 seconds, which is insufficient for Playwright form scraping. A containerized environment is required for the worker to process QUEUED_FOR_AUTOMATION jobs reliably.

Resend DNS: Ensure your domain's MX and TXT records are configured in your DNS settings to allow Resend to send emails on your behalf and route inbound replies to your Vercel /api/webhooks/inbound endpoint.

📄 License

This project is licensed under the MIT License.