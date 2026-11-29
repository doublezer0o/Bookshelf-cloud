import { useState } from 'react';
import { BookOpen, Mail, Lock, User, Eye, EyeOff } from 'lucide-react';

export default function App() {
  const [isLogin, setIsLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="brand-icon">
          <BookOpen size={34} />
        </div>

        <h1>Bookshelf</h1>
        <p className="tagline">বইয়ের পাতায়, নিজের জগতে</p>

        <div className="auth-heading">
          <h2>{isLogin ? 'স্বাগতম ফিরে আসায়' : 'নতুন অ্যাকাউন্ট তৈরি করুন'}</h2>
          <p>
            {isLogin
              ? 'আপনার ব্যক্তিগত বইয়ের জগতে প্রবেশ করুন'
              : 'আপনার নিজস্ব ডিজিটাল লাইব্রেরি তৈরি করুন'}
          </p>
        </div>

        {!isLogin && (
          <label className="field">
            <span>আপনার নাম</span>
            <div className="input-wrap">
              <User size={19} />
              <input type="text" placeholder="আপনার নাম লিখুন" />
            </div>
          </label>
        )}

        <label className="field">
          <span>ইমেইল ঠিকানা</span>
          <div className="input-wrap">
            <Mail size={19} />
            <input type="email" placeholder="name@example.com" />
          </div>
        </label>

        <label className="field">
          <span>পাসওয়ার্ড</span>
          <div className="input-wrap">
            <Lock size={19} />
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="পাসওয়ার্ড লিখুন"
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
          <button className="forgot-button" type="button">
            পাসওয়ার্ড ভুলে গেছেন?
          </button>
        )}

        <button className="primary-button" type="button">
          {isLogin ? 'Login করুন' : 'অ্যাকাউন্ট তৈরি করুন'}
        </button>

        <div className="switch-auth">
          {isLogin ? 'নতুন ব্যবহারকারী?' : 'আগে থেকেই অ্যাকাউন্ট আছে?'}
          <button type="button" onClick={() => setIsLogin(!isLogin)}>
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
