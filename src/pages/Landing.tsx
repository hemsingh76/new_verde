import React, { useEffect, useState, useRef } from 'react';
import { useLocation } from 'wouter';
import { WatchCard } from '../components/common/WatchCard';
// Replaces `import { WATCHES } from '../services/data'` — the homepage now
// reads live from Supabase instead of the static 6-item array.
import { useWatches } from '../hooks/useWatches';
import { useAnimatedCounter } from '../hooks/useAnimatedCounter';
import { SEOHead } from '../components/common/SEOHead';

const Landing: React.FC = () => {
  const [splashDone, setSplashDone] = useState(true);
  const [filter, setFilter] = useState('ALL');
  const gridRef = useRef<HTMLDivElement>(null);
  const [location] = useLocation();
  const categories = ['ALL', 'DRESS', 'SPORT', 'PERPETUAL', 'LIMITED', 'BESPOKE'];

  // Read ?filter= from URL and scroll to collections
  useEffect(() => {
    const applyFilter = () => {
      const params = new URLSearchParams(window.location.search);
      const urlFilter = params.get('filter');
      if (urlFilter && categories.includes(urlFilter)) {
        setFilter(urlFilter);
      } else {
        setFilter('ALL');
      }
      setTimeout(() => {
        document.getElementById('collections')?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    };

    applyFilter();
    window.addEventListener('filterchange', applyFilter);
    return () => window.removeEventListener('filterchange', applyFilter);
  }, [location]);

  // `watchesLoading` distinguishes "still fetching" from "genuinely no
  // watches match this filter" — see the loading/empty states below.
  const { watches, loading: watchesLoading } = useWatches();

  const filteredWatches = watches.filter(watch => {
    if (filter === 'ALL') return true;
    if (filter === 'LIMITED') return watch.limited;
    return watch.category.toUpperCase() === filter;
  });

  // Depends on `watches` too, not just `filter` — watches now load
  // asynchronously from Supabase (previously they were static, available
  // instantly), so this needs to re-run once real data actually arrives,
  // otherwise it fires once on mount before any cards exist and never
  // reveals them until an unrelated scroll event forces a re-check.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (gridRef.current) {
        gridRef.current.querySelectorAll('.reveal').forEach(el => {
          el.classList.add('visible');
        });
      }
    }, 30);
    return () => clearTimeout(timer);
  }, [filter, watches]);

  useEffect(() => {
    if (!sessionStorage.getItem('splash')) {
      setSplashDone(false);
      setTimeout(() => {
        setSplashDone(true);
        sessionStorage.setItem('splash', '1');
      }, 3000);
    }
  }, []);

  const yearsRef = useAnimatedCounter(137);
  const partsRef = useAnimatedCounter(612);
  const hoursRef = useAnimatedCounter(400);
  const limitedRef = useAnimatedCounter(88);

  if (!splashDone) {
    return (
      <div className="fixed inset-0 z-[9999] bg-[#1B3A2D] flex flex-col items-center justify-center">
        <svg className="w-32 h-32 mb-8 animate-[pulse_2s_ease-in-out_infinite]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M50 10 L90 90 L10 90 Z" stroke="#C9A84C" strokeWidth="2" strokeDasharray="300" strokeDashoffset="0" className="animate-[dash_3s_linear_forwards]" />
        </svg>
        <h1 className="font-serif text-[32px] text-[#C9A84C] tracking-[0.2em] animate-pulse">VÉRDE HOROLOGY</h1>
      </div>
    );
  }

  return (
    <div className="w-full">
      <SEOHead
        title="VÉRDE Horology — Luxury Swiss Watches, Est. Geneva 1887"
        description="Fewer than 200 watches per year. Every movement designed and assembled in Geneva. Six references, one Bespoke programme, eight boutiques. Time is not measured — it is crafted."
        url="/"
      />

      {/* Hero Section */}
      <section className="relative h-screen w-full flex items-center justify-center overflow-hidden">
        <div className="absolute inset-0 z-0">
          <img src="/images/hero-bg.png" alt="Watch Macro" className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0F2318] via-[#1B3A2D]/60 to-transparent mix-blend-multiply"></div>
          <div className="absolute inset-0 bg-[#0F2318]/40"></div>
        </div>
        
        <div className="relative z-10 text-center px-6 max-w-5xl mx-auto mt-20 reveal">
          <span className="font-sans text-[11px] tracking-[0.4em] uppercase text-[#C9A84C] mb-8 block">Summer Collection 2025</span>
          <h1 className="font-serif text-[64px] md:text-[84px] font-light leading-tight mb-6">
            Time Is Not Measured. <br/>
            <span className="italic text-[#C9A84C]">It Is Crafted.</span>
          </h1>
          <p className="font-sans text-[14px] md:text-[16px] text-[rgba(245,240,232,0.8)] tracking-wide max-w-2xl mx-auto mb-12">
            Each VÉRDE timepiece is an act of devotion — assembled by hand across 400 hours in Geneva.
          </p>
        </div>

        <div className="absolute bottom-12 right-12 z-10 hidden md:block">
          <div className="w-24 h-24 rounded-full border border-[#C9A84C] animate-[spin_10s_linear_infinite] flex items-center justify-center">
            <span className="font-sans text-[9px] tracking-[0.2em] uppercase text-[#C9A84C] absolute">Since 1887</span>
          </div>
        </div>

        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[1px] h-24 bg-gradient-to-b from-[#C9A84C] to-transparent z-10 opacity-50"></div>
      </section>

      {/* Animated Counters */}
      <section className="py-24 bg-[#1B3A2D] border-y border-[rgba(201,168,76,0.1)]">
        <div className="container mx-auto px-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-12 text-center">
            <div>
              <div ref={yearsRef} className="font-serif text-[56px] text-[#C9A84C] mb-2">0</div>
              <p className="font-sans text-[10px] tracking-[0.2em] uppercase text-[rgba(245,240,232,0.6)]">Years of Excellence</p>
            </div>
            <div>
              <div ref={partsRef} className="font-serif text-[56px] text-[#C9A84C] mb-2">0</div>
              <p className="font-sans text-[10px] tracking-[0.2em] uppercase text-[rgba(245,240,232,0.6)]">Movement Components</p>
            </div>
            <div>
              <div ref={hoursRef} className="font-serif text-[56px] text-[#C9A84C] mb-2">0</div>
              <p className="font-sans text-[10px] tracking-[0.2em] uppercase text-[rgba(245,240,232,0.6)]">Hours Per Timepiece</p>
            </div>
            <div>
              <div ref={limitedRef} className="font-serif text-[56px] text-[#C9A84C] mb-2">0</div>
              <p className="font-sans text-[10px] tracking-[0.2em] uppercase text-[rgba(245,240,232,0.6)]">Limited Pieces</p>
            </div>
          </div>
        </div>
      </section>

      {/* Collections Section */}
      <section id="collections" className="py-32 bg-[#0F2318]">
        <div className="container mx-auto px-6">
          <div className="text-center mb-16 reveal">
            <span className="font-sans text-[11px] tracking-[0.3em] uppercase text-[#C9A84C] mb-4 block">The Collection</span>
            <h2 className="font-serif text-[42px] mb-4">Every Watch, A Manuscript</h2>
            <p className="font-sans text-[14px] text-[rgba(245,240,232,0.6)]">Precision, manifested in six distinct philosophies.</p>
          </div>

          {watchesLoading ? (
            <div className="text-center py-32">
              <p className="font-sans text-[13px] text-[rgba(245,240,232,0.4)]">Loading the collection…</p>
            </div>
          ) : filteredWatches.length > 0 ? (
            <div ref={gridRef} className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-24">
              {filteredWatches.map((watch) => (
                <div key={`${filter}-${watch.id}`} className="reveal">
                  <WatchCard watch={watch} />
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-32 border border-[rgba(201,168,76,0.2)] bg-[#0F2318] max-w-3xl mx-auto">
              <div className="w-12 h-[1px] bg-[#C9A84C] mx-auto mb-8"></div>
              <h3 className="font-serif text-[36px] text-[#C9A84C] mb-4">Currently Unavailable</h3>
              <p className="font-sans text-[14px] text-[rgba(245,240,232,0.5)] tracking-wide">
                These pieces are currently resting in our archives. Will come soon.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default Landing;