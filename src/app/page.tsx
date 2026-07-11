import Link from "next/link";
import { Shield, Search, Mail, CheckCircle } from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      {/* Nav */}
      <nav className="border-b border-slate-700/50 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-6 h-6 text-emerald-400" />
            <span className="text-lg font-bold text-white">Privacy Guard</span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/auth/login"
              className="px-4 py-2 text-sm text-slate-300 hover:text-white transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/auth/signup"
              className="px-4 py-2 text-sm bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors"
            >
              Get Started
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <main className="max-w-6xl mx-auto px-6 py-24">
        <div className="text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm mb-6">
            <Shield className="w-3.5 h-3.5" />
            Privacy-as-a-Service
          </div>

          <h1 className="text-4xl md:text-6xl font-bold text-white leading-tight mb-6">
            Take Back Control of{" "}
            <span className="text-emerald-400">Your Data</span>
          </h1>

          <p className="text-lg text-slate-400 mb-10 max-w-2xl mx-auto">
            Privacy Guard scans for data breaches, identifies brokers selling
            your personal information, and automates legally binding deletion
            requests under CCPA and GDPR.
          </p>

          <Link
            href="/auth/signup"
            className="inline-flex items-center gap-2 px-8 py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl transition-colors text-lg"
          >
            Start Protecting Your Privacy
          </Link>
        </div>

        {/* Features */}
        <div className="grid md:grid-cols-3 gap-6 mt-24">
          {[
            {
              icon: Search,
              title: "Breach Detection",
              desc: "Scan your email against billions of compromised records to find where your data has been exposed.",
            },
            {
              icon: Mail,
              title: "Automated Deletion",
              desc: "Generate and send legally compliant CCPA/GDPR deletion requests to 15+ data brokers automatically.",
            },
            {
              icon: CheckCircle,
              title: "Track & Verify",
              desc: "Monitor every request from sent to confirmed deleted, with a real-time privacy score dashboard.",
            },
          ].map((feature) => (
            <div
              key={feature.title}
              className="p-6 bg-slate-800/40 border border-slate-700/50 rounded-xl"
            >
              <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-emerald-500/10 mb-4">
                <feature.icon className="w-5 h-5 text-emerald-400" />
              </div>
              <h3 className="text-lg font-semibold text-white mb-2">
                {feature.title}
              </h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                {feature.desc}
              </p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
