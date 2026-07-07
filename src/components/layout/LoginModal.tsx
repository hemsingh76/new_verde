import React, { useState, useEffect } from 'react';
import { X, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
// Real auth — replaces the old getRegisteredUsers()/saveRegisteredUser()
// localStorage helpers that used to live in this file.
import { supabase } from '@/lib/supabase';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({ isOpen, onClose }) => {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fname, setFname] = useState('');
  const [lname, setLname] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  if (!isOpen) return null;

  const reset = () => {
    setEmail(''); setPassword(''); setFname(''); setLname('');
    setAcceptedTerms(false); setErrors({}); setShowPassword(false);
  };

  // Signs in with Supabase Auth. On success, GlobalStateContext's
  // onAuthStateChange listener picks up the new session automatically —
  // no need to manually set user state here.
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!email) errs.email = 'Email is required.';
    if (!password) errs.password = 'Password is required.';
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setIsSubmitting(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setIsSubmitting(false);

    if (error) {
      setErrors({ general: error.message === 'Invalid login credentials'
        ? 'No account found. Please register first or check your credentials.'
        : error.message });
      return;
    }

    toast.success('Welcome back.');
    reset();
    onClose();
  };

  // Creates the auth user. The `options.data.name` payload is what the
  // `handle_new_user` trigger (in the SQL migration) reads to populate the
  // `profiles.name` column automatically.
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!fname) errs.fname = 'First name is required.';
    if (!lname) errs.lname = 'Last name is required.';
    if (!email) errs.email = 'Email is required.';
    if (!password || password.length < 8) errs.password = 'Password must be at least 8 characters.';
    if (!acceptedTerms) errs.terms = 'Please accept the terms.';
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setIsSubmitting(true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name: `${fname} ${lname}` } },
    });
    setIsSubmitting(false);

    if (error) {
      setErrors({ email: error.message.includes('already registered')
        ? 'An account with this email already exists.'
        : error.message });
      return;
    }

    // If email confirmation is enabled in Supabase Auth settings, there's no
    // session yet — let the person know to check their inbox.
    if (data.user && !data.session) {
      toast.success('Almost there — check your email to confirm your account.');
    } else {
      toast.success('Welcome to VÉRDE.');
    }
    reset();
    onClose();
  };

  // Google sign-in. Requires the provider to be enabled with real
  // credentials in Supabase Dashboard → Authentication → Providers.
  // (Apple sign-in was removed — Google-only for now.)
  const handleOAuth = async (provider: 'google') => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: window.location.origin },
    });
    if (error) toast.error(error.message);
    // On success the browser redirects away, so nothing else to do here.
  };

  const inputClass = (field: string) =>
    `w-full bg-transparent border-b px-0 py-3 font-sans text-[14px] text-[#F5F0E8] focus:outline-none transition-colors placeholder:text-[rgba(245,240,232,0.3)] ${errors[field] ? 'border-red-400' : 'border-[rgba(201,168,76,0.3)] focus:border-[#C9A84C]'}`;

  return (
    <div className="fixed inset-0 z-[3000] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-[#0F2318]/80 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative w-full max-w-md bg-[#1B3A2D] border border-[rgba(201,168,76,0.2)] shadow-2xl p-8 md:p-10 overflow-y-auto max-h-[90vh]">
        
        {/* Close */}
        <button onClick={onClose} className="absolute top-4 right-4 text-[rgba(245,240,232,0.4)] hover:text-[#C9A84C] transition-colors">
          <X size={20} />
        </button>

        {/* Logo */}
        <div className="text-center mb-8">
          <span className="font-serif text-[24px] text-[#C9A84C]">VÉRDE</span>
          <p className="font-sans text-[9px] tracking-[0.3em] uppercase text-[rgba(245,240,232,0.4)]">Horology</p>
        </div>

        {/* Tabs */}
        <div className="flex gap-6 mb-8 border-b border-[rgba(201,168,76,0.2)]">
          {(['login', 'register'] as const).map(t => (
            <button
              key={t}
              onClick={() => { setTab(t); setErrors({}); setEmail(''); setPassword(''); }}
              className={`pb-3 font-sans text-[11px] tracking-[0.2em] uppercase transition-colors relative ${tab === t ? 'text-[#C9A84C]' : 'text-[rgba(245,240,232,0.4)] hover:text-[#F5F0E8]'}`}
            >
              {t === 'login' ? 'Sign In' : 'Register'}
              {tab === t && <div className="absolute bottom-0 left-0 w-full h-[1px] bg-[#C9A84C]" />}
            </button>
          ))}
        </div>

        {/* Login Form */}
        {tab === 'login' && (
          <form onSubmit={handleLogin} className="space-y-6">
            {errors.general && <p className="font-sans text-[12px] text-red-400">{errors.general}</p>}
            <div>
              <input type="email" placeholder="Email Address" value={email} onChange={e => setEmail(e.target.value)} className={inputClass('email')} />
              {errors.email && <p className="font-sans text-[11px] text-red-400 mt-1">{errors.email}</p>}
            </div>
            <div className="relative">
              <input type={showPassword ? 'text' : 'password'} placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} className={inputClass('password')} />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-0 top-3 text-[rgba(245,240,232,0.4)] hover:text-[#C9A84C]">
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
              {errors.password && <p className="font-sans text-[11px] text-red-400 mt-1">{errors.password}</p>}
            </div>
            <button type="submit" disabled={isSubmitting} className="w-full bg-[#C9A84C] text-[#0F2318] font-sans text-[11px] tracking-[0.2em] uppercase py-4 hover:bg-[#b8943d] transition-colors disabled:opacity-50">
              {isSubmitting ? 'Signing In…' : 'Sign In'}
            </button>
            {/* Google-only OAuth — Apple sign-in was removed */}
            <button type="button" onClick={() => handleOAuth('google')} className="w-full border border-[rgba(201,168,76,0.3)] text-[#C9A84C] font-sans text-[11px] tracking-widest uppercase py-3 hover:bg-[rgba(201,168,76,0.05)] transition-colors">
              Google
            </button>
            <p className="text-center font-sans text-[12px] text-[rgba(245,240,232,0.5)]">
              Don't have an account?{' '}
              <button type="button" onClick={() => { setTab('register'); setEmail(''); setPassword(''); setErrors({}); }} className="text-[#C9A84C] underline">Register here</button>
            </p>
          </form>
        )}

        {/* Register Form */}
        {tab === 'register' && (
          <form onSubmit={handleRegister} className="space-y-6">
            <div className="flex gap-4">
              <div className="w-1/2">
                <input type="text" placeholder="First Name" value={fname} onChange={e => setFname(e.target.value)} className={inputClass('fname')} />
                {errors.fname && <p className="font-sans text-[11px] text-red-400 mt-1">{errors.fname}</p>}
              </div>
              <div className="w-1/2">
                <input type="text" placeholder="Last Name" value={lname} onChange={e => setLname(e.target.value)} className={inputClass('lname')} />
                {errors.lname && <p className="font-sans text-[11px] text-red-400 mt-1">{errors.lname}</p>}
              </div>
            </div>
            <div>
              <input type="email" placeholder="Email Address" value={email} onChange={e => setEmail(e.target.value)} className={inputClass('email')} />
              {errors.email && <p className="font-sans text-[11px] text-red-400 mt-1">{errors.email}</p>}
            </div>
            <div className="relative">
              <input type={showPassword ? 'text' : 'password'} placeholder="Password (min. 8 characters)" value={password} onChange={e => setPassword(e.target.value)} className={inputClass('password')} />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-0 top-3 text-[rgba(245,240,232,0.4)] hover:text-[#C9A84C]">
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
              {errors.password && <p className="font-sans text-[11px] text-red-400 mt-1">{errors.password}</p>}
            </div>
            <div>
              <label className="flex items-start gap-3 cursor-pointer">
                <input type="checkbox" checked={acceptedTerms} onChange={e => setAcceptedTerms(e.target.checked)} className="mt-1 accent-[#C9A84C]" />
                <span className="font-sans text-[12px] text-[rgba(245,240,232,0.6)]">I accept the Terms of Service and Privacy Policy.</span>
              </label>
              {errors.terms && <p className="font-sans text-[11px] text-red-400 mt-1">{errors.terms}</p>}
            </div>
            <button type="submit" disabled={isSubmitting} className="w-full bg-[#C9A84C] text-[#0F2318] font-sans text-[11px] tracking-[0.2em] uppercase py-4 hover:bg-[#b8943d] transition-colors disabled:opacity-50">
              {isSubmitting ? 'Creating Account…' : 'Create Account'}
            </button>
            <p className="text-center font-sans text-[12px] text-[rgba(245,240,232,0.5)]">
              Already have an account?{' '}
              <button type="button" onClick={() => { setTab('login'); setEmail(''); setPassword(''); setErrors({}); }} className="text-[#C9A84C] underline">Sign in</button>
            </p>
          </form>
        )}
      </div>
    </div>
  );
};