import { Thermometer, Github } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-white/5">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 mb-14">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center shadow-lg shadow-blue-500/30">
                <Thermometer className="w-4 h-4 text-white" strokeWidth={2.5} />
              </div>
              <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                CC<span className="text-blue-600 dark:text-blue-400"> Monitoring</span>
              </span>
            </div>
            <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed max-w-xs">
              Real-time cold chain monitoring for pharmaceutical and food logistics.
              Protect your products, stay compliant, act before excursions happen.
            </p>
            <div className="flex gap-3 mt-6">
              <a
                href="https://github.com/Fouad-Devv"
                target="_blank"
                rel="noopener noreferrer"
                className="w-9 h-9 rounded-lg glass flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                aria-label="GitHub"
              >
                <Github className="w-4 h-4" />
              </a>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Platform</h4>
            <ul className="space-y-3">
              {[
                { label: 'Dashboard', to: '/dashboard' },
                { label: 'Units', to: '/units' },
                { label: 'Alerts', to: '/alerts' },
                { label: 'Excursions', to: '/excursions' },
              ].map(item => (
                <li key={item.label}>
                  <Link
                    to={item.to}
                    className="text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Technology</h4>
            <ul className="space-y-3">
              {['Spring Boot', 'FastAPI / LightGBM', 'TimescaleDB', 'Keycloak IAM', 'MQTT / STOMP'].map(item => (
                <li key={item}>
                  <span className="text-sm text-slate-500 dark:text-slate-400">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-200 dark:border-white/5 pt-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-slate-500 dark:text-slate-500">
            © {year} CC Monitoring. Cold Chain Intelligence Platform.
          </p>
          <div className="flex items-center gap-6 text-xs text-slate-500 dark:text-slate-500">
            <span>ISO-8601 audit trail</span>
            <span>MQTT real-time telemetry</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
