import { useEffect, useState } from 'react';
import {
  BookOpen,
  BookMarked,
  CheckCircle,
  Clock,
  Handshake,
  Star,
  Bell,
  Settings,
  Plus,
  Search,
  LogOut,
  X
} from 'lucide-react';

import { supabase } from './lib/supabase.js';

const menuItems = [
  { name: 'আমার সব বই', status: 'all', icon: BookOpen },
  { name: 'বর্তমানে পড়ছি', status: 'reading', icon: BookMarked },
  { name: 'পড়া শেষ', status: 'completed', icon: CheckCircle },
  { name: 'পড়া বাকি', status: 'unread', icon: Clock },
  { name: 'ধার দেওয়া বই', status: 'lent', icon: Handshake },
  { name: 'গুরুত্বপূর্ণ সংগ্রহ', status: 'starred', icon: Star },
  { name: 'রিমাইন্ডার', status: 'reminders', icon: Bell }
];

export default function Dashboard({ user, onLogout }) {
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [activeFilter, setActiveFilter] = useState('all');
  const [message, setMessage] = useState('');

  const [form, setForm] = useState({
    title: '',
    author: '',
    publisher: '',
    isbn: '',
    pages: '',
    status: 'unread'
  });

  const loadBooks = async () => {
    if (!user?.id) return;

    setLoading(true);

    const { data, error } = await supabase
      .from('user_books')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      setMessage('বই লোড করা যায়নি: ' + error.message);
    } else {
      setBooks(data || []);
      setMessage('');
    }

    setLoading(false);
  };

  useEffect(() => {
    loadBooks();
  }, [user?.id]);

  const handleAddBook = async (e) => {
    e.preventDefault();
    setMessage('');

    if (!form.title.trim()) {
      setMessage('বইয়ের নাম লিখুন।');
      return;
    }

    setSaving(true);

    const bookData = {
      user_id: user.id,
      title: form.title.trim(),
      author: form.author.trim() || null,
      publisher: form.publisher.trim() || null,
      isbn: form.isbn.trim() || null,
      total_pages: form.pages ? Number(form.pages) : null,
      status: form.status
    };

    const { error } = await supabase
      .from('user_books')
      .insert(bookData);

    if (error) {
      setMessage('বই যোগ করা যায়নি: ' + error.message);
    } else {
      setForm({
        title: '',
        author: '',
        publisher: '',
        isbn: '',
        pages: '',
        status: 'unread'
      });

      setShowForm(false);
      await loadBooks();
      setMessage('বই সফলভাবে যোগ হয়েছে!');
    }

    setSaving(false);
  };

  const filteredBooks = activeFilter === 'all'
    ? books
    : books.filter(book => book.status === activeFilter);

  const readingCount = books.filter(
    book => book.status === 'reading'
  ).length;

  const completedCount = books.filter(
    book => book.status === 'completed'
  ).length;

  const getStatusName = (status) => {
    const names = {
      unread: 'পড়া বাকি',
      reading: 'বর্তমানে পড়ছি',
      completed: 'পড়া শেষ',
      lent: 'ধার দেওয়া'
    };

    return names[status] || status;
  };

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <div className="dashboard-brand">
          <BookOpen size={27} />
          <span>Bookshelf</span>
        </div>

        <button
          className="dashboard-icon-button"
          onClick={onLogout}
          title="Logout"
        >
          <LogOut size={20} />
        </button>
      </header>

      <section className="dashboard-welcome">
        <p>আপনার ব্যক্তিগত বইয়ের জগতে স্বাগতম</p>

        <h1>
          হ্যালো, {user?.user_metadata?.display_name || 'পাঠক'}!
        </h1>

        <span>আপনার বইয়ের সংগ্রহ সাজানো শুরু করুন।</span>
      </section>

      <section className="dashboard-summary">
        <div className="summary-card">
          <BookOpen size={23} />
          <strong>{books.length}</strong>
          <span>মোট বই</span>
        </div>

        <div className="summary-card">
          <BookMarked size={23} />
          <strong>{readingCount}</strong>
          <span>পড়ছি</span>
        </div>

        <div className="summary-card">
          <CheckCircle size={23} />
          <strong>{completedCount}</strong>
          <span>পড়া শেষ</span>
        </div>
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <h2>আমার লাইব্রেরি</h2>

          <button
            className="dashboard-add-button"
            onClick={() => {
              setMessage('');
              setShowForm(!showForm);
            }}
          >
            {showForm ? <X size={18} /> : <Plus size={18} />}
            {showForm ? 'বন্ধ করুন' : 'নতুন বই'}
          </button>
        </div>

        {message && (
          <p className="book-message">{message}</p>
        )}

        {showForm && (
          <form className="book-form" onSubmit={handleAddBook}>
            <h3>নতুন বই যোগ করুন</h3>

            <label>
              বইয়ের নাম *
              <input
                type="text"
                value={form.title}
                onChange={e =>
                  setForm({ ...form, title: e.target.value })
                }
                placeholder="বইয়ের নাম লিখুন"
                required
              />
            </label>

            <label>
              লেখকের নাম
              <input
                type="text"
                value={form.author}
                onChange={e =>
                  setForm({ ...form, author: e.target.value })
                }
                placeholder="লেখকের নাম"
              />
            </label>

            <label>
              প্রকাশক
              <input
                type="text"
                value={form.publisher}
                onChange={e =>
                  setForm({ ...form, publisher: e.target.value })
                }
                placeholder="প্রকাশকের নাম"
              />
            </label>

            <label>
              ISBN
              <input
                type="text"
                value={form.isbn}
                onChange={e =>
                  setForm({ ...form, isbn: e.target.value })
                }
                placeholder="ISBN নম্বর"
              />
            </label>

            <label>
              মোট পৃষ্ঠা
              <input
                type="number"
                min="1"
                value={form.pages}
                onChange={e =>
                  setForm({ ...form, pages: e.target.value })
                }
                placeholder="পৃষ্ঠা সংখ্যা"
              />
            </label>

            <label>
              পড়ার অবস্থা
              <select
                value={form.status}
                onChange={e =>
                  setForm({ ...form, status: e.target.value })
                }
              >
                <option value="unread">পড়া বাকি</option>
                <option value="reading">বর্তমানে পড়ছি</option>
                <option value="completed">পড়া শেষ</option>
                <option value="lent">ধার দেওয়া</option>
              </select>
            </label>

            <button
              className="primary-button"
              type="submit"
              disabled={saving}
            >
              {saving ? 'সংরক্ষণ হচ্ছে...' : 'বই সংরক্ষণ করুন'}
            </button>
          </form>
        )}

        <div className="dashboard-menu">
          {menuItems.map((item) => {
            const Icon = item.icon;

            return (
              <button
                className={`dashboard-menu-item ${
                  activeFilter === item.status ? 'active' : ''
                }`}
                key={item.name}
                onClick={() => setActiveFilter(item.status)}
              >
                <span className="menu-icon">
                  <Icon size={21} />
                </span>

                <span className="menu-name">{item.name}</span>

                <span className="menu-count">
                  {item.status === 'all'
                    ? books.length
                    : item.status === 'starred' ||
                      item.status === 'reminders'
                      ? '০'
                      : books.filter(
                          book => book.status === item.status
                        ).length}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="dashboard-book-list">
        <h2>
          {menuItems.find(
            item => item.status === activeFilter
          )?.name || 'আমার সব বই'}
        </h2>

        {loading ? (
          <p>বই লোড হচ্ছে...</p>
        ) : filteredBooks.length === 0 ? (
          <div className="dashboard-empty">
            <BookOpen size={42} />
            <h3>এখানে এখনো কোনো বই নেই</h3>
            <p>
              নতুন বই যোগ করে আপনার ডিজিটাল লাইব্রেরি শুরু করুন।
            </p>
          </div>
        ) : (
          <div className="book-list">
            {filteredBooks.map(book => (
              <article className="book-item" key={book.id}>
                <div className="book-item-icon">
                  <BookOpen size={25} />
                </div>

                <div className="book-item-info">
                  <h3>{book.title}</h3>
                  <p>
                    {book.author || 'লেখকের নাম দেওয়া হয়নি'}
                  </p>
                  <span>{getStatusName(book.status)}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <footer className="dashboard-footer">
        <button>
          <Settings size={19} />
          সেটিংস
        </button>

        <button>
          <Search size={19} />
          বই খুঁজুন
        </button>
      </footer>
    </main>
  );
}
