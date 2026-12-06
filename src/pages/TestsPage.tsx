import { Filter, Search } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { FallbackImage } from '../components/FallbackImage';
import { ASSET_PATHS, useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import type { BloodTest, Category } from '../types';

const PAGE_SIZE = 9;

export function TestsPage() {
  const { navigate, addToCart, isInCart, setCartOpen } = useApp();
  const initialQ = new URLSearchParams(window.location.search).get('q') || '';

  const [categories, setCategories] = useState<Category[]>([]);
  const [tests, setTests] = useState<BloodTest[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [query, setQuery] = useState(initialQ);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [fastingFilter, setFastingFilter] = useState('all');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState('popular');

  useEffect(() => {
    apiRequest<{ categories: Category[] }>('/api/categories')
      .then((res) => setCategories(res.categories))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setPage(1);
  }, [query, selectedCategory, fastingFilter, maxPrice, sortBy]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (selectedCategory !== 'all') params.set('category', selectedCategory);
    if (fastingFilter !== 'all') params.set('fasting', fastingFilter);
    if (maxPrice) params.set('maxPrice', maxPrice);
    if (sortBy) params.set('sort', sortBy);
    params.set('page', String(page));
    params.set('limit', String(PAGE_SIZE));

    apiRequest<{ tests: BloodTest[]; total: number; totalPages: number }>(`/api/tests?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        const safeTests = Array.isArray(res?.tests) ? res.tests : [];
        setTests(safeTests);
        setTotal(res?.total ?? safeTests.length);
        setTotalPages(res?.totalPages ?? 1);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load blood tests.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [query, selectedCategory, fastingFilter, maxPrice, sortBy, page]);

  const resetFilters = () => {
    setQuery('');
    setSelectedCategory('all');
    setFastingFilter('all');
    setMaxPrice('');
    setSortBy('popular');
    setPage(1);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Atmospheric Blood Testing Banner */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-200 shadow-sm bg-[#1E293B]">
        <img
          src={ASSET_PATHS.testsBackdrop}
          alt="Blood testing laboratory vials and precision diagnostic pipettes"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0F172A]/90 via-[#1E293B]/80 to-[#0F172A]/55"
        />
        <div className="relative z-10 px-6 py-6 sm:px-8 sm:py-7 flex flex-col md:flex-row md:items-end justify-between gap-4 text-white">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs font-semibold text-[#EF5350] tracking-wide">Certified Diagnostic Panels</p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Blood Tests Directory</h1>
            <p className="text-sm text-slate-200 leading-relaxed">
              Search diagnostic tests by name or code, filter by category and price, and add multiple tests to your cart.
            </p>
          </div>
          <div className="text-xs text-slate-200 font-mono tabular-nums bg-white/10 border border-white/15 backdrop-blur-xs px-3 py-1.5 rounded-lg shrink-0">
            {total} {total === 1 ? 'test' : 'tests'} available
          </div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search CBC, HbA1c, Thyroid, Vitamin D..."
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
            />
          </div>

          <div className="md:col-span-2">
            <select
              value={fastingFilter}
              onChange={(e) => setFastingFilter(e.target.value)}
              aria-label="Filter by fasting requirement"
              className="w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
            >
              <option value="all">Any Fasting</option>
              <option value="0">No Fasting Needed</option>
              <option value="1">Fasting Required</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              aria-label="Filter by maximum price"
              className="w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
            >
              <option value="">Any Price</option>
              <option value="300">Under ₹300</option>
              <option value="500">Under ₹500</option>
              <option value="750">Under ₹750</option>
            </select>
          </div>

          <div className="md:col-span-3 flex gap-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort tests"
              className="flex-1 px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
            >
              <option value="popular">Sort: Popular</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="name">Name: A to Z</option>
            </select>
            <button
              type="button"
              onClick={resetFilters}
              className="px-3 py-2.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg whitespace-nowrap shrink-0"
            >
              Reset
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0 mr-1" />
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
              selectedCategory === 'all'
                ? 'bg-[#263238] text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:text-slate-900'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.slug)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                selectedCategory === cat.slug
                  ? 'bg-[#263238] text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:text-slate-900'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-6 rounded-xl border border-red-200 bg-red-50 text-sm text-red-800 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={resetFilters} className="font-semibold underline">
            Try again
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-56 rounded-xl border border-slate-200 bg-slate-50 animate-pulse" />
          ))}
        </div>
      ) : tests.length === 0 ? (
        <div className="py-16 text-center rounded-xl border border-slate-200 bg-[#F8FAFC] space-y-3">
          <p className="text-base font-semibold text-[#263238]">No tests found</p>
          <p className="text-sm text-slate-600">Try clearing the search query or adjusting category and price filters.</p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#263238] rounded-lg"
          >
            Clear All Filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {tests.map((test, idx) => {
              const added = isInCart('test', test.id);
              const discountPct = Math.round(((test.mrp - test.price) / test.mrp) * 100);
              return (
                <motion.div
                  key={test.id}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, delay: (idx % 6) * 0.04 }}
                  whileHover={{ y: -4 }}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white shadow-xs hover:shadow-md transition-shadow overflow-hidden"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => navigate(`/tests/${test.slug}`)}
                      className="block w-full aspect-[16/9] bg-slate-100 border-b border-slate-200 overflow-hidden"
                      aria-label={`View ${test.name} details`}
                    >
                      <FallbackImage
                        src={test.image_url || ASSET_PATHS.bloodVials}
                        alt={test.name}
                        fallbackTitle={test.category_name || test.name}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    </button>
                    <div className="px-6 pt-5">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="truncate">{test.category_name}</span>
                        <span className="font-mono shrink-0">{test.code}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate(`/tests/${test.slug}`)}
                        className="text-left text-base font-bold text-[#263238] hover:text-[#E53935] mt-2 block transition-colors"
                      >
                        {test.name}
                      </button>
                      <p className="text-sm text-slate-600 mt-2 line-clamp-2">{test.short_description}</p>
                      <div className="mt-3 text-xs text-slate-500 space-y-1">
                        <div>Sample: {test.sample_type}</div>
                        <div>
                          {test.parameters_count} {test.parameters_count === 1 ? 'parameter' : 'parameters'} · {test.report_time} ·{' '}
                          {test.fasting_required ? `${test.fasting_hours}h fasting` : 'No fasting'}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="px-6 pb-6 pt-4 mt-5 border-t border-slate-100 flex items-center justify-between gap-3">
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-lg font-bold text-[#263238] font-mono tabular-nums">₹{test.price}</span>
                        {test.mrp > test.price && (
                          <span className="text-xs text-slate-400 line-through font-mono tabular-nums">₹{test.mrp}</span>
                        )}
                      </div>
                      {discountPct > 0 && (
                        <span className="text-xs font-medium text-[#16A34A] tabular-nums">{discountPct}% off</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <motion.button
                        type="button"
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.96 }}
                        onClick={() => navigate(`/tests/${test.slug}`)}
                        className="btn-outline-elevated px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                      >
                        View Details
                      </motion.button>
                      <motion.button
                        type="button"
                        whileHover={{ y: -1.5, scale: 1.03 }}
                        whileTap={{ scale: 0.95 }}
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
                        className={`btn-elevated px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap ${
                          added
                            ? 'bg-emerald-50 text-[#16A34A] border border-emerald-200'
                            : 'bg-gradient-to-r from-[#E53935] to-[#C62828] text-white'
                        }`}
                      >
                        {added ? 'In Cart' : 'Add'}
                      </motion.button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3.5 py-2 text-xs font-semibold border border-slate-200 rounded-lg disabled:opacity-40 hover:bg-slate-50"
              >
                Previous
              </button>
              {Array.from({ length: totalPages }).map((_, idx) => {
                const pNum = idx + 1;
                return (
                  <button
                    key={pNum}
                    type="button"
                    onClick={() => setPage(pNum)}
                    className={`w-9 h-9 text-xs font-mono font-semibold rounded-lg border ${
                      page === pNum
                        ? 'bg-[#263238] text-white border-[#263238]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {pNum}
                  </button>
                );
              })}
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3.5 py-2 text-xs font-semibold border border-slate-200 rounded-lg disabled:opacity-40 hover:bg-slate-50"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
