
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
  X,
  Edit,
  Trash2,
  Save,
  ChevronDown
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

const emptyForm = {
  title: '',
  author: '',
  publisher: '',
  isbn: '',
  cover_url: '',
  description: '',
  category: '',
  total_pages: '',
  current_page: '',
  status: 'unread',
  lent_to: '',
  lent_at: '',
  due_date: '',
  notes: ''
};

export default function Dashboard({ user, onLogout }) {
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [activeFilter, setActiveFilter] = useState('all');
  const [searchText, setSearchText] = useState('');
  const [message, setMessage] = useState('');
  const [selectedBook, setSelectedBook] = useState(null);

  const [form, setForm] = useState(emptyForm);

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
    }

    setLoading(false);
  };

  useEffect(() => {
    loadBooks();
  }, [user?.id]);

  const updateField = (key, value) => {
    setForm(previous => ({
      ...previous,
      [key]: value
    }));
  };

  const openAddForm = () => {
    setEditingId(null);
    setForm(emptyForm);
    setMessage('');
    setShowForm(true);
  };

  const openEditForm = (book) => {
    setEditingId(book.id);

    setForm({
      title: book.title || '',
      author: book.author || '',
      publisher: book.publisher || '',
      isbn: book.isbn || '',
      cover_url: book.cover_url || '',
      description: book.description || '',
      category: book.category || '',
      total_pages: book.total_pages ?? '',
      current_page: book.current_page ?? '',
      status: book.status || 'unread',
      lent_to: book.lent_to || '',
      lent_at: book.lent_at || '',
      due_date: book.due_date || '',
      notes: book.notes || ''
    });

    setMessage('');
    setShowForm(true);
    setSelectedBook(null);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
  };

  const handleSaveBook = async (e) => {
    e.preventDefault();
    setMessage('');

    if (!form.title.trim()) {
      setMessage('বইয়ের নাম লিখুন।');
      return;
    }

    const totalPages = form.total_pages === ''
      ? null
      : Number(form.total_pages);

    const currentPage = form.current_page === ''
      ? 0
      : Number(form.current_page);

    if (totalPages !== null && totalPages < 1) {
      setMessage('মোট পৃষ্ঠা কমপক্ষে ১ হতে হবে।');
      return;
    }

    if (currentPage < 0 || (totalPages !== null && currentPage > totalPages)) {
      setMessage('পড়ার পৃষ্ঠা সঠিকভাবে লিখুন।');
      return;
    }

    if (form.status === 'lent' && !form.lent_to.trim()) {
      setMessage('কাকে বই ধার দিয়েছেন তার নাম লিখুন।');
      return;
    }

    setSaving(true);

    const bookData = {
      title: form.title.trim(),
      author: form.author.trim() || null,
      publisher: form.publisher.trim() || null,
      isbn: form.isbn.trim() || null,
      cover_url: form.cover_url.trim() || null,
      description: form.description.trim() || null,
      category: form.category.trim() || null,
      total_pages: totalPages,
      current_page: currentPage,
      status: form.status,
      lent_to: form.status === 'lent'
        ? form.lent_to.trim()
        : null,
      lent_at: form.status === 'lent'
        ? (form.lent_at || new Date().toISOString())
        : null,
      due_date: form.status === 'lent'
        ? (form.due_date || null)
        : null,
      notes: form.notes.trim() || null
    };

    let result;

    if (editingId) {
      result = await supabase
        .from('user_books')
        .update(bookData)
        .eq('id', editingId)
        .eq('user_id', user.id);
    } else {
      result = await supabase
        .from('user_books')
        .insert({
          ...bookData,
          user_id: user.id
        });
    }

    if (result.error) {
      setMessage('সংরক্ষণ করা যায়নি: ' + result.error.message);
    } else {
      closeForm();
      await loadBooks();
      setMessage(editingId ? 'বইয়ের তথ্য আপডেট হয়েছে!' : 'নতুন বই যোগ হয়েছে!');
    }

    setSaving(false);
  };

  const handleDeleteBook = async (book) => {
    const confirmed = window.confirm(
      `“${book.title}” বইটি মুছে ফেলতে চাও?`
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from('user_books')
      .delete()
      .eq('id', book.id)
      .eq('user_id', user.id);

    if (error) {
      setMessage('বই মুছে ফেলা যায়নি: ' + error.message);
    } else {
      setSelectedBook(null);
      await loadBooks();
      setMessage('বইটি মুছে ফেলা হয়েছে।');
    }
  };

  const filteredBooks = books.filter(book => {
    const matchesFilter =
      activeFilter === 'all' ||
      (activeFilter === 'starred' && false) ||
      (activeFilter === 'reminders' && false) ||
      book.status === activeFilter;

    const search = searchText.toLowerCase();

    const matchesSearch =
      !search ||
      (book.title || '').toLowerCase().includes(search) ||
      (book.author || '').toLowerCase().includes(search) ||
      (book.category || '').toLowerCase().includes(search);

    return matchesFilter && matchesSearch;
  });

  const readingCount = books.filter(
    book => book.status === 'reading'
  ).length;

  const completedCount = books.filter(
    book => book.status === 'completed'
  ).length;

  const unreadCount = books.filter(
    book => book.status === 'unread'
  ).length;

  const lentCount = books.filter(
    book => book.status === 'lent'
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

  const getCount = (status) => {
    if (status === 'all') return books.length;
    if (status === 'starred' || status === 'reminders') return 0;

    return books.filter(book => book.status === status).length;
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
            onClick={openAddForm}
          >
            <Plus size={18} />
            নতুন বই
          </button>
        </div>

        {message && (
          <p className="book-message">{message}</p>
        )}

        {showForm && (
          <form className="book-form" onSubmit={handleSaveBook}>

            <div className="book-form-heading">
              <h3>{editingId ? 'বইয়ের তথ্য পরিবর্তন' : 'নতুন বই যোগ করুন'}</h3>

              <button type="button" onClick={closeForm}>
                <X size={20} />
              </button>
            </div>

            <label>
              বইয়ের নাম *
              <input
                value={form.title}
                onChange={e => updateField('title', e.target.value)}
                placeholder="বইয়ের নাম"
                required
              />
            </label>

            <label>
              লেখকের নাম
              <input
                value={form.author}
                onChange={e => updateField('author', e.target.value)}
                placeholder="লেখকের নাম"
              />
            </label>

            <label>
              প্রকাশক
              <input
                value={form.publisher}
                onChange={e => updateField('publisher', e.target.value)}
                placeholder="প্রকাশকের নাম"
              />
            </label>

            <label>
              ISBN
              <input
                value={form.isbn}
                onChange={e => updateField('isbn', e.target.value)}
                placeholder="ISBN নম্বর"
              />
            </label>

            <label>
              বইয়ের প্রচ্ছদের Image URL
              <input
                type="url"
                value={form.cover_url}
                onChange={e => updateField('cover_url', e.target.value)}
                placeholder="https://example.com/cover.jpg"
              />
            </label>

            {form.cover_url && (
              <div className="book-cover-preview">
                <img
                  src={form.cover_url}
                  alt="Book cover preview"
                  onError={e => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              </div>
            )}

            <label>
              বইয়ের বিবরণ
              <textarea
                value={form.description}
                onChange={e => updateField('description', e.target.value)}
                placeholder="বই সম্পর্কে কিছু লিখুন"
                rows="3"
              />
            </label>

            <label>
              ক্যাটাগরি
              <input
                value={form.category}
                onChange={e => updateField('category', e.target.value)}
                placeholder="যেমন: উপন্যাস, গল্প, ইতিহাস"
              />
            </label>

            <label>
              মোট পৃষ্ঠা
              <input
                type="number"
                min="1"
                value={form.total_pages}
                onChange={e => updateField('total_pages', e.target.value)}
                placeholder="মোট পৃষ্ঠা"
              />
            </label>

            <label>
              বর্তমানে পড়েছি
              <input
                type="number"
                min="0"
                value={form.current_page}
                onChange={e => updateField('current_page', e.target.value)}
                placeholder="পৃষ্ঠা নম্বর"
              />
            </label>

            <label>
              পড়ার অবস্থা
              <select
                value={form.status}
                onChange={e => updateField('status', e.target.value)}
              >
                <option value="unread">পড়া বাকি</option>
                <option value="reading">বর্তমানে পড়ছি</option>
                <option value="completed">পড়া শেষ</option>
                <option value="lent">ধার দেওয়া</option>
              </select>
            </label>

            {form.status === 'lent' && (
              <>
                <label>
                  কাকে ধার দিয়েছেন *
                  <input
                    value={form.lent_to}
                    onChange={e => updateField('lent_to', e.target.value)}
                    placeholder="ব্যক্তির নাম"
                    required
                  />
                </label>

                <label>
                  ধার দেওয়ার তারিখ
                  <input
                    type="date"
                    value={form.lent_at}
                    onChange={e => updateField('lent_at', e.target.value)}
                  />
                </label>

                <label>
                  ফেরত পাওয়ার তারিখ
                  <input
                    type="date"
                    value={form.due_date}
                    onChange={e => updateField('due_date', e.target.value)}
                  />
                </label>
              </>
            )}

            <label>
              ব্যক্তিগত নোট
              <textarea
                value={form.notes}
                onChange={e => updateField('notes', e.target.value)}
                placeholder="নিজের জন্য কিছু লিখুন"
                rows="3"
              />
            </label>

            <button
              className="primary-button"
              type="submit"
              disabled={saving}
            >
              <Save size={18} />
              {saving ? 'সংরক্ষণ হচ্ছে...' : editingId ? 'পরিবর্তন সংরক্ষণ' : 'বই সংরক্ষণ করুন'}
            </button>

          </form>
        )}

        <div className="dashboard-menu">
          {menuItems.map(item => {
            const Icon = item.icon;

            return (
              <button
                className={`dashboard-menu-item ${activeFilter === item.status ? 'active' : ''}`}
                key={item.status}
                onClick={() => setActiveFilter(item.status)}
              >
                <span className="menu-icon">
                  <Icon size={21} />
                </span>

                <span className="menu-name">{item.name}</span>

                <span className="menu-count">
                  {getCount(item.status)}
                </span>
              </button>
            );
          })}
        </div>

      </section>

      <section className="dashboard-book-list">

        <div className="section-heading">
          <h2>
            {menuItems.find(item => item.status === activeFilter)?.name}
          </h2>
        </div>

        <div className="book-search">
          <Search size={19} />

          <input
            value={searchText}
            onChange={e => setSearchText(e.target.value)}
            placeholder="বই বা লেখকের নাম দিয়ে খুঁজুন..."
          />
        </div>

        {loading ? (
          <p>বই লোড হচ্ছে...</p>
        ) : filteredBooks.length === 0 ? (
          <div className="dashboard-empty">
            <BookOpen size={42} />
            <h3>এখানে এখনো কোনো বই নেই</h3>
            <p>নতুন বই যোগ করে আপনার ডিজিটাল লাইব্রেরি শুরু করুন।</p>
          </div>
        ) : (
          <div className="book-list">

            {filteredBooks.map(book => (
              <article className="book-item" key={book.id}>

                <button
                  className="book-item-main"
                  onClick={() => setSelectedBook(book)}
                >
                  {book.cover_url ? (
                    <img
                      className="book-item-cover"
                      src={book.cover_url}
                      alt={book.title}
                    />
                  ) : (
                    <div className="book-item-icon">
                      <BookOpen size={25} />
                    </div>
                  )}

                  <div className="book-item-info">
                    <h3>{book.title}</h3>
                    <p>{book.author || 'লেখকের নাম দেওয়া হয়নি'}</p>
                    <span>{getStatusName(book.status)}</span>

                    {book.total_pages > 0 && (
                      <small>
                        {book.current_page || 0} / {book.total_pages} পৃষ্ঠা
                      </small>
                    )}
                  </div>
                </button>

                <div className="book-item-actions">
                  <button
                    title="Edit"
                    onClick={() => openEditForm(book)}
                  >
                    <Edit size={17} />
                  </button>

                  <button
                    title="Delete"
                    onClick={() => handleDeleteBook(book)}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>

              </article>
            ))}

          </div>
        )}

      </section>

      {selectedBook && (
        <div
          className="book-detail-overlay"
          onClick={() => setSelectedBook(null)}
        >
          <div
            className="book-detail-card"
            onClick={e => e.stopPropagation()}
          >
            <button
              className="book-detail-close"
              onClick={() => setSelectedBook(null)}
            >
              <X size={22} />
            </button>

            {selectedBook.cover_url && (
              <img
                className="book-detail-cover"
                src={selectedBook.cover_url}
                alt={selectedBook.title}
              />
            )}

            <h2>{selectedBook.title}</h2>

            <p>{selectedBook.author}</p>

            <div className="book-detail-info">
              <p><strong>প্রকাশক:</strong> {selectedBook.publisher || '—'}</p>
              <p><strong>ISBN:</strong> {selectedBook.isbn || '—'}</p>
              <p><strong>ক্যাটাগরি:</strong> {selectedBook.category || '—'}</p>
              <p><strong>অবস্থা:</strong> {getStatusName(selectedBook.status)}</p>
              <p><strong>মোট পৃষ্ঠা:</strong> {selectedBook.total_pages || '—'}</p>
              <p><strong>পড়া হয়েছে:</strong> {selectedBook.current_page || 0}</p>
              {selectedBook.lent_to && (
                <p><strong>ধার নিয়েছেন:</strong> {selectedBook.lent_to}</p>
              )}
              {selectedBook.due_date && (
                <p><strong>ফেরত দেওয়ার তারিখ:</strong> {selectedBook.due_date}</p>
              )}
              {selectedBook.description && (
                <p><strong>বিবরণ:</strong> {selectedBook.description}</p>
              )}
              {selectedBook.notes && (
                <p><strong>নোট:</strong> {selectedBook.notes}</p>
              )}
            </div>

            <button
              className="primary-button"
              onClick={() => openEditForm(selectedBook)}
            >
              <Edit size={18} />
              বই Edit করুন
            </button>
          </div>
        </div>
      )}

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

/* ================================
   BOOKSHELF DASHBOARD DESIGN
================================ */

.dashboard-page {
  width: 100%;
  max-width: 900px;
  min-height: 100vh;
  margin: 0 auto;
  padding: 18px;
  background: #f7f5f0;
  color: #292720;
}

.dashboard-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 24px;
}

.dashboard-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 23px;
  font-weight: 800;
}

.dashboard-icon-button {
  width: 42px;
  height: 42px;
  border: 0;
  border-radius: 14px;
  background: #eae5d9;
  color: #39352d;
  cursor: pointer;
}

.dashboard-welcome {
  margin: 20px 0;
  font-size: 25px;
  font-weight: 800;
}

.dashboard-summary {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
  margin-bottom: 25px;
}

.summary-card {
  padding: 18px;
  border-radius: 18px;
  background: #fff;
  box-shadow: 0 3px 14px #00000008;
}

.summary-card strong {
  display: block;
  margin-top: 8px;
  font-size: 26px;
}

.dashboard-section {
  margin: 25px 0;
}

.section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 15px;
  font-size: 19px;
  font-weight: 800;
}

.dashboard-add-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px 18px;
  border: 0;
  border-radius: 14px;
  background: #514b3c;
  color: #fff;
  font-weight: 700;
  cursor: pointer;
}

