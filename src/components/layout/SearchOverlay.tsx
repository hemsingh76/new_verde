import React, { useState, useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';
import { useWatches } from '@/hooks/useWatches';

interface SearchOverlayProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SearchOverlay: React.FC<SearchOverlayProps> = ({ isOpen, onClose }) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const { watches } = useWatches();

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setQuery('');
    }
  }, [isOpen]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  if (!isOpen) return null;

  const results = query.trim()
    ? watches.filter(w =>
        w.name.toLowerCase().includes(query.toLowerCase()) ||
        w.collection.toLowerCase().includes(query.toLowerCase()) ||
        w.description.toLowerCase().includes(query.toLowerCase())
      ).slice(0, 5)
    : [];

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-[900]" onClick={onClose} />

      {/* Dropdown */}
      <div className="fixed top-20 right-6 z-[1001] w-full max-w-md bg-[#0F2318] border border-[rgba(201,168,76,0.2)] shadow-2xl">
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[rgba(201,168,76,0.15)]">
          <Search size={16} className="text-[#C9A84C] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search timepieces..."
            value={query}
            onChange={e => setQuery(e.target.value)}
            className="flex-1 bg-transparent text-[#F5F0E8] font-sans text-[14px] focus:outline-none placeholder:text-[rgba(245,240,232,0.3)]"
          />
          <button onClick={onClose} className="text-[rgba(245,240,232,0.4)] hover:text-[#C9A84C] transition-colors">
            <X size={16} />
          </button>
        </div>

        {/* Results */}
        {query.trim() && (
          <div>
            {results.length > 0 ? (
              <ul>
                {results.map(watch => (
                  <li
                    key={watch.id}
                    onClick={onClose}
                    className="flex items-center gap-4 px-4 py-3 hover:bg-[rgba(201,168,76,0.05)] transition-colors cursor-pointer border-b border-[rgba(201,168,76,0.08)]"
                  >
                    <img
                      src={watch.images?.[0]}
                      alt={watch.name}
                      className="w-10 h-10 object-cover rounded-full grayscale"
                    />
                    <div>
                      <p className="font-serif text-[14px] text-[#F5F0E8]">{watch.name}</p>
                      <p className="font-sans text-[11px] text-[#C9A84C] tracking-wider uppercase">{watch.collection}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 py-6 font-sans text-[13px] text-[rgba(245,240,232,0.4)] text-center">
                No timepieces found.
              </p>
            )}
          </div>
        )}
      </div>
    </>
  );
};