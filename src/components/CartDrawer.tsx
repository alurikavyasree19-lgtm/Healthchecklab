import { ArrowRight, Minus, Plus, ShieldCheck, ShoppingBag, Sparkles, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useApp } from '../context/AppContext';

export function CartDrawer() {
  const {
    cart,
    cartCount,
    cartOpen,
    setCartOpen,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    cartSubtotal,
    cartSavings,
    navigate,
  } = useApp();

  const freeCollectionThreshold = 999;
  const remainingForFreeHome = Math.max(0, freeCollectionThreshold - cartSubtotal);
  const progressPct = Math.min(100, Math.round((cartSubtotal / freeCollectionThreshold) * 100));

  return (
    <AnimatePresence>
      {cartOpen && (
        <motion.div
          key="cart-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={() => setCartOpen(false)}
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Booking Cart"
        >
          <motion.div
            key="cart-panel"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white h-full flex flex-col border-l border-slate-200 shadow-2xl"
          >
            {/* Elevated Dark-Slate Gradient Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-[#263238] via-[#1E293B] to-[#263238] text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-4 h-4 text-[#EF5350]" />
                </div>
                <div>
                  <h2 className="text-base font-bold tracking-tight">My Diagnostic Cart</h2>
                  <p className="text-xs text-slate-300 font-mono tabular-nums">
                    {cartCount} {cartCount === 1 ? 'item' : 'items'} selected
                  </p>
                </div>
              </div>
              <motion.button
                type="button"
                whileHover={{ rotate: 90, scale: 1.06 }}
                whileTap={{ scale: 0.92 }}
                onClick={() => setCartOpen(false)}
                className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
                aria-label="Close cart"
              >
                <X className="w-5 h-5" />
              </motion.button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {cart.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-center py-12 px-4 space-y-4 rounded-xl bg-slate-50 border border-slate-200/80"
                >
                  <div className="w-12 h-12 mx-auto rounded-xl bg-white border border-slate-200 shadow-xs flex items-center justify-center">
                    <ShoppingBag className="w-5 h-5 text-[#E53935]" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-[#263238]">Your diagnostic cart is empty</p>
                    <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                      Add blood tests or preventive health packages to book doorstep sample collection or a lab visit.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2.5 pt-1">
                    <motion.button
                      type="button"
                      whileHover={{ y: -1.5, scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => {
                        setCartOpen(false);
                        navigate('/tests');
                      }}
                      className="btn-elevated btn-fluctuate px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#E53935] to-[#C62828] rounded-lg whitespace-nowrap"
                    >
                      Browse Blood Tests
                    </motion.button>
                    <motion.button
                      type="button"
                      whileHover={{ y: -1, scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => {
                        setCartOpen(false);
                        navigate('/packages');
                      }}
                      className="btn-outline-elevated px-4 py-2 text-xs font-semibold text-[#263238] bg-white border border-slate-200 hover:border-slate-300 rounded-lg whitespace-nowrap"
                    >
                      Health Packages
                    </motion.button>
                  </div>
                </motion.div>
              ) : (
                <>
                  {/* Free Home Collection Progress Bar */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      {remainingForFreeHome === 0 ? (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#16A34A]">
                          <ShieldCheck className="w-4 h-4 shrink-0" />
                          <span>Free Home Collection unlocked!</span>
                        </span>
                      ) : (
                        <span className="text-slate-700">
                          Add <span className="font-mono font-bold text-[#E53935] tabular-nums">₹{remainingForFreeHome}</span> more for free home pickup
                        </span>
                      )}
                      <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
                        {progressPct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${progressPct}%` }}
                        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                        className={`h-full rounded-full ${
                          remainingForFreeHome === 0 ? 'bg-[#16A34A]' : 'bg-gradient-to-r from-[#E53935] to-[#F59E0B]'
                        }`}
                      />
                    </div>
                  </div>

                  <ul className="space-y-2.5">
                    <AnimatePresence initial={false}>
                      {cart.map((item) => (
                        <motion.li
                          key={`${item.itemType}-${item.itemId}`}
                          layout
                          initial={{ opacity: 0, x: 16 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -20, height: 0 }}
                          transition={{ duration: 0.2 }}
                          className="p-3.5 rounded-xl border border-slate-200 bg-white shadow-xs hover:border-slate-300 transition-colors flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-medium text-slate-500">
                              {item.itemType === 'package' ? 'Health Package' : 'Blood Test'} · {item.meta}
                            </p>
                            <p className="text-sm font-bold text-[#263238] mt-0.5 leading-snug">{item.name}</p>
                            {item.fastingRequired && (
                              <p className="text-[11px] text-amber-700 font-medium mt-1">Overnight fasting required</p>
                            )}
                            <div className="mt-2.5 inline-flex items-center border border-slate-200 rounded-lg bg-slate-50 p-0.5">
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.85 }}
                                onClick={() => updateCartQuantity(item.itemType, item.itemId, -1)}
                                className="p-1.5 text-slate-600 hover:text-[#263238] hover:bg-white rounded-md transition-colors"
                                aria-label={`Decrease quantity for ${item.name}`}
                              >
                                <Minus className="w-3 h-3" />
                              </motion.button>
                              <span className="px-2.5 text-xs font-mono font-bold tabular-nums text-[#263238]">
                                {item.quantity}
                              </span>
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.85 }}
                                onClick={() => updateCartQuantity(item.itemType, item.itemId, 1)}
                                className="p-1.5 text-slate-600 hover:text-[#263238] hover:bg-white rounded-md transition-colors"
                                aria-label={`Increase quantity for ${item.name}`}
                              >
                                <Plus className="w-3 h-3" />
                              </motion.button>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <div className="text-right">
                              <div className="text-sm font-bold text-[#263238] font-mono tabular-nums">
                                ₹{item.price * item.quantity}
                              </div>
                              {item.mrp > item.price && (
                                <div className="text-[11px] text-slate-400 line-through font-mono tabular-nums">
                                  ₹{item.mrp * item.quantity}
                                </div>
                              )}
                            </div>
                            <motion.button
                              type="button"
                              whileHover={{ scale: 1.08 }}
                              whileTap={{ scale: 0.9 }}
                              onClick={() => removeFromCart(item.itemType, item.itemId)}
                              className="p-1.5 text-slate-400 hover:text-[#E53935] hover:bg-red-50 rounded-lg transition-colors"
                              aria-label={`Remove ${item.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </motion.button>
                          </div>
                        </motion.li>
                      ))}
                    </AnimatePresence>
                  </ul>
                </>
              )}
            </div>

            {cart.length > 0 && (
              <div className="px-5 py-4 border-t border-slate-200 bg-[#F8FAFC] space-y-3.5">
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span className="font-mono font-bold text-[#263238] tabular-nums">₹{cartSubtotal}</span>
                  </div>
                  {cartSavings > 0 && (
                    <div className="flex justify-between text-[#16A34A] text-xs font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Catalog Savings</span>
                      </span>
                      <span className="font-mono tabular-nums">-₹{cartSavings}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  <motion.button
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={clearCart}
                    className="btn-outline-elevated px-3.5 py-2.5 text-xs font-semibold text-slate-600 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg"
                  >
                    Clear
                  </motion.button>
                  <motion.button
                    type="button"
                    whileHover={{ y: -1.5, scale: 1.015 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => {
                      setCartOpen(false);
                      navigate('/book');
                    }}
                    className="btn-elevated btn-fluctuate flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#E53935] to-[#C62828] rounded-lg"
                  >
                    <span>Proceed to Booking</span>
                    <ArrowRight className="w-4 h-4" />
                  </motion.button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