.dashboard-menu {
  display: flex;
  gap: 9px;
  overflow-x: auto;
  padding: 5px 0 14px;
  scrollbar-width: none;
}

.dashboard-menu-item {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-shrink: 0;
  padding: 10px 14px;
  border: 1px solid #e5e0d5;
  border-radius: 30px;
  background: #fff;
  color: #514b3c;
  cursor: pointer;
}

.dashboard-menu-item.active {
  background: #514b3c;
  color: #fff;
}

.menu-icon {
  display: flex;
  align-items: center;
}

.menu-name {
  font-size: 13px;
  font-weight: 700;
}

.menu-count {
  font-size: 12px;
}

.dashboard-empty {
  padding: 35px 15px;
  border: 1px dashed #d8d1c3;
  border-radius: 18px;
  text-align: center;
  color: #817b70;
  background: #fff;
}

.dashboard-footer {
  padding: 25px 0;
  text-align: center;
  color: #999184;
  font-size: 12px;
}

/* BOOK FORM */

.book-message {
  margin: 12px 0;
  padding: 12px;
  border-radius: 12px;
  background: #f0eee7;
  color: #514b3c;
  font-size: 14px;
}

.book-form {
  display: flex;
  flex-direction: column;
  gap: 13px;
  margin: 18px 0;
  padding: 18px;
  border: 1px solid #e9e4da;
  border-radius: 20px;
  background: #fff;
  box-shadow: 0 5px 20px #00000008;
}

