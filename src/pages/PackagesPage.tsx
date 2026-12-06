import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { FallbackImage } from '../components/FallbackImage';
import { ASSET_PATHS, useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import type { HealthPackage } from '../types';

export function PackagesPage() {
  const { addToCart, isInCart, setCartOpen, navigate } = useApp();
  const [packages, setPackages] = useState<HealthPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  useEffect(() => {
    apiRequest<{ packages: HealthPackage[] }>('/api/packages')
      .then((res) => setPackages(Array.isArray(res?.packages) ? res.packages : []))
      .catch(() => setPackages([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Atmospheric Preventive Packages Banner */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-200 shadow-sm bg-[#1E293B]">
        <img
          src={ASSET_PATHS.packagesBackdrop}
          alt="HealthCheck Labs preventive healthcare lounge and consultation suite"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0F172A]/90 via-[#1E293B]/78 to-[#0F172A]/50"
        />
        <div className="relative z-10 px-6 py-6 sm:px-8 sm:py-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center text-white">
          <div className="lg:col-span-8 space-y-2">
            <p className="text-xs font-semibold text-[#EF5350] tracking-wide">HealthCheck Labs Preventive Bundles</p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Preventive Health Checkup Packages
            </h1>
            <p className="text-sm text-slate-200 max-w-2xl leading-relaxed">
              Curated full-body, diabetes, women&apos;s, men&apos;s, and senior citizen diagnostic packages with complimentary home collection on qualifying orders.
            </p>
          </div>
          <div className="lg:col-span-4 aspect-[16/9] rounded-xl overflow-hidden border border-white/25 bg-white/10 shadow-lg">
            <FallbackImage
              src={ASSET_PATHS.wellnessPackage}
              alt="Preventive health package diagnostic folder and wellness kit"
              fallbackTitle="HealthCheck Labs Packages"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-40 rounded-xl border border-slate-200 bg-slate-50 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {packages.map((pkg, idx) => {
            const added = isInCart('package', pkg.id);
            const discountPct = Math.round(((pkg.mrp - pkg.price) / pkg.mrp) * 100);
            const expanded = expandedId === pkg.id;

            return (
              <motion.div
                key={pkg.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: idx * 0.05 }}
                whileHover={{ y: -2 }}
                className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs hover:shadow-md transition-shadow"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                  <div className="space-y-2.5 max-w-3xl">
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#16A34A]">{pkg.tests_included_count} Parameters</span>
                      <span aria-hidden="true">·</span>
                      <span>Sample: {pkg.sample_type}</span>
                      <span aria-hidden="true">·</span>
                      <span>Report: {pkg.report_time}</span>
                      <span aria-hidden="true">·</span>
                      <span>{pkg.fasting_required ? 'Overnight fasting required' : 'No fasting needed'}</span>
                    </div>
                    <h2 className="text-xl font-bold text-[#263238]">{pkg.name}</h2>
                    <p className="text-sm text-slate-600">{pkg.description}</p>

                    <div className="flex flex-wrap gap-x-5 gap-y-1.5 pt-0.5">
                      {pkg.highlights.map((hl) => (
                        <span key={hl} className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                          <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                          <span>{hl}</span>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-row lg:flex-col items-center lg:items-end justify-between gap-3.5 shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 pt-4 lg:pt-0 lg:pl-7">
                    <div className="lg:text-right">
                      <div className="flex items-baseline gap-2 lg:justify-end">
                        <span className="text-2xl font-bold text-[#263238] font-mono tabular-nums">₹{pkg.price}</span>
                        <span className="text-xs text-slate-400 line-through font-mono tabular-nums">₹{pkg.mrp}</span>
                      </div>
                      <p className="text-xs font-medium text-[#16A34A] tabular-nums">Save {discountPct}%</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <motion.button
                        type="button"
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.96 }}
                        onClick={() => setExpandedId(expanded ? null : pkg.id)}
                        className="btn-outline-elevated inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                      >
                        <span>Tests ({pkg.included_tests?.length || 0})</span>
                        {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </motion.button>
                      <motion.button
                        type="button"
                        whileHover={{ y: -1.5, scale: 1.02 }}
                        whileTap={{ scale: 0.96 }}
                        onClick={() => {
                          if (added) {
                            setCartOpen(true);
                          } else {
                            addToCart({
                              itemType: 'package',
                              itemId: pkg.id,
                              name: pkg.name,
                              slug: pkg.slug,
                              price: pkg.price,
                              mrp: pkg.mrp,
                              meta: `${pkg.tests_included_count} parameters`,
                              fastingRequired: Boolean(pkg.fasting_required),
                            });
                          }
                        }}
                        className={`btn-elevated px-5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap ${
                          added
                            ? 'bg-emerald-50 text-[#16A34A] border border-emerald-200'
                            : 'btn-fluctuate bg-gradient-to-r from-[#E53935] to-[#C62828] text-white'
                        }`}
                      >
                        {added ? 'In Cart' : 'Book Package'}
                      </motion.button>
                    </div>
                  </div>
                </div>

                <AnimatePresence initial={false}>
                  {expanded && pkg.included_tests && pkg.included_tests.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.2 }}
                      className="mt-5 pt-4 border-t border-slate-200"
                    >
                      <h3 className="text-xs font-semibold text-slate-500 mb-2.5">Included Diagnostic Tests</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {pkg.included_tests.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => navigate(`/tests/${t.slug}`)}
                            className="text-left p-2.5 rounded-lg border border-slate-200 hover:border-slate-300 bg-[#F8FAFC] flex items-center justify-between gap-2 transition-colors"
                          >
                            <span className="text-xs font-semibold text-[#263238] truncate">{t.name}</span>
                            <span className="text-xs text-slate-500 font-mono shrink-0">{t.parameters_count}p</span>
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
