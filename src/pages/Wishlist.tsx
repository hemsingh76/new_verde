import React from 'react';
import { Heart, X, ShoppingBag } from 'lucide-react';
import { toast } from 'sonner';
import { useLocation } from 'wouter';
import { useGlobalState } from '../context/GlobalStateContext';
import { formatPrice } from '../services/data';
import { GoldButton } from '../components/common/GoldButton';

const Wishlist: React.FC = () => {
  const { user, wishlist, removeFromWishlist, addToCart, currency, currencyRates } = useGlobalState();
  const [, setLocation] = useLocation();

  // There is no /login route in this app — login happens via a modal
  // (LoginModal), not a page. Redirecting to '/login' here previously sent
  // users to a URL that matches nothing, falling through to the 404 page.
  // Show an inline prompt instead.
  if (!user.isLoggedIn) {
    return (
      <div className="w-full min-h-screen bg-[#1B3A2D] flex items-center justify-center px-6">
        <div className="text-center max-w-sm">
          <Heart size={48} className="mx-auto text-[#C9A84C] opacity-50 mb-8" />
          <h1 className="font-serif text-[36px] text-[#F5F0E8] mb-4">Sign in to view your wishlist.</h1>
          <p className="font-sans text-[14px] text-[rgba(245,240,232,0.6)] mb-12">
            Your saved timepieces are waiting for you.
          </p>
          <GoldButton onClick={() => setLocation('/')}>Return to Collection</GoldButton>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full bg-[#1B3A2D] min-h-screen pt-28 pb-24 px-6">
      <div className="container mx-auto max-w-5xl">

        {/* Header */}
        <div className="mb-12">
          <h1 className="font-serif text-[42px] text-[#F5F0E8] mb-2">My Wishlist</h1>
          <p className="font-sans text-[12px] tracking-[0.2em] uppercase text-[rgba(245,240,232,0.5)]">
            {wishlist.length} {wishlist.length === 1 ? 'item' : 'items'} saved
          </p>
        </div>

        {wishlist.length === 0 ? (
          <div className="text-center py-32 border border-[rgba(201,168,76,0.2)] bg-[#0F2318]">
            <Heart size={48} className="mx-auto text-[#C9A84C] mb-6" strokeWidth={1} />
            <h2 className="font-serif text-[28px] text-[#F5F0E8] mb-4">Your wishlist is empty</h2>
            <p className="font-sans text-[13px] text-[rgba(245,240,232,0.5)] mb-8">Browse the collection and save pieces you love.</p>
            <GoldButton onClick={() => setLocation('/')}>Browse Collection</GoldButton>
          </div>
        ) : (
          <div className="divide-y divide-[rgba(201,168,76,0.1)]">
            {wishlist.map(item => (
              <div key={item.id} className="flex items-center gap-6 py-6">
                {/* Image */}
                <div className="w-24 h-24 shrink-0 overflow-hidden bg-[#0F2318]">
                  <img
                    src={item.image}
                    alt={item.name}
                    className="w-full h-full object-cover grayscale hover:grayscale-0 transition-all duration-500"
                  />
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <p className="font-sans text-[10px] uppercase tracking-widest text-[rgba(245,240,232,0.5)] mb-1">{item.collection}</p>
                  <h3 className="font-serif text-[20px] text-[#F5F0E8] mb-1 truncate">{item.name}</h3>
                  <p className="font-sans text-[14px] text-[#C9A84C]">{formatPrice(item.price, currency, currencyRates[currency])}</p>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    onClick={() => {
                      addToCart({ ...item, strap: 'Alligator', size: 'Standard' });
                      removeFromWishlist(item.id);
                      toast.success('Moved to cart');
                    }}
                    className="flex items-center gap-2 px-4 py-2 border border-[#C9A84C] text-[#C9A84C] font-sans text-[11px] tracking-widest uppercase hover:bg-[#C9A84C] hover:text-[#0F2318] transition-all duration-300"
                  >
                    <ShoppingBag size={14} /> Add to Cart
                  </button>
                  <button
                    onClick={() => { removeFromWishlist(item.id); toast.success('Removed from wishlist'); }}
                    className="w-8 h-8 flex items-center justify-center text-[rgba(245,240,232,0.4)] hover:text-red-400 transition-colors"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Wishlist;