.book-form-heading {
  font-size: 21px;
  font-weight: 800;
}

.book-form input,
.book-form textarea,
.book-form select {
  width: 100%;
  min-height: 46px;
  padding: 12px 14px;
  border: 1px solid #e2ded5;
  border-radius: 12px;
  outline: none;
  background: #faf9f6;
  color: #292720;
  font: inherit;
}

.book-form textarea {
  min-height: 90px;
  resize: vertical;
}

.book-form input:focus,
.book-form textarea:focus,
.book-form select:focus {
  border-color: #81765e;
}

.book-cover-preview {
  display: block;
  width: 110px;
  max-height: 150px;
  object-fit: cover;
  border-radius: 10px;
}

/* SEARCH */

.book-search {
  width: 100%;
  min-height: 46px;
  margin: 12px 0 18px;
  padding: 12px 15px;
  border: 1px solid #e5e0d5;
  border-radius: 14px;
  background: #fff;
  font: inherit;
}

/* BOOK GALLERY */

.dashboard-book-list,
.book-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.book-item {
  min-width: 0;
  overflow: hidden;
  padding: 12px;
  border: 1px solid #eee9df;
  border-radius: 17px;
  background: #fff;
  box-shadow: 0 4px 14px #00000008;
}

.book-item-main {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 9px;
  cursor: pointer;
}

