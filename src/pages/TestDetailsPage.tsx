import { ArrowLeft, CheckCircle2, Clock, Droplet, Info } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FallbackImage } from '../components/FallbackImage';
import { ASSET_PATHS, useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import type { BloodTest } from '../types';

export function TestDetailsPage({ slug }: { slug: string }) {
  const { navigate, addToCart, isInCart, setCartOpen } = useApp();
  const [test, setTest] = useState<BloodTest | null>(null);
  const [relatedTests, setRelatedTests] = useState<BloodTest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiRequest<{ test: BloodTest; relatedTests?: BloodTest[] }>(`/api/tests/${encodeURIComponent(slug)}`)
      .then((res) => {
        if (!active) return;
        setTest(res.test);
        setRelatedTests(res.relatedTests || []);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Test not found.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="h-96 rounded-xl bg-slate-50 border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (error || !test) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#263238]">Blood test unavailable</h1>
        <p className="text-sm text-slate-600">{error || 'This diagnostic test could not be found.'}</p>
        <button
          type="button"
          onClick={() => navigate('/tests')}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#263238] rounded-lg"
        >
          Back to Blood Tests
        </button>
      </div>
    );
  }

  const added = isInCart('test', test.id);
  const discountPct = Math.round(((test.mrp - test.price) / test.mrp) * 100);

  const handleBookNow = () => {
    if (!added) {
      addToCart({
        itemType: 'test',
        itemId: test.id,
        name: test.name,
        slug: test.slug,
        price: test.price,
        mrp: test.mrp,
        meta: `${test.parameters_count} parameters`,
        fastingRequired: Boolean(test.fasting_required),
      });
    }
    navigate('/book');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-7">
      <button
        type="button"
        onClick={() => navigate('/tests')}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-[#263238]"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Blood Tests</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        <div className="lg:col-span-8 space-y-6">
          <div className="space-y-3 border-b border-slate-200 pb-6">
            <div className="text-xs text-slate-500 flex items-center gap-2">
              <span>{test.category_name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{test.code}</span>
            </div>
            <h1 className="text-3xl font-bold text-[#263238] tracking-tight">{test.name}</h1>
            <p className="text-base text-slate-600 leading-relaxed">{test.description}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 bg-[#F8FAFC]">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Droplet className="w-4 h-4 text-[#E53935]" />
                <span>Sample Type</span>
              </div>
              <p className="text-sm font-semibold text-[#263238] mt-1.5">{test.sample_type}</p>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 bg-[#F8FAFC]">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Clock className="w-4 h-4 text-[#16A34A]" />
                <span>Report Delivery Time</span>
              </div>
              <p className="text-sm font-semibold text-[#263238] mt-1.5">{test.report_time}</p>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 bg-[#F8FAFC]">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Info className="w-4 h-4 text-slate-600" />
                <span>Fasting Requirements</span>
              </div>
              <p className="text-sm font-semibold text-[#263238] mt-1.5">
                {test.fasting_required ? `${test.fasting_hours} hrs overnight fasting` : 'No fasting required'}
              </p>
            </div>
          </div>

          {/* Preparation Instructions + Medical Notice */}
          <div className="p-6 rounded-xl border border-slate-200 bg-white space-y-2.5">
            <h2 className="text-lg font-bold text-[#263238]">Preparation Instructions</h2>
            <p className="text-sm text-slate-700 leading-relaxed">{test.preparation_instructions}</p>
            <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
              Clinical Notice: Sample dummy medical information is shown for demonstration. All preparation instructions must be verified with a qualified diagnostic provider before testing.
            </p>
          </div>

          {/* Included Biomarkers Table */}
          <div className="space-y-3">
            <h2 className="text-lg font-bold text-[#263238]">
              Parameters Included ({test.parameters.length || test.parameters_count})
            </h2>
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8FAFC] border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Parameter</th>
                    <th className="px-4 py-3">Unit</th>
                    <th className="px-4 py-3">Reference Range</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {test.parameters.map((p) => (
                    <tr key={p.name}>
                      <td className="px-4 py-3 font-medium text-[#263238]">{p.name}</td>
                      <td className="px-4 py-3 text-slate-600 font-mono text-xs">{p.unit || '-'}</td>
                      <td className="px-4 py-3 text-slate-600 font-mono text-xs tabular-nums">{p.referenceRange || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Contiguous Purchase Module */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="aspect-[4/3] bg-slate-100 border-b border-slate-200">
              <FallbackImage
                src={test.image_url || ASSET_PATHS.bloodVials}
                alt={test.name}
                fallbackTitle={test.sample_type}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 space-y-5">
              <div>
                <div className="flex items-baseline gap-2.5">
                  <span className="text-3xl font-bold text-[#263238] font-mono tabular-nums">₹{test.price}</span>
                  {test.mrp > test.price && (
                    <span className="text-sm text-slate-400 line-through font-mono tabular-nums">₹{test.mrp}</span>
                  )}
                  {discountPct > 0 && (
                    <span className="text-xs font-semibold text-[#16A34A] tabular-nums">{discountPct}% off</span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-1">Inclusive of sterile kit &amp; online PDF report</p>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleBookNow}
                  className="btn-elevated btn-fluctuate w-full py-3 px-4 text-sm font-semibold text-white bg-gradient-to-r from-[#E53935] to-[#C62828] rounded-lg"
                >
                  Book Now
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (added) {
                      setCartOpen(true);
                    } else {
                      addToCart({
                        itemType: 'test',
                        itemId: test.id,
                        name: test.name,
                        slug: test.slug,
                        price: test.price,
                        mrp: test.mrp,
                        meta: `${test.parameters_count} parameters`,
                        fastingRequired: Boolean(test.fasting_required),
                      });
                    }
                  }}
                  className="btn-outline-elevated w-full py-2.5 px-4 text-sm font-semibold text-[#263238] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                >
                  {added ? 'View in My Cart' : 'Add to Cart'}
                </button>
              </div>

              <ul className="space-y-2 pt-3 border-t border-slate-100 text-xs text-slate-600">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                  <span>Home collection or clinic visit options</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                  <span>Digital PDF report with reference ranges</span>
                </li>
              </ul>
            </div>
          </div>
        </aside>
      </div>

      {/* Related Tests */}
      {relatedTests.length > 0 && (
        <section className="pt-8 border-t border-slate-200 space-y-5">
          <h2 className="text-xl font-bold text-[#263238]">Related Blood Tests</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {relatedTests.map((rel) => (
              <div key={rel.id} className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between">
                <div>
                  <button
                    type="button"
                    onClick={() => navigate(`/tests/${rel.slug}`)}
                    className="block w-full aspect-[16/9] bg-slate-100 border-b border-slate-200 overflow-hidden"
                    aria-label={`View ${rel.name} details`}
                  >
                    <FallbackImage
                      src={rel.image_url || ASSET_PATHS.bloodVials}
                      alt={rel.name}
                      fallbackTitle={rel.category_name || rel.name}
                      className="w-full h-full object-cover"
                    />
                  </button>
                  <div className="p-5 pb-3">
                    <p className="text-xs text-slate-500">{rel.category_name} · {rel.report_time}</p>
                    <button
                      type="button"
                      onClick={() => navigate(`/tests/${rel.slug}`)}
                      className="text-left text-base font-bold text-[#263238] hover:text-[#E53935] mt-1.5 block"
                    >
                      {rel.name}
                    </button>
                    <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">{rel.short_description}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between px-5 pb-5 pt-3 border-t border-slate-100">
                  <span className="font-mono font-bold text-[#263238] tabular-nums">₹{rel.price}</span>
                  <button
                    type="button"
                    onClick={() => navigate(`/tests/${rel.slug}`)}
                    className="text-xs font-semibold text-[#E53935] hover:underline"
                  >
                    View Details
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
