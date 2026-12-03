import {
  Thermometer,
  Zap,
  BrainCircuit,
  Package,
  ShieldCheck,
  ArrowRight,
  Activity,
  AlertTriangle,
  TrendingUp,
  Wifi,
  ChevronRight,
  CheckCircle2,
  BarChart3,
  Lock,
  Server,
  Smartphone,
} from 'lucide-react';
import { useKeycloak } from '../auth/KeycloakContext';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchUnits } from '../api/units';

// ── Hero ──────────────────────────────────────────────────────────────────────

function Hero() {
  const { login, authenticated } = useKeycloak();
  const navigate = useNavigate();

  const { data: units } = useQuery({
    queryKey: ['units'],
    queryFn: fetchUnits,
    enabled: authenticated,
    retry: false,
  });

  const unitCount = units?.length ?? 7;

  return (
    <section className="relative min-h-[90vh] flex items-center justify-center overflow-hidden pt-24 pb-16">
      {/* Background */}
      <div className="absolute inset-0 bg-gradient-to-b from-blue-50 via-white to-slate-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950" />
      <div className="absolute inset-0 bg-grid-pattern opacity-40 dark:opacity-100" />

      {/* Glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[800px] h-[500px] bg-blue-500/10 dark:bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/3 left-1/4 w-96 h-96 bg-indigo-500/5 dark:bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/3 right-1/4 w-72 h-72 bg-cyan-500/5 dark:bg-cyan-600/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <div className="inline-flex items-center gap-2 glass rounded-full px-4 py-1.5 mb-8">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse-slow" />
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            Live cold chain monitoring
          </span>
          <ChevronRight className="w-3 h-3 text-slate-400 dark:text-slate-500" />
        </div>

        <h1 className="text-5xl md:text-7xl lg:text-8xl font-black tracking-tight mb-6 leading-[1.05]">
          <span className="gradient-text">Cold Chain</span>
          <br />
          <span className="text-slate-900 dark:text-white">Intelligence.</span>
        </h1>

        <p className="text-lg md:text-xl text-slate-600 dark:text-slate-400 max-w-2xl mx-auto mb-10 leading-relaxed">
          Real-time IoT monitoring, ML-powered predictions, and ERP-integrated quality decisions
          — all from a single platform built for pharmaceutical and food logistics.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <button
            onClick={() => (authenticated ? navigate('/dashboard') : login())}
            className="btn-primary text-base px-8 py-4 shadow-2xl shadow-blue-500/30"
          >
            {authenticated ? 'Open Dashboard' : 'Start Monitoring'}
            <ArrowRight className="w-5 h-5" />
          </button>
          <a href="#features" className="btn-secondary text-base px-8 py-4">
            Explore Features
          </a>
        </div>

        <div className="mt-16 grid grid-cols-2 md:grid-cols-4 gap-4 max-w-3xl mx-auto">
          {[
            { label: 'Units monitored', value: `${unitCount}`, icon: Activity, color: 'text-emerald-600 dark:text-emerald-400' },
            { label: 'AI forecast', value: '30 min', icon: BrainCircuit, color: 'text-purple-600 dark:text-purple-400' },
            { label: 'Telemetry', value: 'MQTT', icon: Wifi, color: 'text-blue-600 dark:text-blue-400' },
            { label: 'Audit', value: 'ISO-8601', icon: ShieldCheck, color: 'text-cyan-600 dark:text-cyan-400' },
          ].map(stat => (
            <div key={stat.label} className="glass rounded-2xl p-4 text-center">
              <stat.icon className={`w-5 h-5 mx-auto mb-2 ${stat.color}`} />
              <div className="text-2xl font-bold text-slate-900 dark:text-white">{stat.value}</div>
              <div className="text-xs text-slate-500 dark:text-slate-500 mt-0.5">{stat.label}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── Features ──────────────────────────────────────────────────────────────────

const FEATURES = [
  {
    icon: Activity,
    title: 'Real-Time Monitoring',
    description:
      'Continuous temperature and humidity streams from all cold storage units via MQTT. Sub-second sensor ingestion with TimescaleDB time-series storage.',
    color: 'from-blue-500/15 to-blue-600/10 dark:from-blue-500/20 dark:to-blue-600/10',
    border: 'border-blue-200 dark:border-blue-500/20',
    iconBg: 'bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400',
    tags: ['MQTT', 'WebSocket', 'TimescaleDB'],
  },
  {
    icon: BrainCircuit,
    title: 'AI Predictions',
    description:
      'Per-unit LightGBM models auto-retrain on real sensor history. Predict temperature 30 minutes ahead with confidence scores — act before excursions happen.',
    color: 'from-purple-500/15 to-purple-600/10 dark:from-purple-500/20 dark:to-purple-600/10',
    border: 'border-purple-200 dark:border-purple-500/20',
    iconBg: 'bg-purple-50 dark:bg-purple-500/10 text-purple-600 dark:text-purple-400',
    tags: ['LightGBM', 'Per-unit models', 'Auto-retrain'],
  },
  {
    icon: AlertTriangle,
    title: 'Anomaly Detection',
    description:
      'Isolation Forest models detect abnormal readings per storage unit before they breach thresholds. Instant STOMP WebSocket alerts pushed to all clients.',
    color: 'from-orange-500/15 to-orange-600/10 dark:from-orange-500/20 dark:to-orange-600/10',
    border: 'border-orange-200 dark:border-orange-500/20',
    iconBg: 'bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400',
    tags: ['Isolation Forest', 'Real-time', 'STOMP'],
  },
  {
    icon: Package,
    title: 'ERP Integration',
    description:
      'Bidirectional sync with Odoo 17 via JSON-RPC. Scan lot barcodes, review temperature exposure, and push quality decisions directly to your ERP.',
    color: 'from-emerald-500/15 to-emerald-600/10 dark:from-emerald-500/20 dark:to-emerald-600/10',
    border: 'border-emerald-200 dark:border-emerald-500/20',
    iconBg: 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    tags: ['Odoo 17', 'JSON-RPC', 'Lot tracking'],
  },
  {
    icon: ShieldCheck,
    title: 'Secure by Design',
    description:
      'Keycloak OAuth2/OIDC with PKCE for all clients. Role-based access control across ADMIN, QUALITY_MANAGER, OPERATOR, DRIVER, and MANAGER.',
    color: 'from-cyan-500/15 to-cyan-600/10 dark:from-cyan-500/20 dark:to-cyan-600/10',
    border: 'border-cyan-200 dark:border-cyan-500/20',
    iconBg: 'bg-cyan-50 dark:bg-cyan-500/10 text-cyan-600 dark:text-cyan-400',
    tags: ['Keycloak 24', 'PKCE', 'RBAC'],
  },
  {
    icon: TrendingUp,
    title: 'Excursion Tracking',
    description:
      'Full excursion lifecycle with MKT calculation, affected lot linking, and corrective action workflow. Complete audit trail for regulatory compliance.',
    color: 'from-rose-500/15 to-rose-600/10 dark:from-rose-500/20 dark:to-rose-600/10',
    border: 'border-rose-200 dark:border-rose-500/20',
    iconBg: 'bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400',
    tags: ['MKT', 'Audit trail', 'Compliance'],
  },
];

function Features() {
  return (
    <section id="features" className="py-24 relative">
      <div className="absolute inset-0 bg-gradient-to-b from-slate-50 via-white to-slate-50 dark:from-slate-950 dark:via-slate-900/50 dark:to-slate-950 pointer-events-none" />
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <p className="section-label mb-3">Platform Features</p>
          <h2 className="text-4xl md:text-5xl font-black text-slate-900 dark:text-white mb-4">
            Everything your cold chain needs
          </h2>
          <p className="text-lg text-slate-600 dark:text-slate-400 max-w-xl mx-auto">
            From raw sensor data to quality decisions — one integrated platform.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURES.map(f => (
            <div
              key={f.title}
              className={`relative rounded-2xl border ${f.border} bg-gradient-to-br ${f.color} p-6 hover:scale-[1.02] transition-transform duration-300`}
            >
              <div className={`w-10 h-10 rounded-xl ${f.iconBg} flex items-center justify-center mb-4`}>
                <f.icon className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">{f.title}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
                {f.description}
              </p>
              <div className="flex flex-wrap gap-2">
                {f.tags.map(tag => (
                  <span
                    key={tag}
                    className="text-xs font-medium text-slate-700 dark:text-slate-300 glass px-2.5 py-1 rounded-full"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── Technology ────────────────────────────────────────────────────────────────

const STACK = [
  { layer: 'Web', items: ['React 18', 'Vite', 'TypeScript', 'TanStack Query'], icon: Activity },
  { layer: 'Mobile', items: ['React Native', 'Expo 58', 'TypeScript', 'TanStack Query'], icon: Smartphone },
  { layer: 'Gateway', items: ['Spring Cloud Gateway', 'Resilience4j', 'Redis rate-limit'], icon: Server },
  { layer: 'Backend', items: ['Spring Boot 3', 'Java 21', 'JPA / Flyway', 'STOMP WebSocket'], icon: Server },
  { layer: 'AI', items: ['FastAPI', 'LightGBM', 'Isolation Forest', 'scikit-learn'], icon: BrainCircuit },
  { layer: 'Auth', items: ['Keycloak 24', 'OAuth2 / OIDC', 'JWT RS256', 'PKCE'], icon: Lock },
  { layer: 'Database', items: ['PostgreSQL 16', 'TimescaleDB', 'Flyway migrations'], icon: BarChart3 },
];

function Technology() {
  return (
    <section id="technology" className="py-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <p className="section-label mb-3">Tech Stack</p>
          <h2 className="text-4xl md:text-5xl font-black text-slate-900 dark:text-white mb-4">
            Built on proven technology
          </h2>
          <p className="text-lg text-slate-600 dark:text-slate-400 max-w-xl mx-auto">
            Production-grade components, fully containerised with Docker Compose.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {STACK.map(s => (
            <div key={s.layer} className="glass rounded-2xl p-6 glass-hover group">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-500/10 flex items-center justify-center">
                  <s.icon className="w-4.5 h-4.5 text-blue-600 dark:text-blue-400" />
                </div>
                <h3 className="font-bold text-slate-900 dark:text-white">{s.layer}</h3>
              </div>
              <ul className="space-y-2">
                {s.items.map(item => (
                  <li
                    key={item}
                    className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── How it works ──────────────────────────────────────────────────────────────

const STEPS = [
  {
    step: '01',
    title: 'Connect sensors',
    desc: 'Sensors publish temperature and humidity over MQTT. The simulator ships out-of-the-box with realistic physics-based profiles.',
    color: 'text-blue-600 dark:text-blue-400',
  },
  {
    step: '02',
    title: 'Monitor & predict',
    desc: 'The core service ingests every reading, runs anomaly detection, and feeds per-unit LightGBM models that forecast the next 30 minutes.',
    color: 'text-purple-600 dark:text-purple-400',
  },
  {
    step: '03',
    title: 'Act on insights',
    desc: 'Acknowledge alerts, review excursions, scan lot barcodes, and push quality decisions to Odoo ERP — from web or mobile.',
    color: 'text-emerald-600 dark:text-emerald-400',
  },
];

function HowItWorks() {
  return (
    <section id="about" className="py-24 relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-blue-50 via-white to-purple-50 dark:from-blue-950/30 dark:via-slate-950 dark:to-purple-950/20 pointer-events-none" />
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <p className="section-label mb-3">Workflow</p>
          <h2 className="text-4xl md:text-5xl font-black text-slate-900 dark:text-white mb-4">
            Three steps to full visibility
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {STEPS.map((s, i) => (
            <div key={s.step} className="relative">
              {i < STEPS.length - 1 && (
                <div className="hidden md:block absolute top-10 left-full w-full h-px bg-gradient-to-r from-slate-300 dark:from-white/15 to-transparent z-0 -translate-x-8" />
              )}
              <div className="relative z-10">
                <div className={`text-5xl font-black ${s.color} opacity-30 mb-4 font-mono`}>
                  {s.step}
                </div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-3">{s.title}</h3>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{s.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── CTA ───────────────────────────────────────────────────────────────────────

function CTA() {
  const { login, authenticated } = useKeycloak();
  const navigate = useNavigate();

  return (
    <section className="py-24">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <div className="relative rounded-3xl overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/20 via-indigo-500/15 to-purple-500/20 dark:from-blue-600/30 dark:via-indigo-600/20 dark:to-purple-600/30" />
          <div className="absolute inset-0 bg-grid-pattern opacity-30 dark:opacity-50" />
          <div className="relative glass rounded-3xl border border-blue-300 dark:border-blue-500/20 p-12 md:p-16">
            <div className="w-14 h-14 rounded-2xl bg-blue-100 dark:bg-blue-500/20 border border-blue-200 dark:border-blue-500/30 flex items-center justify-center mx-auto mb-6">
              <Thermometer className="w-7 h-7 text-blue-600 dark:text-blue-400" />
            </div>
            <h2 className="text-4xl md:text-5xl font-black text-slate-900 dark:text-white mb-4">
              Protect your cold chain
            </h2>
            <p className="text-lg text-slate-600 dark:text-slate-400 mb-8 max-w-lg mx-auto">
              Sign in to access real-time dashboards, AI predictions, alert management, and ERP-integrated quality decisions.
            </p>
            <button
              onClick={() => (authenticated ? navigate('/dashboard') : login())}
              className="btn-primary text-base px-10 py-4 shadow-2xl shadow-blue-500/30 mx-auto"
            >
              {authenticated ? 'Open Dashboard' : 'Sign In to Platform'}
              <Zap className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function LandingPage() {
  return (
    <>
      <Hero />
      <Features />
      <Technology />
      <HowItWorks />
      <CTA />
    </>
  );
}
