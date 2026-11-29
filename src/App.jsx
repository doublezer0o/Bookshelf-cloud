import { useState } from 'react';
import {
  BookOpen,
  Mail,
  Lock,
  User,
  Eye,
  EyeOff
} from 'lucide-react';

import {
  supabase,
  isSupabaseConfigured
} from './lib/supabase.js';

export default function App() {
  const [isLogin, setIsLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');

  const showMessage = (text, type = 'error') => {
    setMessage(text);
    setMessageType(type);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    setMessage('');

    if (!isSupabaseConfigured || !supabase) {
      showMessage(
        'Supabase সংযোগ পাওয়া যাচ্ছে না। Environment Variables পরীক্ষা করুন।'
      );
      return;
    }

    if (!email.trim() || !password) {
      showMessage('ইমেইল ও পাসওয়ার্ড লিখুন।');
      return;
    }

    if (!isLogin && !name.trim()) {
      showMessage('আপনার নাম লিখুন।');
      return;
    }

    if (password.length < 6) {
      showMessage('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
      return;
    }

    setLoading(true);

    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password
        });

        if (error) throw error;

        showMessage(
          'লগইন সফল হয়েছে! আপনার অ্যাকাউন্টে প্রবেশ করেছেন।',
          'success'
        );
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              display_name: name.trim()
            }
          }
        });

        if (error) throw error;

        if (data.session) {
          showMessage(
            'অ্যাকাউন্ট তৈরি হয়েছে! আপনি এখন লগইন করেছেন।',
            'success'
          );
        } else {
          showMessage(
            'অ্যাকাউন্ট তৈরি হয়েছে! আপনার ইমেইলে একটি Confirmation Link পাঠানো হয়েছে। ইমেইল যাচাই করে লগইন করুন।',
            'success'
          );
        }
      }
    } catch (error) {
      showMessage(
        error.message || 'দুঃখিত, একটি সমস্যা হয়েছে। আবার চেষ্টা করুন।'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setMessage('');

    if (!isSupabaseConfigured || !supabase) {
      showMessage('Supabase সংযোগ পাওয়া যাচ্ছে না।');
      return;
    }

    if (!email.trim()) {
      showMessage('প্রথমে আপনার ইমেইল ঠিকানা লিখুন।');
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: window.location.origin
        }
      );

      if (error) throw error;

      showMessage(
        'পাসওয়ার্ড পরিবর্তনের লিংক আপনার ইমেইলে পাঠানো হয়েছে।',
        'success'
      );
    } catch (error) {
      showMessage(error.message || 'পাসওয়ার্ড রিসেট করা যায়নি।');
    } finally {
      setLoading(false);
    }
  };

  const switchAuth = () => {
    setIsLogin(!isLogin);
    setMessage('');
    setPassword('');
  };

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="brand-icon">
          <BookOpen size={34} />
        </div>

        <h1>Bookshelf</h1>
        <p className="tagline">বইয়ের পাতায়, নিজের জগতে</p>

        <div className="auth-heading">
          <h2>
            {isLogin
              ? 'স্বাগতম ফিরে আসায়'
              : 'নতুন অ্যাকাউন্ট তৈরি করুন'}
          </h2>

          <p>
            {isLogin
              ? 'আপনার ব্যক্তিগত বইয়ের জগতে প্রবেশ করুন'
              : 'আপনার নিজস্ব ডিজিটাল লাইব্রেরি তৈরি করুন'}
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          {!isLogin && (
            <label className="field">
              <span>আপনার নাম</span>

              <div className="input-wrap">
                <User size={19} />

                <input
                  type="text"
                  placeholder="আপনার নাম লিখুন"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            </label>
          )}

          <label className="field">
            <span>ইমেইল ঠিকানা</span>

            <div className="input-wrap">
              <Mail size={19} />

              <input
                type="email"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </label>

          <label className="field">
            <span>পাসওয়ার্ড</span>

            <div className="input-wrap">
              <Lock size={19} />

              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="পাসওয়ার্ড লিখুন"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
              />

              <button
                type="button"
                className="eye-button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label="Toggle password visibility"
              >
                {showPassword ? (
                  <EyeOff size={19} />
                ) : (
                  <Eye size={19} />
                )}
              </button>
            </div>
          </label>

          {isLogin && (
            <button
              className="forgot-button"
              type="button"
              onClick={handleForgotPassword}
              disabled={loading}
            >
              পাসওয়ার্ড ভুলে গেছেন?
            </button>
          )}

          {message && (
            <div
              role="alert"
              style={{
                padding: '12px',
                marginBottom: '18px',
                borderRadius: '10px',
                fontSize: '13px',
                lineHeight: '1.7',
                color: messageType === 'success' ? '#9ee6b2' : '#ffaaaa',
                background:
                  messageType === 'success' ? '#193326' : '#3a2020',
                border: `1px solid ${
                  messageType === 'success' ? '#326447' : '#633737'
                }`
              }}
            >
              {message}
            </div>
          )}

          <button
            className="primary-button"
            type="submit"
            disabled={loading}
          >
            {loading
              ? 'অপেক্ষা করুন...'
              : isLogin
                ? 'Login করুন'
                : 'অ্যাকাউন্ট তৈরি করুন'}
          </button>
        </form>

        <div className="switch-auth">
          {isLogin
            ? 'নতুন ব্যবহারকারী?'
            : 'আগে থেকেই অ্যাকাউন্ট আছে?'}

          <button type="button" onClick={switchAuth}>
            {isLogin ? 'Sign Up করুন' : 'Login করুন'}
          </button>
        </div>

        <p className="footer-note">
          আপনার বই, আপনার সংগ্রহ, আপনার নিজস্ব জগৎ।
        </p>
      </section>
    </main>
  );
}
