import React, { useState } from 'react';
import { GraduationCap, Shield, KeyRound, Globe, Sparkles, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isFirebaseConfigured } from '../firebase';

export default function LoginPage() {
  const { lang, toggleLang, loginDemoRole, loginGoogle, loginCredentials, showToast } = useApp();
  const [loginMethod, setLoginMethod] = useState('code'); // 'code' | 'email' | 'phone'
  const liveReady = isFirebaseConfigured();
  const [schoolCode, setSchoolCode] = useState(() => (liveReady ? '' : 'INTL01'));
  const [loginId, setLoginId] = useState(() => (liveReady ? '' : 'owner'));
  const [password, setPassword] = useState(() => (liveReady ? '' : '123456'));
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await loginCredentials(schoolCode, loginId, password);
    } catch (err) {
      setError(err?.message || 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setSubmitting(true);
    try {
      await loginGoogle();
    } catch (err) {
      setError(err?.message || 'Google Sign-In error');
      showToast(err?.message || 'Google login failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 flex flex-col justify-center p-4 sm:p-6">
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left Hero */}
        <div className="lg:col-span-6 text-white space-y-5 p-2">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-xs font-bold">
            <Shield className="w-3.5 h-3.5 text-amber-400" />
            <span>Phase 1 + 2 + 3 Complete • Enterprise Edition</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 flex items-center justify-center shadow-xl">
              <GraduationCap className="w-8 h-8 text-slate-950" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">International School ERP</h1>
              <p className="text-indigo-200 text-sm">Multi-Campus Enterprise School Management</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            {[
              '3-Tier Feature Control (Founder → Owner → Admin)',
              'Two-Way Payment Verification (Photo + Last 5 Digits)',
              'Optional Profile Photos (Auto-Compressed)',
              'Barcode ID Attendance & Drop-off/Pick-up Sync',
              'HR, Leave, Substitute & KPay Payroll Confirm',
              'Offline Persistence + Thermal 58/80mm Print'
            ].map((item, idx) => (
              <div key={idx} className="flex items-start gap-2 text-xs text-slate-200 bg-white/5 rounded-xl p-3 border border-white/10">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Login Card */}
        <div className="lg:col-span-6 bg-white rounded-3xl shadow-2xl p-6 sm:p-8 border border-slate-200 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">စနစ်အတွင်း ဝင်ရောက်ရန်</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {liveReady ? 'Firebase Live Mode Connected' : 'Interactive Demo Mode (Ready before Firebase Setup)'}
              </p>
            </div>
            <button
              onClick={toggleLang}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold flex items-center gap-1.5 hover:bg-slate-50"
            >
              <Globe className="w-3.5 h-3.5 text-indigo-600" />
              {lang === 'my' ? 'မြန်မာ' : 'EN'}
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 whitespace-pre-wrap break-words">
              {error}
            </div>
          )}

          {/* Google Login (Founder & Linked Google Users) */}
          {liveReady && (
            <button
              onClick={handleGoogle}
              disabled={submitting}
              className="w-full py-3 px-4 rounded-xl border-2 border-slate-200 hover:border-indigo-500 hover:bg-indigo-50/40 font-bold text-sm text-slate-800 flex items-center justify-center gap-2 transition"
            >
              <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-xs font-extrabold flex items-center justify-center">G</span>
              <span>Google Account ဖြင့် ဝင်မည် (Native APK & Web)</span>
            </button>
          )}

          {/* Method Switcher (Gmail / Phone / Code) */}
          <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
            {[
              { id: 'email', label: 'Gmail + PW' },
              { id: 'phone', label: 'Phone + PW' },
              { id: 'code', label: 'Code + PW' }
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => { setLoginMethod(m.id); setLoginId(''); setError(''); }}
                className={`py-2 rounded-lg text-[11px] font-extrabold transition ${
                  loginMethod === m.id ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* School Code + Gmail / Phone / Code Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {loginMethod === 'code' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">School Code (ကျောင်းကုဒ်)</label>
                <input
                  type="text"
                  value={schoolCode}
                  onChange={(e) => setSchoolCode(e.target.value.toUpperCase())}
                  placeholder={liveReady ? 'ကျောင်းကုဒ် (ဥပမာ- YEIS01)' : 'INTL01'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 outline-none text-sm font-mono font-bold"
                />
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {loginMethod === 'email' ? 'Gmail / Email' : loginMethod === 'phone' ? 'Phone Number (ဖုန်းနံပါတ်)' : 'User Code / ID'}
                </label>
                <input
                  type={loginMethod === 'email' ? 'email' : loginMethod === 'phone' ? 'tel' : 'text'}
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder={loginMethod === 'email' ? 'name@gmail.com' : loginMethod === 'phone' ? '09xxxxxxxxx' : 'owner'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 outline-none text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Password</label>
                <div className="relative">
                  <input
                    required
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 outline-none text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                    title={showPassword ? 'Hide Password' : 'Show Password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-sm shadow-lg shadow-indigo-200 flex items-center justify-center gap-2 transition"
            >
              <KeyRound className="w-4 h-4" />
              <span>{submitting ? 'ဝင်ရောက်နေသည်...' : 'ID / Password ဖြင့် ဝင်မည်'}</span>
            </button>
            <p className="text-[11px] text-center text-slate-500 pt-1">
              * မိဘနှင့် ကျောင်းသားများ ကိုယ်တိုင် အကောင့်ဖွင့်ခွင့် (Self-Signup) မရှိပါ — ကျောင်း (သို့) ဆရာ/ဆရာမ ဖွင့်ပေးသော အကောင့်ဖြင့်သာ ဝင်ရောက်နိုင်ပါသည်။
            </p>
          </form>

          {/* Instant 1-Tap Role Demo Launcher */}
          <div className="pt-4 border-t border-slate-200">
            <p className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5 mb-2.5">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>တစ်ချက်နှိပ် စမ်းသပ်ဝင်ရောက်ရန် (Instant Role Preview)</span>
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {[
                { role: 'founder', label: 'Founder', sub: 'Tier 1' },
                { role: 'owner', label: 'Owner', sub: 'Tier 2' },
                { role: 'operator', label: 'Operator', sub: 'Tier 3' },
                { role: 'teacher', label: 'Teacher', sub: 'Staff' },
                { role: 'parent', label: 'Parent', sub: 'Portal' },
                { role: 'student', label: 'Student', sub: 'Learn' }
              ].map((item) => (
                <button
                  key={item.role}
                  type="button"
                  onClick={() => loginDemoRole(item.role)}
                  className="p-2.5 rounded-xl bg-slate-50 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-400 text-center transition"
                >
                  <div className="text-xs font-extrabold text-slate-900">{item.label}</div>
                  <div className="text-[10px] font-semibold text-indigo-600">{item.sub}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