.book-item-cover {
  width: 100%;
  height: 175px;
  object-fit: contain;
  border-radius: 9px;
  background: #f4f1e9;
}

.book-item h3,
.book-item-title {
  width: 100%;
  margin: 0;
  overflow-wrap: anywhere;
  font-size: 14px;
  font-weight: 800;
  text-align: center;
}

.book-item p {
  margin: 0;
  color: #817b70;
  font-size: 12px;
  text-align: center;
}

.book-item-actions {
  display: flex;
  justify-content: center;
  gap: 9px;
  margin-top: 12px;
}

.book-item-actions button {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 36px;
  min-height: 36px;
  padding: 7px;
  border: 0;
  border-radius: 10px;
  background: #f0eee7;
  color: #514b3c;
  cursor: pointer;
}

/* BOOK DETAILS */

.book-detail-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  overflow-y: auto;
  background: #171717a8;
}

.book-detail-card {
  position: relative;
  width: 100%;
  max-width: 480px;
  max-height: 90vh;
  overflow-y: auto;
  padding: 22px;
  border-radius: 22px;
  background: #faf9f6;
  box-shadow: 0 15px 50px #00000030;
}

.book-detail-close {
  position: absolute;
  top: 12px;
  right: 12px;
  width: 38px;
  height: 38px;
  border: 0;
  border-radius: 50%;
  background: #eae5d9;
  cursor: pointer;
}

.book-detail-cover {
  display: block;
  width: 150px;
  max-height: 210px;
  margin: 10px auto 20px;
  object-fit: contain;
  border-radius: 10px;
}

.book-detail-info {
  line-height: 1.7;
  overflow-wrap: anywhere;
}

/* MOBILE */

@media (max-width: 420px) {
  .dashboard-page {
    padding: 14px;
  }

  .dashboard-welcome {
    font-size: 22px;
  }

  .book-item-cover {
    height: 145px;
  }

  .dashboard-summary {
    gap: 9px;
  }

  .summary-card {
    padding: 14px;
  }
}

@media (min-width: 650px) {
  .dashboard-summary {
    grid-template-columns: repeat(4, 1fr);
  }

  .dashboard-book-list,
  .book-list {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
    }
