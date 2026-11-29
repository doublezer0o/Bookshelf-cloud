import { useEffect, useState } from 'react';
import {
  BookOpen,
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  LogOut,
  Library,
  BookCheck,
  BookMarked,
  BookCopy,
  HandHelping,
  RefreshCw,
  ChevronRight
} from 'lucide-react';

import { supabase } from './lib/supabase';

const emptyForm = {
  title: '',
  author: '',
  publisher: '',
  isbn: '',
  cover_url: '',
  description: '',
  category: '',
  total_pages: '',
  current_page: '0',
  status: 'unread',
  lent_to: '',
  lent_at: '',
  due_date: '',
  notes: ''
};

const menuItems = [
  { id: 'all', label: 'সকল বই', icon: Library },
  { id: 'reading', label: 'বর্তমানে পড়ছি', icon: BookOpen },
  { id: 'completed', label: 'পড়া শেষ', icon: BookCheck },
  { id: 'unread', label: 'পড়া বাকি', icon: BookMarked },
  { id: 'lent', label: 'ধার দেওয়া', icon: HandHelping }
];

export default function Dashboard({ user, onLogout }) {
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [activeFilter, setActiveFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const [selectedBook, setSelectedBook] = useState(null);

  useEffect(() => {
    if (user?.id) {
      loadBooks();
    }
  }, [user?.id]);

  async function loadBooks() {
    setLoading(true);
    setError('');

    const { data, error } = await supabase
      .from('user_books')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      setError('বই লোড করা যায়নি: ' + error.message);
      setBooks([]);
    } else {
      setBooks(data || []);
    }

    setLoading(false);
  }

  function openNewForm() {
    setEditingId(null);
    setForm({ ...emptyForm });
    setMessage('');
    setShowForm(true);
    setSelectedBook(null);
  }

  function openEditForm(book) {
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
      current_page: book.current_page ?? '0',
      status: book.status || 'unread',
      lent_to: book.lent_to || '',
      lent_at: book.lent_at ? book.lent_at.slice(0, 10) : '',
      due_date: book.due_date || '',
      notes: book.notes || ''
    });

    setMessage('');
    setSelectedBook(null);
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm({ ...emptyForm });
  }

  function updateField(name, value) {
    setForm(previous => ({
      ...previous,
      [name]: value
    }));
  }

  async function saveBook(event) {
    event.preventDefault();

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

    if (totalPages !== null && (!Number.isInteger(totalPages) || totalPages < 1)) {
      setMessage('মোট পৃষ্ঠার সংখ্যা সঠিকভাবে লিখুন।');
      return;
    }

    if (!Number.isInteger(currentPage) || currentPage < 0) {
      setMessage('বর্তমান পৃষ্ঠার সংখ্যা সঠিকভাবে লিখুন।');
      return;
    }

    if (totalPages !== null && currentPage > totalPages) {
      setMessage('বর্তমান পৃষ্ঠা মোট পৃষ্ঠার চেয়ে বেশি হতে পারবে না।');
      return;
    }

    if (form.status === 'lent' && !form.lent_to.trim()) {
      setMessage('কাকে বই ধার দিয়েছেন তার নাম লিখুন।');
      return;
    }

    setSaving(true);
    setMessage('');
    setError('');

    const payload = {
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
      lent_to: form.status === 'lent' ? form.lent_to.trim() : null,
      lent_at: form.status === 'lent' && form.lent_at
        ? form.lent_at
        : null,
      due_date: form.status === 'lent' && form.due_date
        ? form.due_date
        : null,
      notes: form.notes.trim() || null,
      updated_at: new Date().toISOString()
    };

    let result;

    if (editingId) {
      result = await supabase
        .from('user_books')
        .update(payload)
        .eq('id', editingId)
        .eq('user_id', user.id);
    } else {
      result = await supabase
        .from('user_books')
        .insert({
          ...payload,
          user_id: user.id
        });
    }

    if (result.error) {
      setMessage('সংরক্ষণ করা যায়নি: ' + result.error.message);
      setSaving(false);
      return;
    }

    const wasEditing = Boolean(editingId);

    closeForm();
    await loadBooks();

    setMessage(
      wasEditing
        ? 'বইয়ের তথ্য সফলভাবে পরিবর্তন হয়েছে।'
        : 'নতুন বই সফলভাবে যোগ হয়েছে।'
    );

    setSaving(false);
  }

  async function deleteBook(book) {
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
      setError('বই মুছতে সমস্যা হয়েছে: ' + error.message);
      return;
    }

    setSelectedBook(null);
    setMessage('বইটি মুছে ফেলা হয়েছে।');
    await loadBooks();
  }

  const totalCount = books.length;

  const readingCount = books.filter(
    book => book.status === 'reading'
  ).length;

  const completedCount = books.filter(
    book => book.status === 'completed'
  ).length;

  const unreadCount = books.filter(
    book => book.status !== 'completed' &&
      book.status !== 'lent'
  ).length;

  const lentCount = books.filter(
    book => book.status === 'lent'
  ).length;

  const filteredBooks = books.filter(book => {
    const matchesFilter =
      activeFilter === 'all' ||
      (activeFilter === 'unread'
        ? book.status !== 'completed' && book.status !== 'lent'
        : book.status === activeFilter);

    const searchText = search.trim().toLowerCase();

    const matchesSearch =
      !searchText ||
      (book.title || '').toLowerCase().includes(searchText) ||
      (book.author || '').toLowerCase().includes(searchText) ||
      (book.category || '').toLowerCase().includes(searchText);

    return matchesFilter && matchesSearch;
  });

  function getStatusLabel(status) {
    const labels = {
      unread: 'পড়া বাকি',
      reading: 'পড়ছি',
      completed: 'পড়া শেষ',
      lent: 'ধার দেওয়া'
    };

    return labels[status] || 'পড়া বাকি';
  }

  return (
    <main className="dashboard-page">

      <header className="dashboard-header">
        <div className="dashboard-brand">
          <div className="dashboard-brand-icon">
            <BookOpen size={25} />
          </div>
          <span>Bookshelf</span>
        </div>

        <button
          className="dashboard-icon-button"
          onClick={onLogout}
          title="Logout"
        >
          <LogOut size={19} />
        </button>
      </header>

      <section className="dashboard-welcome">
        <div>স্বাগতম!</div>
        <p>
          {user?.user_metadata?.display_name ||
            user?.email ||
            'আপনার বইয়ের সংগ্রহে'}
        </p>
      </section>

      <section className="dashboard-summary">

        <div className="summary-card">
          <Library size={21} />
          <div>মোট বই</div>
          <strong>{totalCount}</strong>
        </div>

        <div className="summary-card">
          <BookOpen size={21} />
          <div>পড়ছি</div>
          <strong>{readingCount}</strong>
        </div>

        <div className="summary-card">
          <BookCheck size={21} />
          <div>পড়া শেষ</div>
          <strong>{completedCount}</strong>
        </div>

        <div className="summary-card">
          <BookCopy size={21} />
          <div>পড়া বাকি</div>
          <strong>{unreadCount}</strong>
        </div>

      </section>

      <section className="dashboard-section">

        <div className="section-heading">
          <span>আমার বইয়ের সংগ্রহ</span>

          <button
            className="dashboard-add-button"
            onClick={openNewForm}
          >
            <Plus size={18} />
            নতুন বই
          </button>
        </div>

        {message && (
          <div className="book-message">
            {message}
          </div>
        )}

        {error && (
          <div className="book-message">
            {error}
          </div>
        )}

        <div className="dashboard-menu">
          {menuItems.map(item => {
            const Icon = item.icon;

            let count = totalCount;

            if (item.id === 'reading') count = readingCount;
            if (item.id === 'completed') count = completedCount;
            if (item.id === 'unread') count = unreadCount;
            if (item.id === 'lent') count = lentCount;

            return (
              <button
                key={item.id}
                className={`dashboard-menu-item ${
                  activeFilter === item.id ? 'active' : ''
                }`}
                onClick={() => setActiveFilter(item.id)}
              >
                <span className="menu-icon">
                  <Icon size={17} />
                </span>

                <span className="menu-name">
                  {item.label}
                </span>

                <span className="menu-count">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="book-search">
          <Search size={18} />

          <input
            type="search"
            placeholder="বইয়ের নাম বা লেখক খুঁজুন..."
            value={search}
            onChange={event => setSearch(event.target.value)}
          />
        </div>

        {loading ? (
          <div className="dashboard-empty">
            <RefreshCw size={25} />
            <p>বই লোড হচ্ছে...</p>
          </div>
        ) : filteredBooks.length === 0 ? (
          <div className="dashboard-empty">
            <BookOpen size={35} />
            <p>
              {search
                ? 'কোনো বই পাওয়া যায়নি।'
                : 'এখানে এখনো কোনো বই নেই।'}
            </p>
            {!search && (
              <button
                className="dashboard-add-button"
                onClick={openNewForm}
              >
                <Plus size={17} />
                প্রথম বই যোগ করুন
              </button>
            )}
          </div>
        ) : (
          <div className="dashboard-book-list">
            {filteredBooks.map(book => (
              <article className="book-item" key={book.id}>

                <div
                  className="book-item-main"
                  onClick={() => setSelectedBook(book)}
                >
                  {book.cover_url ? (
                    <img
                      className="book-item-cover"
                      src={book.cover_url}
                      alt={book.title}
                      onError={event => {
                        event.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : (
                    <div className="book-item-cover book-no-cover">
                      <BookOpen size={42} />
                    </div>
                  )}

                  <h3>{book.title}</h3>

                  <p>{book.author || 'লেখকের নাম নেই'}</p>

                  <span className="book-status">
                    {getStatusLabel(book.status)}
                  </span>
                </div>

                <div className="book-item-actions">

                  <button
                    onClick={() => openEditForm(book)}
                    title="Edit"
                    aria-label="Edit"
                  >
                    <Pencil size={17} />
                  </button>

                  <button
                    onClick={() => deleteBook(book)}
                    title="Delete"
                    aria-label="Delete"
                  >
                    <Trash2 size={17} />
                  </button>

                  <button
                    onClick={() => setSelectedBook(book)}
                    title="Details"
                    aria-label="Details"
                  >
                    <ChevronRight size={18} />
                  </button>

                </div>
              </article>
            ))}
          </div>
        )}

      </section>

      <footer className="dashboard-footer">
        Bookshelf — Your Personal Digital Library
      </footer>

      {showForm && (
        <div className="book-detail-overlay">

          <form
            className="book-form book-detail-card"
            onSubmit={saveBook}
          >

            <button
              type="button"
              className="book-detail-close"
              onClick={closeForm}
              aria-label="Close"
            >
              <X size={20} />
            </button>

            <h2 className="book-form-heading">
              {editingId ? 'বইয়ের তথ্য পরিবর্তন' : 'নতুন বই যোগ করুন'}
            </h2>

            {message && (
              <div className="book-message">{message}</div>
            )}

            <label>বইয়ের নাম *</label>
            <input
              value={form.title}
              onChange={event => updateField('title', event.target.value)}
              placeholder="বইয়ের নাম"
              required
            />

            <label>লেখক</label>
            <input
              value={form.author}
              onChange={event => updateField('author', event.target.value)}
              placeholder="লেখকের নাম"
            />

            <label>প্রকাশক</label>
            <input
              value={form.publisher}
              onChange={event => updateField('publisher', event.target.value)}
              placeholder="প্রকাশকের নাম"
            />

            <label>ISBN</label>
            <input
              value={form.isbn}
              onChange={event => updateField('isbn', event.target.value)}
              placeholder="ISBN"
            />

            <label>বইয়ের কভার ছবির URL</label>
            <input
              type="url"
              value={form.cover_url}
              onChange={event => updateField('cover_url', event.target.value)}
              placeholder="https://example.com/book.jpg"
            />

            {form.cover_url && (
              <img
                className="book-cover-preview"
                src={form.cover_url}
                alt="Book cover preview"
              />
            )}

            <label>বিভাগ</label>
            <input
              value={form.category}
              onChange={event => updateField('category', event.target.value)}
              placeholder="যেমন: উপন্যাস, ইতিহাস"
            />

            <label>বইয়ের বিবরণ</label>
            <textarea
              value={form.description}
              onChange={event => updateField('description', event.target.value)}
              placeholder="বই সম্পর্কে কিছু লিখুন"
            />

            <label>মোট পৃষ্ঠা</label>
            <input
              type="number"
              min="1"
              value={form.total_pages}
              onChange={event => updateField('total_pages', event.target.value)}
              placeholder="মোট পৃষ্ঠা সংখ্যা"
            />

            <label>বর্তমান পৃষ্ঠা</label>
            <input
              type="number"
              min="0"
              value={form.current_page}
              onChange={event => updateField('current_page', event.target.value)}
              placeholder="কত পৃষ্ঠা পড়েছেন"
            />

            <label>বইয়ের অবস্থা</label>
            <select
              value={form.status}
              onChange={event => updateField('status', event.target.value)}
            >
              <option value="unread">পড়া বাকি</option>
              <option value="reading">বর্তমানে পড়ছি</option>
              <option value="completed">পড়া শেষ</option>
              <option value="lent">ধার দেওয়া</option>
            </select>

            {form.status === 'lent' && (
              <>
                <label>কাকে ধার দিয়েছেন?</label>
                <input
                  value={form.lent_to}
                  onChange={event => updateField('lent_to', event.target.value)}
                  placeholder="ব্যক্তির নাম"
                />

                <label>ধার দেওয়ার তারিখ</label>
                <input
                  type="date"
                  value={form.lent_at}
                  onChange={event => updateField('lent_at', event.target.value)}
                />

                <label>ফেরত পাওয়ার তারিখ</label>
                <input
                  type="date"
                  value={form.due_date}
                  onChange={event => updateField('due_date', event.target.value)}
                />
              </>
            )}

            <label>ব্যক্তিগত নোট</label>
            <textarea
              value={form.notes}
              onChange={event => updateField('notes', event.target.value)}
              placeholder="নিজের জন্য কিছু লিখুন"
            />

            {message && (
              <div className="book-message">{message}</div>
            )}

            <button
              type="submit"
              className="dashboard-add-button"
              disabled={saving}
            >
              {saving
                ? 'সংরক্ষণ হচ্ছে...'
                : editingId
                  ? 'পরিবর্তন সংরক্ষণ করুন'
                  : 'বই যোগ করুন'}
            </button>

            <button
              type="button"
              className="dashboard-add-button"
              onClick={closeForm}
              disabled={saving}
            >
              বাতিল
            </button>

          </form>
        </div>
      )}

      {selectedBook && (
        <div
          className="book-detail-overlay"
          onClick={() => setSelectedBook(null)}
        >
          <div
            className="book-detail-card"
            onClick={event => event.stopPropagation()}
          >

            <button
              className="book-detail-close"
              onClick={() => setSelectedBook(null)}
              aria-label="Close"
            >
              <X size={20} />
            </button>

            {selectedBook.cover_url && (
              <img
                className="book-detail-cover"
                src={selectedBook.cover_url}
                alt={selectedBook.title}
              />
            )}

            <div className="book-detail-info">

              <h2>{selectedBook.title}</h2>

              <p><strong>লেখক:</strong> {selectedBook.author || 'উল্লেখ নেই'}</p>
              <p><strong>প্রকাশক:</strong> {selectedBook.publisher || 'উল্লেখ নেই'}</p>
              <p><strong>ISBN:</strong> {selectedBook.isbn || 'উল্লেখ নেই'}</p>
              <p><strong>বিভাগ:</strong> {selectedBook.category || 'উল্লেখ নেই'}</p>
              <p><strong>অবস্থা:</strong> {getStatusLabel(selectedBook.status)}</p>

              <p>
                <strong>পৃষ্ঠা:</strong>{' '}
                {selectedBook.current_page || 0}
                {' / '}
                {selectedBook.total_pages || 'উল্লেখ নেই'}
              </p>

              {selectedBook.status === 'lent' && (
                <>
                  <p><strong>যার কাছে:</strong> {selectedBook.lent_to || 'উল্লেখ নেই'}</p>
                  <p><strong>ফেরতের তারিখ:</strong> {selectedBook.due_date || 'উল্লেখ নেই'}</p>
                </>
              )}

              {selectedBook.description && (
                <p><strong>বিবরণ:</strong> {selectedBook.description}</p>
              )}

              {selectedBook.notes && (
                <p><strong>ব্যক্তিগত নোট:</strong> {selectedBook.notes}</p>
              )}

            </div>

            <div className="book-item-actions">

              <button
                onClick={() => openEditForm(selectedBook)}
                title="Edit"
              >
                <Pencil size={18} />
                Edit
              </button>

              <button
                onClick={() => deleteBook(selectedBook)}
                title="Delete"
              >
                <Trash2 size={18} />
                Delete
              </button>

            </div>

          </div>
        </div>
      )}

    </main>
  );
                        }
