import React, { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'wouter';
import { Users, Package, LogOut, Plus, Pencil, Trash2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useGlobalState } from '../context/GlobalStateContext';
import { toast } from 'sonner';

// This whole file replaces the old hardcoded `ADMIN_EMAIL`/`ADMIN_PASSWORD`
// login gate and the static `WATCHES` import. Access is now controlled by
// the real logged-in Supabase user's `role` (from the `profiles` table),
// and all data (watches, users, cart/wishlist counts) is fetched live.

interface Watch {
  id: string;
  name: string;
  collection: string;
  tagline: string | null;
  category: string;
  price: number;
  limited: boolean;
  limited_pieces: number | null;
  description: string | null;
  images: string[];
}

interface Profile {
  id: string;
  name: string;
  email: string;
  role: 'customer' | 'admin';
  created_at: string;
}

const emptyWatchForm = {
  id: '', name: '', collection: '', tagline: '', category: 'dress',
  price: '', limited: false, limited_pieces: '', description: '', image: '',
};

const AdminDashboard: React.FC = () => {
  const { user, authLoading, logout } = useGlobalState();
  const [, setLocation] = useLocation();
  const [activeTab, setActiveTab] = useState<'overview' | 'watches' | 'users'>('overview');

  const [watches, setWatches] = useState<Watch[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [cartItemCount, setCartItemCount] = useState(0);
  const [wishlistItemCount, setWishlistItemCount] = useState(0);
  const [loadingData, setLoadingData] = useState(true);

  const [watchModalOpen, setWatchModalOpen] = useState(false);
  const [editingWatchId, setEditingWatchId] = useState<string | null>(null);
  const [watchForm, setWatchForm] = useState(emptyWatchForm);
  const [saving, setSaving] = useState(false);

  // The single source of truth for dashboard access — driven by the
  // `role` column on this user's `profiles` row, set manually by you via
  // Supabase Table Editor (see the note near the Users tab below).
  const isAdmin = user.role === 'admin';

  // Fetches everything the dashboard needs in parallel. Cart/wishlist counts
  // work across ALL users (not just this admin's own) because the
  // 0002_admin_policies.sql migration grants admins read access to every
  // user's cart_items/wishlist_items rows via RLS.
  const loadDashboardData = useCallback(async () => {
    setLoadingData(true);
    const [watchesRes, profilesRes, cartRes, wishlistRes] = await Promise.all([
      supabase.from('watches').select('id, name, collection, tagline, category, price, limited, limited_pieces, description, images').order('created_at'),
      supabase.from('profiles').select('id, name, email, role, created_at').order('created_at', { ascending: false }),
      supabase.from('cart_items').select('quantity'),
      supabase.from('wishlist_items').select('id', { count: 'exact', head: true }),
    ]);

    if (watchesRes.error) toast.error('Failed to load watches.');
    else setWatches(watchesRes.data || []);

    if (profilesRes.error) toast.error('Failed to load users.');
    else setProfiles(profilesRes.data || []);

    if (!cartRes.error) {
      setCartItemCount((cartRes.data || []).reduce((sum, r: any) => sum + (r.quantity || 0), 0));
    }
    if (!wishlistRes.error) {
      setWishlistItemCount(wishlistRes.count || 0);
    }
    setLoadingData(false);
  }, []);

  useEffect(() => {
    if (isAdmin) loadDashboardData();
  }, [isAdmin, loadDashboardData]);

  const openAddWatch = () => {
    setEditingWatchId(null);
    setWatchForm(emptyWatchForm);
    setWatchModalOpen(true);
  };

  const openEditWatch = (w: Watch) => {
    setEditingWatchId(w.id);
    setWatchForm({
      id: w.id,
      name: w.name,
      collection: w.collection,
      tagline: w.tagline || '',
      category: w.category,
      price: String(w.price),
      limited: w.limited,
      limited_pieces: w.limited_pieces ? String(w.limited_pieces) : '',
      description: w.description || '',
      image: w.images?.[0] || '',
    });
    setWatchModalOpen(true);
  };

  // Handles both Add and Edit — same form, same payload shape. Only
  // succeeds because the `watches_admin_write`/`watches_admin_update` RLS
  // policies (from 0001_init.sql) check this user's role server-side; the
  // frontend gate above is just UX, not the real security boundary.
  const [uploadingImage, setUploadingImage] = useState(false);

  // Uploads a picked file to the "watch-images" Storage bucket (created by
  // 0003_storage_bucket.sql) and stores the resulting public URL in the
  // form. This replaces manually typing an image path/URL.
  // Allowed types/size mirror the bucket-level settings in
  // 0004_validation_hardening.sql. This check is just for a fast, friendly
  // error — the bucket itself is what actually rejects anything else, even
  // if this check were somehow bypassed.
  const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

  const uploadWatchImage = async (file: File) => {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      toast.error('Only JPEG, PNG, or WebP images are allowed.');
      return;
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      toast.error('Image must be smaller than 5 MB.');
      return;
    }

    setUploadingImage(true);

    // Prefix with a timestamp so re-uploading a file with the same name
    // (e.g. "watch1.png") doesn't silently overwrite a different watch's image.
    const filePath = `${Date.now()}-${file.name.replace(/\s+/g, '-')}`;

    const { error: uploadErr } = await supabase.storage
      .from('watch-images')
      .upload(filePath, file, { upsert: false });

    if (uploadErr) {
      // The bucket's own file_size_limit / allowed_mime_types would surface
      // an error here too, if it ever got past the checks above.
      toast.error('Failed to upload image. Check the file type and size.');
      setUploadingImage(false);
      return;
    }

    // The bucket is public, so we can get a permanent public URL immediately
    // rather than a time-limited signed URL.
    const { data: publicUrlData } = supabase.storage
      .from('watch-images')
      .getPublicUrl(filePath);

    setWatchForm(f => ({ ...f, image: publicUrlData.publicUrl }));
    setUploadingImage(false);
  };

  const saveWatch = async () => {
    // This mirrors the DB constraints added in 0004_validation_hardening.sql
    // purely so the person filling the form gets a clear message instead of
    // a raw Postgres error — the database is still the real enforcement,
    // this is just better UX on top of it.
    const trimmedName = watchForm.name.trim();
    const trimmedCollection = watchForm.collection.trim();
    const price = Number(watchForm.price);

    if (!watchForm.id || !trimmedName || !watchForm.price) {
      toast.error('ID, name, and price are required.');
      return;
    }
    if (!trimmedCollection) {
      toast.error('Collection cannot be empty.');
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      toast.error('Price must be a positive number.');
      return;
    }
    if (watchForm.limited && watchForm.limited_pieces && Number(watchForm.limited_pieces) <= 0) {
      toast.error('Limited pieces must be greater than zero.');
      return;
    }

    setSaving(true);

    const payload = {
      id: watchForm.id.trim().toLowerCase().replace(/\s+/g, '-'),
      name: trimmedName,
      collection: trimmedCollection,
      tagline: watchForm.tagline || null,
      category: watchForm.category,
      price,
      limited: watchForm.limited,
      limited_pieces: watchForm.limited && watchForm.limited_pieces ? Number(watchForm.limited_pieces) : null,
      description: watchForm.description || null,
      images: watchForm.image ? [watchForm.image] : [],
      updated_at: new Date().toISOString(),
    };

    const { error } = editingWatchId
      ? await supabase.from('watches').update(payload).eq('id', editingWatchId)
      : await supabase.from('watches').insert(payload);

    setSaving(false);

    if (error) {
      // Translate the DB's constraint violation messages into something
      // readable, in case a request ever slips past the client checks above.
      if (error.message.includes('duplicate')) toast.error('A watch with this ID already exists.');
      else if (error.message.includes('watches_price_positive')) toast.error('Price must be a positive number.');
      else if (error.message.includes('watches_category_valid')) toast.error('Invalid category selected.');
      else if (error.message.includes('watches_name_not_blank') || error.message.includes('watches_collection_not_blank')) toast.error('Name and collection cannot be empty.');
      else toast.error('Failed to save watch.');
      return;
    }

    toast.success(editingWatchId ? 'Watch updated.' : 'Watch added.');
    setWatchModalOpen(false);
    loadDashboardData();
  };

  // Real delete against the watches table (RLS-gated to admins), with a
  // plain browser confirm() — fine for an internal admin tool.
  const deleteWatch = async (id: string, name: string) => {
    if (!window.confirm(`Delete "${name}"? This cannot be undone.`)) return;
    const { error } = await supabase.from('watches').delete().eq('id', id);
    if (error) { toast.error('Failed to delete watch.'); return; }
    toast.success('Watch deleted.');
    setWatches(prev => prev.filter(w => w.id !== id));
  };

  // Admin role is assigned manually via Supabase Table Editor — this is a
  // single-admin setup, so there's no in-app way to promote/revoke roles.
  // (User deletion was considered but dropped — deleting auth accounts
  // requires a deployed Edge Function, which added more setup than it was
  // worth for now. Can revisit later if needed.)

  // --- Auth gates ---
  // Three states, checked in order: still checking the session, no session
  // at all, or a session that's logged in but not an admin. Only past all
  // three does the real dashboard render below.
  if (authLoading) {
    return (
      <div className="w-full min-h-screen bg-[#0F2318] flex items-center justify-center">
        <span className="font-sans text-[13px] text-[rgba(245,240,232,0.5)]">Loading…</span>
      </div>
    );
  }

  if (!user.isLoggedIn) {
    return (
      <div className="w-full min-h-screen bg-[#0F2318] flex items-center justify-center px-6">
        <div className="text-center max-w-sm">
          <span className="font-serif text-[32px] text-[#C9A84C]">VÉRDE</span>
          <p className="font-sans text-[13px] text-[rgba(245,240,232,0.6)] mt-6 mb-8">
            Sign in with your VÉRDE account to access the admin dashboard.
          </p>
          <button onClick={() => setLocation('/')} className="w-full bg-[#C9A84C] text-[#0F2318] font-sans text-[11px] tracking-[0.2em] uppercase py-4 hover:bg-[#b8943d] transition-colors">
            Go to Site &amp; Sign In
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="w-full min-h-screen bg-[#0F2318] flex items-center justify-center px-6">
        <div className="text-center max-w-sm">
          <span className="font-serif text-[32px] text-[#C9A84C]">VÉRDE</span>
          <p className="font-sans text-[13px] text-[rgba(245,240,232,0.6)] mt-6 mb-8">
            Your account ({user.email}) doesn't have admin access.
          </p>
          <button onClick={() => setLocation('/')} className="w-full text-center font-sans text-[11px] text-[rgba(245,240,232,0.5)] hover:text-[#C9A84C]">
            ← Back to Site
          </button>
        </div>
      </div>
    );
  }

  const tabs = [
    { key: 'overview', label: 'Overview', icon: <Package size={16} /> },
    { key: 'watches', label: 'Watches', icon: <Package size={16} /> },
    { key: 'users', label: 'Users', icon: <Users size={16} /> },
  ];

  return (
    <div className="w-full min-h-screen bg-[#0F2318] pt-8 pb-24 px-6">
      <div className="container mx-auto max-w-6xl">

        {/* Header */}
        <div className="flex items-center justify-between mb-12">
          <div>
            <span className="font-serif text-[28px] text-[#C9A84C]">VÉRDE</span>
            <p className="font-sans text-[10px] tracking-[0.3em] uppercase text-[rgba(245,240,232,0.4)]">Admin Dashboard — {user.name}</p>
          </div>
          <div className="flex items-center gap-4">
            <button onClick={() => setLocation('/')} className="font-sans text-[11px] tracking-widest uppercase text-[rgba(245,240,232,0.5)] hover:text-[#C9A84C]">
              View Site
            </button>
            <button onClick={() => { logout(); setLocation('/'); }} className="flex items-center gap-2 font-sans text-[11px] tracking-widest uppercase text-[rgba(245,240,232,0.5)] hover:text-red-400">
              <LogOut size={14} /> Logout
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mb-12 border-b border-[rgba(201,168,76,0.1)]">
          {tabs.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as any)}
              className={`flex items-center gap-2 px-6 py-3 font-sans text-[11px] tracking-[0.2em] uppercase transition-colors ${
                activeTab === tab.key
                  ? 'text-[#C9A84C] border-b-2 border-[#C9A84C]'
                  : 'text-[rgba(245,240,232,0.5)] hover:text-[#F5F0E8]'
              }`}
            >
              {tab.icon} {tab.label}
            </button>
          ))}
        </div>

        {loadingData ? (
          <p className="font-sans text-[13px] text-[rgba(245,240,232,0.5)]">Loading dashboard data…</p>
        ) : (
        <>
        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <div className="space-y-8">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
              {[
                { label: 'Total Watches', value: watches.length },
                { label: 'Registered Users', value: profiles.length },
                { label: 'Items in All Carts', value: cartItemCount },
                { label: 'Wishlisted Items (All Users)', value: wishlistItemCount },
              ].map(stat => (
                <div key={stat.label} className="bg-[#1B3A2D] border border-[rgba(201,168,76,0.1)] p-6">
                  <p className="font-sans text-[10px] tracking-[0.2em] uppercase text-[rgba(245,240,232,0.5)] mb-3">{stat.label}</p>
                  <p className="font-serif text-[42px] text-[#C9A84C]">{stat.value}</p>
                </div>
              ))}
            </div>

            <div className="bg-[#1B3A2D] border border-[rgba(201,168,76,0.1)] p-8">
              <h3 className="font-sans text-[11px] tracking-[0.2em] uppercase text-[#C9A84C] mb-6">Recent Registrations</h3>
              {profiles.length === 0 ? (
                <p className="font-sans text-[13px] text-[rgba(245,240,232,0.4)]">No users registered yet.</p>
              ) : (
                <div className="space-y-3">
                  {profiles.slice(0, 5).map((p) => (
                    <div key={p.id} className="flex items-center justify-between py-3 border-b border-[rgba(201,168,76,0.08)]">
                      <div>
                        <p className="font-sans text-[13px] text-[#F5F0E8]">{p.name}</p>
                        <p className="font-sans text-[11px] text-[rgba(245,240,232,0.4)]">{p.email}</p>
                      </div>
                      <span className="font-sans text-[10px] tracking-widest uppercase text-[#C9A84C] border border-[rgba(201,168,76,0.3)] px-3 py-1">
                        {p.role === 'admin' ? 'Admin' : 'Member'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Watches Tab */}
        {activeTab === 'watches' && (
          <div className="bg-[#1B3A2D] border border-[rgba(201,168,76,0.1)]">
            <div className="p-6 border-b border-[rgba(201,168,76,0.1)] flex items-center justify-between">
              <h3 className="font-sans text-[11px] tracking-[0.2em] uppercase text-[#C9A84C]">All Watches ({watches.length})</h3>
              <button
                onClick={openAddWatch}
                className="flex items-center gap-2 px-4 py-2 bg-[#C9A84C] text-[#0F2318] font-sans text-[10px] tracking-widest uppercase hover:bg-[#b8943d] transition-colors"
              >
                <Plus size={14} /> Add Watch
              </button>
            </div>
            <div className="divide-y divide-[rgba(201,168,76,0.08)]">
              {watches.map(watch => (
                <div key={watch.id} className="flex items-center gap-6 p-6">
                  <img src={watch.images?.[0]} alt={watch.name} className="w-16 h-16 object-cover grayscale shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-sans text-[10px] uppercase tracking-widest text-[rgba(245,240,232,0.4)] mb-1">{watch.collection}</p>
                    <p className="font-serif text-[18px] text-[#F5F0E8]">{watch.name}</p>
                    <p className="font-sans text-[11px] text-[rgba(245,240,232,0.5)]">{watch.category}</p>
                  </div>
                  <div className="text-right shrink-0 mr-4">
                    <p className="font-sans text-[14px] text-[#C9A84C]">CHF {Number(watch.price).toLocaleString()}</p>
                    {watch.limited && (
                      <span className="font-sans text-[9px] tracking-widest uppercase text-[#C9A84C] border border-[rgba(201,168,76,0.3)] px-2 py-0.5 mt-1 inline-block">Limited</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button onClick={() => openEditWatch(watch)} className="w-8 h-8 flex items-center justify-center border border-[rgba(201,168,76,0.2)] text-[rgba(245,240,232,0.5)] hover:text-[#C9A84C] hover:border-[#C9A84C] transition-colors">
                      <Pencil size={13} />
                    </button>
                    <button onClick={() => deleteWatch(watch.id, watch.name)} className="w-8 h-8 flex items-center justify-center border border-[rgba(201,168,76,0.2)] text-[rgba(245,240,232,0.5)] hover:text-red-400 hover:border-red-400 transition-colors">
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Users Tab */}
        {/* Users Tab — read-only by design. There's no promote/revoke button
            here on purpose: this is a single-admin setup, so the only way
            to grant admin access is manually, in Supabase's Table Editor. */}
        {activeTab === 'users' && (
          <div className="bg-[#1B3A2D] border border-[rgba(201,168,76,0.1)]">
            <div className="p-6 border-b border-[rgba(201,168,76,0.1)]">
              <h3 className="font-sans text-[11px] tracking-[0.2em] uppercase text-[#C9A84C]">Registered Users ({profiles.length})</h3>
              <p className="font-sans text-[11px] text-[rgba(245,240,232,0.4)] mt-1">Users register themselves via the site.</p>
            </div>
            {profiles.length === 0 ? (
              <p className="font-sans text-[13px] text-[rgba(245,240,232,0.4)] p-8">No users registered yet.</p>
            ) : (
              <div className="divide-y divide-[rgba(201,168,76,0.08)]">
                {profiles.map((p) => (
                  <div key={p.id} className="flex items-center justify-between p-6">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-[#0F2318] border border-[rgba(201,168,76,0.2)] flex items-center justify-center">
                        <span className="font-serif text-[14px] text-[#C9A84C]">
                          {(p.name || p.email).split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                        </span>
                      </div>
                      <div>
                        <p className="font-sans text-[13px] text-[#F5F0E8]">{p.name}</p>
                        <p className="font-sans text-[11px] text-[rgba(245,240,232,0.4)]">{p.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-sans text-[10px] tracking-widest uppercase text-[#C9A84C] border border-[rgba(201,168,76,0.3)] px-3 py-1">
                        {p.role === 'admin' ? 'Admin' : 'Member'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        </>
        )}
      </div>

      {/* Add / Edit Watch Modal */}
      {watchModalOpen && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 px-6" onClick={() => setWatchModalOpen(false)}>
          <div className="bg-[#1B3A2D] border border-[rgba(201,168,76,0.2)] w-full max-w-lg max-h-[85vh] overflow-y-auto p-8" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-6">
              <h3 className="font-serif text-[20px] text-[#C9A84C]">{editingWatchId ? 'Edit Watch' : 'Add Watch'}</h3>
              <button onClick={() => setWatchModalOpen(false)} className="text-[rgba(245,240,232,0.5)] hover:text-[#C9A84C]"><X size={18} /></button>
            </div>
            <div className="space-y-4">
              <input
                placeholder="ID (e.g. foret-perpetuelle)"
                value={watchForm.id}
                disabled={!!editingWatchId}
                onChange={e => setWatchForm(f => ({ ...f, id: e.target.value }))}
                className="w-full bg-transparent border-b border-[rgba(201,168,76,0.3)] px-2 py-3 font-sans text-[14px] text-[#F5F0E8] focus:outline-none focus:border-[#C9A84C] disabled:opacity-40"
              />
              <input
                placeholder="Name"
                value={watchForm.name}
                onChange={e => setWatchForm(f => ({ ...f, name: e.target.value }))}
                className="w-full bg-transparent border-b border-[rgba(201,168,76,0.3)] px-2 py-3 font-sans text-[14px] text-[#F5F0E8] focus:outline-none focus:border-[#C9A84C]"
              />
              <input
                placeholder="Collection"
                value={watchForm.collection}
                onChange={e => setWatchForm(f => ({ ...f, collection: e.target.value }))}
                className="w-full bg-transparent border-b border-[rgba(201,168,76,0.3)] px-2 py-3 font-sans text-[14px] text-[#F5F0E8] focus:outline-none focus:border-[#C9A84C]"
              />
              <input
                placeholder="Tagline"
                value={watchForm.tagline}
                onChange={e => setWatchForm(f => ({ ...f, tagline: e.target.value }))}
                className="w-full bg-transparent border-b border-[rgba(201,168,76,0.3)] px-2 py-3 font-sans text-[14px] text-[#F5F0E8] focus:outline-none focus:border-[#C9A84C]"
              />
              <select
                value={watchForm.category}
                onChange={e => setWatchForm(f => ({ ...f, category: e.target.value }))}
                className="w-full bg-[#0F2318] border-b border-[rgba(201,168,76,0.3)] px-2 py-3 font-sans text-[14px] text-[#F5F0E8] focus:outline-none focus:border-[#C9A84C]"
              >
                {['dress', 'sport', 'perpetual', 'limited', 'bespoke'].map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <input
                type="number"
                placeholder="Price (CHF)"
                value={watchForm.price}
                onChange={e => setWatchForm(f => ({ ...f, price: e.target.value }))}
                className="w-full bg-transparent border-b border-[rgba(201,168,76,0.3)] px-2 py-3 font-sans text-[14px] text-[#F5F0E8] focus:outline-none focus:border-[#C9A84C]"
              />
              <label className="flex items-center gap-2 font-sans text-[13px] text-[#F5F0E8]">
                <input type="checkbox" checked={watchForm.limited} onChange={e => setWatchForm(f => ({ ...f, limited: e.target.checked }))} />
                Limited Edition
              </label>
              {watchForm.limited && (
                <input
                  type="number"
                  placeholder="Limited Pieces"
                  value={watchForm.limited_pieces}
                  onChange={e => setWatchForm(f => ({ ...f, limited_pieces: e.target.value }))}
                  className="w-full bg-transparent border-b border-[rgba(201,168,76,0.3)] px-2 py-3 font-sans text-[14px] text-[#F5F0E8] focus:outline-none focus:border-[#C9A84C]"
                />
              )}
              {/* File upload → Supabase Storage, instead of typing a URL by
                  hand. watchForm.image ends up holding the public URL
                  Supabase Storage returns after upload. */}
              <div>
                <label className="block font-sans text-[11px] tracking-widest uppercase text-[rgba(245,240,232,0.5)] mb-2">
                  Watch Image
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploadingImage}
                  onChange={e => {
                    const file = e.target.files?.[0];
                    if (file) uploadWatchImage(file);
                  }}
                  className="w-full font-sans text-[13px] text-[rgba(245,240,232,0.7)] file:mr-4 file:py-2 file:px-4 file:border file:border-[rgba(201,168,76,0.3)] file:bg-transparent file:text-[#C9A84C] file:text-[11px] file:tracking-widest file:uppercase disabled:opacity-50"
                />
                {uploadingImage && (
                  <p className="font-sans text-[11px] text-[rgba(245,240,232,0.4)] mt-2">Uploading…</p>
                )}
                {watchForm.image && !uploadingImage && (
                  <img src={watchForm.image} alt="Preview" className="w-20 h-20 object-cover mt-3 grayscale" />
                )}
              </div>
              <textarea
                placeholder="Description"
                value={watchForm.description}
                onChange={e => setWatchForm(f => ({ ...f, description: e.target.value }))}
                rows={3}
                className="w-full bg-transparent border border-[rgba(201,168,76,0.3)] px-3 py-3 font-sans text-[14px] text-[#F5F0E8] focus:outline-none focus:border-[#C9A84C]"
              />
              <p className="font-sans text-[10px] text-[rgba(245,240,232,0.4)]">
                Advanced fields (specs, craftsmanship, materials, movement, additional images) can be edited directly in Supabase's Table Editor for now.
              </p>
              <button
                onClick={saveWatch}
                disabled={saving || uploadingImage}
                className="w-full bg-[#C9A84C] text-[#0F2318] font-sans text-[11px] tracking-[0.2em] uppercase py-4 hover:bg-[#b8943d] transition-colors disabled:opacity-50"
              >
                {saving ? 'Saving…' : editingWatchId ? 'Save Changes' : 'Add Watch'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
