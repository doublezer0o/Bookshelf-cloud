import { useState, useEffect, useRef } from 'react';
import { SplashScreen } from '@capacitor/splash-screen';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { LocalNotifications } from '@capacitor/local-notifications';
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

import Dashboard from './Dashboard.jsx';

export default function App() {
  const [isLogin, setIsLogin] = useState(true);
  const [authMode, setAuthMode] = useState(null);
  const [showSplash, setShowSplash] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [session, setSession] = useState(null);
  const [isGuest, setIsGuest] = useState(false);
  const [verificationStatus, setVerificationStatus] = useState(
    window.location.pathname === '/auth/verified' ? 'checking' : ''
  );
  const verificationStarted = useRef(false);

  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');

  useEffect(() => {
    let active = true;
    let splashTimer;
    const revealApp = async () => {
      try { await SplashScreen.hide(); } catch (_) {}
      splashTimer = setTimeout(() => { if (active) setShowSplash(false); }, 1100);
    };
    revealApp();
    return () => { active = false; if (splashTimer) clearTimeout(splashTimer); };
  }, []);

  const isVerificationPage = window.location.pathname === '/auth/verified';

  // Confirm signup links on the web landing page, then show the success screen.
  useEffect(() => {
    if (!isVerificationPage || !supabase || verificationStarted.current) return;
    verificationStarted.current = true;
    let active = true;
    const params = new URLSearchParams(window.location.search);

    if (params.get('verified') === '1') {
      setVerificationStatus('success');
      return () => { active = false; };
    }

    const tokenHash = params.get('token_hash');
    const type = params.get('type') || 'email';
    if (!tokenHash) {
      setVerificationStatus('error');
      return () => { active = false; };
    }

    supabase.auth.verifyOtp({ token_hash: tokenHash, type })
      .then(({ error }) => {
        if (!active) return;
        if (error) {
          console.error('Bookshelf email verification failed:', error);
          setVerificationStatus('error');
          return;
        }
        window.history.replaceState({}, '', '/auth/verified?verified=1');
        setVerificationStatus('success');
      })
      .catch((error) => {
        if (!active) return;
        console.error('Bookshelf email verification failed:', error);
        setVerificationStatus('error');
      });

    return () => { active = false; };
  }, [isVerificationPage]);

  // Register the Android custom deep link and handle both warm and cold app launches.
  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;
    let listener;
    const handleAppUrl = (url) => {
      try {
        const parsed = new URL(url);
        if (
          parsed.protocol === 'bookshelf:' &&
          parsed.hostname === 'auth' &&
          parsed.pathname === '/verified'
        ) {
          setVerificationStatus('success');
        }
      } catch (_) {}
    };

    CapacitorApp.addListener('appUrlOpen', ({ url }) => handleAppUrl(url))
      .then((value) => { listener = value; })
      .catch((error) => console.warn('Bookshelf deep link listener unavailable:', error));
    CapacitorApp.getLaunchUrl()
      .then((launch) => { if (launch?.url) handleAppUrl(launch.url); })
      .catch(() => {});

    return () => listener?.remove();
  }, []);

  // On Android browsers, open the installed app. Android's intent fallback
  // keeps the verified landing page open when the app is not installed.
  useEffect(() => {
    if (
      verificationStatus !== 'success' ||
      Capacitor.getPlatform() !== 'web' ||
      !/Android/i.test(navigator.userAgent)
    ) return;

    const params = new URLSearchParams(window.location.search);
    if (params.get('fallback') === '1') return;

    const fallbackUrl = new URL(
      '/auth/verified?verified=1&fallback=1',
      window.location.origin
    ).toString();
    const intentUrl =
      'intent://auth/verified#Intent;scheme=bookshelf;package=com.boighor.bookshelf;' +
      'S.browser_fallback_url=' + encodeURIComponent(fallbackUrl) + ';end';

    const timer = window.setTimeout(() => {
      window.location.href = intentUrl;
    }, 900);
    return () => window.clearTimeout(timer);
  }, [verificationStatus]);

  useEffect(() => {
    let backListener;
    const handleDashboardBack = (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type !== 'BOOKSHELF_BACK_AT_DASHBOARD') return;
      if (window.BookshelfNative?.showExitConfirmation) {
        window.BookshelfNative.showExitConfirmation();
      } else if (window.confirm('আপনি কি Bookshelf থেকে বের হতে চান?')) {
        CapacitorApp.exitApp().catch(() => {});
      }
    };
    const handleNativeBack = () => {
      // Admin pages are in the parent window; restore their previous state first.
      if (window.history.state?.bookshelfAdmin) {
        window.history.back();
        return;
      }
      const frame = document.querySelector('iframe[title="Bookshelf"]');
      if (frame?.contentWindow) {
        frame.contentWindow.postMessage({ type: 'BOOKSHELF_HARDWARE_BACK' }, window.location.origin);
        return;
      }
      if (authMode) {
        setAuthMode(null);
        setMessage('');
        setPassword('');
        return;
      }
      if (window.history.length > 1) {
        window.history.back();
        return;
      }
      CapacitorApp.exitApp().catch(() => {});
    };
    window.addEventListener('message', handleDashboardBack);
    CapacitorApp.addListener('backButton', handleNativeBack)
      .then((listener) => { backListener = listener; })
      .catch((error) => console.warn('Android Back listener unavailable:', error));
    return () => {
      window.removeEventListener('message', handleDashboardBack);
      backListener?.remove();
    };
  }, [authMode]);

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId || !supabase || Capacitor.getPlatform() !== 'android') return;

    let active = true;
    const listeners = [];

    const setupPush = async () => {
      try {
        // Create the Android notification channel before registering for FCM.
        // FCM background notifications need this channel to exist already.
        let localPermission = await LocalNotifications.checkPermissions();
        if (localPermission.display === 'prompt' || localPermission.display === 'prompt-with-rationale') {
          localPermission = await LocalNotifications.requestPermissions();
        }
        if (localPermission.display === 'granted') {
          await LocalNotifications.createChannel({
            id: 'bookshelf_push',
            name: 'Bookshelf Notifications',
            description: 'Bookshelf book suggestions and announcements',
            importance: 5,
            visibility: 1
          });
        }

        const registrationListener = await PushNotifications.addListener('registration', async (token) => {
          if (!active || !token?.value) return;
          const { error } = await supabase.from('push_device_tokens').upsert({
            user_id: userId,
            token: token.value,
            platform: 'android',
            updated_at: new Date().toISOString()
          }, { onConflict: 'user_id,token' });
          if (error) console.error('Could not save Bookshelf push token:', error);
        });
        listeners.push(registrationListener);

        const errorListener = await PushNotifications.addListener('registrationError', error => {
          console.error('Bookshelf push registration failed:', error);
        });
        listeners.push(errorListener);

        const receivedListener = await PushNotifications.addListener('pushNotificationReceived', async notification => {
          window.dispatchEvent(new CustomEvent('bookshelf:push-received', { detail: notification }));

          // FCM notification payloads are not automatically shown by Android
          // while the app is in the foreground, so mirror them as a local notification.
          try {
            if (localPermission.display === 'granted') {
              await LocalNotifications.schedule({
                notifications: [{
                  id: Math.floor(Date.now() % 2147483000),
                  title: notification.title || 'Bookshelf',
                  body: notification.body || 'নতুন নোটিফিকেশন এসেছে।',
                  channelId: 'bookshelf_push',
                  extra: notification.data || {}
                }]
              });
            }
          } catch (error) {
            console.error('Could not display foreground Bookshelf notification:', error);
          }
        });
        listeners.push(receivedListener);

        const actionListener = await PushNotifications.addListener('pushNotificationActionPerformed', action => {
          const payload = action?.notification?.data || {};
          if (payload.notification_id) {
            localStorage.setItem('bookshelf_pending_push_notification', String(payload.notification_id));
          }
          window.dispatchEvent(new CustomEvent('bookshelf:push-opened', { detail: payload }));
        });
        listeners.push(actionListener);

        let permission = await PushNotifications.checkPermissions();
        if (permission.receive === 'prompt') {
          permission = await PushNotifications.requestPermissions();
        }
        if (active && permission.receive === 'granted') {
          await PushNotifications.register();
        }
      } catch (error) {
        console.error('Bookshelf push setup failed:', error);
      }
    };

    setupPush();
    return () => {
      active = false;
      listeners.forEach(listener => listener.remove());
    };
  }, [session?.user?.id]);

  useEffect(() => {
    let wasHidden = false;
    let resumeTimer;
    const handleVisibilityChange = () => {
      if (document.hidden) {
        wasHidden = true;
        return;
      }
      if (!wasHidden) return;
      wasHidden = false;
      setShowSplash(true);
      try { SplashScreen.hide(); } catch (_) {}
      if (resumeTimer) clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => setShowSplash(false), 1000);
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (resumeTimer) clearTimeout(resumeTimer);
    };
  }, []);

  useEffect(() => {
    if (!supabase) {
      setCheckingSession(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (mounted) {
        if (error) {
          console.error('Session error:', error);
        }
        setSession(data?.session ?? null);
        setCheckingSession(false);
      }
    });

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const showMessage = (text, type = 'error') => {
    setMessage(text);
    setMessageType(type);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('');

    if (!isSupabaseConfigured || !supabase) {
      showMessage('Supabase সংযোগ পাওয়া যাচ্ছে না।');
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
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: 'https://bookshelf-cloud.vercel.app/auth/verified',
            data: {
              display_name: name.trim()
            }
          }
        });

        if (error) throw error;

        if (data.session) {
          showMessage('অ্যাকাউন্ট তৈরি হয়েছে!', 'success');
        } else {
          showMessage(
            'অ্যাকাউন্ট তৈরি হয়েছে! ইমেইলের Confirmation Link-এ ক্লিক করে অ্যাকাউন্ট যাচাই করুন।',
            'success'
          );
        }
      }
    } catch (error) {
      showMessage(error.message || 'একটি সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setMessage('');

    if (!supabase) {
      showMessage('Supabase সংযোগ পাওয়া যাচ্ছে না।');
      return;
    }

    if (!email.trim()) {
      showMessage('প্রথমে ইমেইল ঠিকানা লিখুন।');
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
        'পাসওয়ার্ড পরিবর্তনের লিংক ইমেইলে পাঠানো হয়েছে।',
        'success'
      );
    } catch (error) {
      showMessage(error.message || 'পাসওয়ার্ড রিসেট করা যায়নি।');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    if (!supabase) return;

    const { error } = await supabase.auth.signOut();

    if (error) {
      showMessage(error.message);
    } else {
      localStorage.removeItem('bookshelf_guest_mode');
      window.location.reload();
    }
  };

  if (verificationStatus === 'checking' && isVerificationPage) {
    return (
      <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: '#fff7f7', padding: 24, fontFamily: 'Arial, sans-serif' }}>
        <section style={{ width: '100%', maxWidth: 440, textAlign: 'center', background: '#fff', borderRadius: 24, padding: '42px 26px', boxShadow: '0 12px 40px rgba(120,20,30,.08)' }}>
          <div style={{ color: '#c62828', fontSize: 38, marginBottom: 16 }}>BOOKSHELF</div>
          <h1 style={{ color: '#242424', fontSize: 24 }}>Verifying your email...</h1>
          <p style={{ color: '#666', lineHeight: 1.6 }}>Please wait while we confirm your email address.</p>
        </section>
      </main>
    );
  }

  if (verificationStatus === 'success') {
    return (
      <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: '#fff7f7', padding: 24, fontFamily: 'Arial, sans-serif' }}>
        <section style={{ width: '100%', maxWidth: 440, textAlign: 'center', background: '#fff', borderRadius: 24, padding: '42px 26px', boxShadow: '0 12px 40px rgba(120,20,30,.08)' }}>
          <div style={{ width: 76, height: 76, margin: '0 auto 20px', borderRadius: 999, display: 'grid', placeItems: 'center', background: '#e8f7ed', color: '#16833c', fontSize: 42 }}>✓</div>
          <div style={{ color: '#c62828', fontSize: 15, fontWeight: 800, letterSpacing: 3 }}>BOOKSHELF</div>
          <h1 style={{ color: '#242424', fontSize: 27, margin: '14px 0 10px' }}>Congratulations!</h1>
          <p style={{ color: '#555', lineHeight: 1.7, margin: '0 0 10px' }}>Your email address has been successfully verified.</p>
          <p style={{ color: '#888', fontSize: 13, lineHeight: 1.6 }}>Opening BOOKSHELF... If the app is not installed, you can continue on the website.</p>
          <a href="/" style={{ display: 'inline-block', marginTop: 18, padding: '13px 24px', borderRadius: 999, background: '#c62828', color: '#fff', textDecoration: 'none', fontWeight: 700 }}>Continue to BOOKSHELF</a>
        </section>
      </main>
    );
  }

  if (verificationStatus === 'error' && isVerificationPage) {
    return (
      <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: '#fff7f7', padding: 24, fontFamily: 'Arial, sans-serif' }}>
        <section style={{ width: '100%', maxWidth: 440, textAlign: 'center', background: '#fff', borderRadius: 24, padding: '42px 26px', boxShadow: '0 12px 40px rgba(120,20,30,.08)' }}>
          <div style={{ color: '#c62828', fontSize: 15, fontWeight: 800, letterSpacing: 3 }}>BOOKSHELF</div>
          <h1 style={{ color: '#242424', fontSize: 25 }}>Verification link unavailable</h1>
          <p style={{ color: '#666', lineHeight: 1.7 }}>This link may have expired or already been used. Please request a new confirmation email.</p>
          <a href="/" style={{ display: 'inline-block', marginTop: 16, padding: '13px 24px', borderRadius: 999, background: '#c62828', color: '#fff', textDecoration: 'none', fontWeight: 700 }}>Go to BOOKSHELF</a>
        </section>
      </main>
    );
  }

  if (showSplash || checkingSession) {
    return (
      <main className="bookshelf-splash">
        <div className="splash-mark"><BookOpen size={48} strokeWidth={1.8} /></div>
        <h1>Bookshelf</h1>
        <p>বইয়ের পাতায়, নিজের জগতে</p>
        <span className="splash-loader" aria-label="Loading" />
      </main>
    );
  }

  if (session) {
    return (
      <Dashboard
        user={session.user}
        onLogout={handleLogout}
      />
    );
  }

  if (isGuest) {
    return <Dashboard user={null} onLogin={() => { setIsGuest(false); setAuthMode('login'); setIsLogin(true); setMessage(''); }} />;
  }

  if (!authMode) {
    return (
      <main className="intro-page">
        <div className="intro-content">
          <div className="intro-logo"><BookOpen size={48} strokeWidth={1.7} /></div>
          <span className="intro-kicker">WELCOME TO BOOKSHELF</span>
          <h1>আপনার বই, আপনার<br />ডিজিটাল বুকশেলফ</h1>
          <p className="intro-description">প্রিয় বইগুলো গুছিয়ে রাখুন আপনার নিজের ডিজিটাল তাকে। পড়ার অগ্রগতি, গুরুত্বপূর্ণ নোট আর স্মরণীয় ছবিগুলো থাকুক এক জায়গায়।</p>
          <div className="intro-actions">
            <div className="intro-action-group">
              <span className="intro-action-label">New user?</span>
              <button type="button" className="intro-capsule intro-primary" onClick={() => { setIsLogin(false); setAuthMode('signup'); setMessage(''); }}><strong>Sign up</strong><span>›</span></button>
            </div>
            <div className="intro-action-group">
              <span className="intro-action-label">Already have an account?</span>
              <button type="button" className="intro-capsule" onClick={() => { setIsLogin(true); setAuthMode('login'); setMessage(''); }}><strong>Log in</strong><span>›</span></button>
            </div>
            <div className="intro-action-group">
              <span className="intro-action-label">Just exploring?</span>
              <button type="button" className="intro-capsule intro-guest" onClick={() => { setIsGuest(true); }}><strong>Continue as guest</strong><span>›</span></button>
            </div>
          </div>
          <p className="intro-footer">গুছিয়ে রাখুন আপনার বইয়ের জগৎ</p>
        </div>
      </main>
    );
  }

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
                {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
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
                padding: 12,
                marginBottom: 18,
                borderRadius: 10,
                fontSize: 13,
                lineHeight: 1.7,
                color: messageType === 'success' ? '#9ee6b2' : '#ffaaaa',
                background: messageType === 'success' ? '#193326' : '#3a2020'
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
          {isLogin ? 'নতুন ব্যবহারকারী?' : 'আগে থেকেই অ্যাকাউন্ট আছে?'}
          <button type="button" onClick={() => { switchAuth(); setAuthMode(isLogin ? 'signup' : 'login'); }}>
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
