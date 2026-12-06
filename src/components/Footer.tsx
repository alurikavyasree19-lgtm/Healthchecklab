import { useApp } from '../context/AppContext';
import { BrandLogo } from './BrandLogo';

export function Footer() {
  const { navigate } = useApp();

  return (
    <footer className="bg-[#263238] text-slate-300 border-t border-slate-700 mt-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-1 md:grid-cols-4 gap-8">
        <div className="md:col-span-2 space-y-3">
          <div>
            <BrandLogo variant="dark" />
          </div>
          <p className="text-xs font-semibold text-slate-200">Your Health. Our Priority.</p>
          <p className="text-sm text-slate-300 max-w-md leading-relaxed">
            Diagnostic blood testing, preventive health packages, certified home sample collection, and verified digital PDF reports across modern automated laboratories.
          </p>
          <p className="text-xs text-slate-400 pt-2">
            Barcoded Cold-Chain Sample Logistics · MD Pathologist Verified Sample Reports
          </p>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-white">Diagnostics</h3>
          <ul className="space-y-2 text-sm text-slate-300">
            <li>
              <button type="button" onClick={() => navigate('/tests')} className="hover:text-white transition-colors">
                Blood Tests
              </button>
            </li>
            <li>
              <button type="button" onClick={() => navigate('/packages')} className="hover:text-white transition-colors">
                Health Packages
              </button>
            </li>
            <li>
              <button type="button" onClick={() => navigate('/book')} className="hover:text-white transition-colors">
                Book Home Collection
              </button>
            </li>
            <li>
              <button type="button" onClick={() => navigate('/results')} className="hover:text-white transition-colors">
                Test Results
              </button>
            </li>
          </ul>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-white">Portals &amp; Support</h3>
          <ul className="space-y-2 text-sm text-slate-300">
            <li>
              <button type="button" onClick={() => navigate('/login')} className="hover:text-white transition-colors">
                Customer Login
              </button>
            </li>
            <li>
              <button type="button" onClick={() => navigate('/register')} className="hover:text-white transition-colors">
                Register Account
              </button>
            </li>
            <li>
              <button type="button" onClick={() => navigate('/doctor/login')} className="hover:text-white transition-colors">
                Doctor Portal
              </button>
            </li>
            <li>
              <button type="button" onClick={() => navigate('/admin/login')} className="hover:text-white transition-colors">
                Admin Portal
              </button>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-700/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <span>© {new Date().getFullYear()} HealthCheck Labs. Demonstration environment using sample diagnostic records.</span>
          <span>Razorpay Test / Demo Mode Supported</span>
        </div>
      </div>
    </footer>
  );
}
