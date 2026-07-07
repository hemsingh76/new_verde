import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';

export interface Watch {
  id: string;
  name: string;
  collection: string;
  tagline: string;
  category: string;
  price: number;
  limited: boolean;
  limitedPieces?: number;
  description: string;
  craftsmanship?: string;
  materials?: string;
  movement?: string;
  specs: Record<string, string>;
  images: string[];
  altImages: string[];
}

// Maps a Supabase `watches` row (snake_case, jsonb specs) to the camelCase
// shape the components already expect from the old static data.ts file.
function mapRow(row: any): Watch {
  return {
    id: row.id,
    name: row.name,
    collection: row.collection,
    tagline: row.tagline || '',
    category: row.category,
    price: Number(row.price),
    limited: row.limited,
    limitedPieces: row.limited_pieces ?? undefined,
    description: row.description || '',
    craftsmanship: row.craftsmanship || '',
    materials: row.materials || '',
    movement: row.movement || '',
    specs: row.specs || {},
    images: row.images || [],
    altImages: row.alt_images || [],
  };
}

export function useWatches() {
  const [watches, setWatches] = useState<Watch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    supabase
      .from('watches')
      .select('*')
      .order('created_at')
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setError(error.message);
        } else {
          setWatches((data || []).map(mapRow));
        }
        setLoading(false);
      });

    return () => { cancelled = true; };
  }, []);

  return { watches, loading, error };
}