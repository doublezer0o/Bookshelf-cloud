import { useCallback, useEffect, useState } from 'react';
import { supabase } from './lib/supabase';

const panel = {
  position: 'fixed', right: 12, top: 64, zIndex: 10000,
  width: 'min(390px, calc(100vw - 24px))', maxHeight: 'calc(100dvh - 84px)',
  overflowY: 'auto', background: '#fff', color: '#202124',
  border: '1px solid #e7e7eb', borderRadius: 18, padding: 16,
  boxShadow: '0 12px 40px rgba(0,0,0,.2)', fontFamily: 'inherit'
};
const field = { width: '100%', boxSizing: 'border-box', padding: '11px 12px', border: '1px solid #ddd', borderRadius: 10, marginTop: 6, font: 'inherit', background: '#fff', color: '#222' };
const action = { border: 0, borderRadius: 20, padding: '9px 14px', background: '#252525', color: '#fff', fontWeight: 600, cursor: 'pointer' };
const muted = { fontSize: 12, color: '#777', marginTop: 4 };
const card = { padding: 12, border: '1px solid #ececf0', borderRadius: 12, marginTop: 10 };

export default function AdminCenter({ user }) {
  const [role, setRole] = useState('user');
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('notifications');
  const [items, setItems] = useState([]);
  const [books, setBooks] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [version, setVersion] = useState('');
  const [bookTitle, setBookTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [description, setDescription] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const isAdmin = role === 'admin' || role === 'super_admin';
  const isSuper = role === 'super_admin';

  const load = useCallback(async () => {
    if (!supabase || !user?.id) return;
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
    const currentRole = profile?.role || 'user';
    setRole(currentRole);
    const { data: notificationRows, error: notificationError } = await supabase
      .from('notifications').select('*').eq('is_published', true)
      .or('expires_at.is.null,expires_at.gt.' + new Date().toISOString())
      .order('created_at', { ascending: false });
    if (!notificationError) setItems(notificationRows || []);
    const { data: bookRows, error: bookError } = await supabase
      .from('suggested_books').select('*').eq('is_published', true)
      .order('created_at', { ascending: false });
    if (!bookError) setBooks(bookRows || []);
    if (currentRole === 'super_admin') {
      const { data: people } = await supabase.from('profiles').select('id,email,role').order('created_at', { ascending: false });
      setProfiles(people || []);
    }
  }, [user?.id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const handleOpenNotifications = (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type !== 'BOOKSHELF_OPEN_NOTIFICATIONS') return;
      setOpen(true);
      load();
    };
    window.addEventListener('message', handleOpenNotifications);
    return () => window.removeEventListener('message', handleOpenNotifications);
  }, [load]);

  const publishNotification = async (event) => {
    event.preventDefault();
    if (!title.trim()) return;
    setBusy(true); setNotice('');
    const isUpdate = tab === 'updates';
    const payload = {
      kind: isUpdate ? 'app_update' : 'announcement',
      title: title.trim(), body: body.trim(), image_url: imageUrl.trim() || null,
      is_published: true, created_by: user.id,
      expires_at: isUpdate ? null : new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
      min_app_version: isUpdate ? (version.trim() || null) : null
    };
    const { error } = await supabase.from('notifications').insert(payload);
    setBusy(false);
    if (error) { setNotice(error.message); return; }
    setTitle(''); setBody(''); setImageUrl(''); setVersion('');
    setNotice('প্রকাশ করা হয়েছে।'); await load();
  };

  const addBook = async (event) => {
    event.preventDefault();
    if (!bookTitle.trim()) return;
    setBusy(true); setNotice('');
    const { error } = await supabase.from('suggested_books').insert({
      title: bookTitle.trim(), author: author.trim() || null,
      description: description.trim() || null, cover_url: coverUrl.trim() || null,
      is_published: true
    });
    setBusy(false);
    if (error) { setNotice(error.message); return; }
    setBookTitle(''); setAuthor(''); setDescription(''); setCoverUrl('');
    setNotice('বইয়ের সাজেশন প্রকাশ করা হয়েছে।'); await load();
  };

  const uploadImage = async (event, setter) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setNotice('শুধু JPG, PNG বা WEBP ছবি আপলোড করা যাবে।'); event.target.value = ''; return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setNotice('ছবির সাইজ ৫ MB-এর মধ্যে হতে হবে।'); event.target.value = ''; return;
    }
    setBusy(true); setNotice('ছবি আপলোড হচ্ছে...');
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-');
    const path = user.id + '/' + Date.now() + '-' + safeName;
    const { error } = await supabase.storage.from('notification-media').upload(path, file, { contentType: file.type, upsert: false });
    if (error) { setNotice(error.message); setBusy(false); event.target.value = ''; return; }
    const { data } = supabase.storage.from('notification-media').getPublicUrl(path);
    setter(data.publicUrl); setNotice('ছবি আপলোড হয়েছে।'); setBusy(false); event.target.value = '';
  };
  const removeNotification = async (id) => {
    if (!window.confirm('এই নোটিফিকেশনটি মুছে ফেলবেন?')) return;
    const { error } = await supabase.from('notifications').delete().eq('id', id);
    if (error) setNotice(error.message); else await load();
  };

  const removeBook = async (id) => {
    if (!window.confirm('এই বইয়ের সাজেশনটি মুছে ফেলবেন?')) return;
    const { error } = await supabase.from('suggested_books').delete().eq('id', id);
    if (error) setNotice(error.message); else await load();
  };

  const changeAdmin = async (person, makeAdmin) => {
    const { error } = await supabase.rpc('set_admin_role', { target_user_id: person.id, make_admin: makeAdmin });
    if (error) { setNotice(error.message); return; }
    setNotice(makeAdmin ? 'Admin করা হয়েছে।' : 'Admin ক্ষমতা বাতিল করা হয়েছে।');
    await load();
  };

  return (
    <>
      {open && <section style={panel}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <strong style={{ fontSize: 17 }}>নোটিফিকেশন সেন্টার</strong>
          <button type="button" onClick={() => setOpen(false)} style={{ ...action, padding: '6px 11px' }}>✕</button>
        </div>
        {isAdmin && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
          <button style={{ ...action, background: tab === 'notifications' ? '#252525' : '#777' }} onClick={() => setTab('notifications')}>নোটিশ</button>
          <button style={{ ...action, background: tab === 'books' ? '#252525' : '#777' }} onClick={() => setTab('books')}>বই সাজেশন</button>
          <button style={{ ...action, background: tab === 'updates' ? '#252525' : '#777' }} onClick={() => setTab('updates')}>অ্যাপ আপডেট</button>
          {isSuper && <button style={{ ...action, background: tab === 'admins' ? '#252525' : '#777' }} onClick={() => setTab('admins')}>Admin নিয়ন্ত্রণ</button>}
        </div>}
        {notice && <p style={{ fontSize: 13, color: '#236b3a', margin: '10px 0' }}>{notice}</p>}

        {isAdmin && (tab === 'notifications' || tab === 'updates') && <form onSubmit={publishNotification} style={{ marginTop: 12 }}>
          <strong>{tab === 'updates' ? 'নতুন অ্যাপ আপডেট ঘোষণা' : 'নতুন নোটিফিকেশন'}</strong>
          <input style={field} value={title} onChange={e => setTitle(e.target.value)} placeholder="শিরোনাম" required />
          <textarea style={{ ...field, minHeight: 78, resize: 'vertical' }} value={body} onChange={e => setBody(e.target.value)} placeholder="বিস্তারিত লিখুন" />
          <input style={field} value={imageUrl} onChange={e => setImageUrl(e.target.value)} placeholder="ছবির লিংক (ঐচ্ছিক)" />
          <label style={{ ...muted, display: "block", marginTop: 8 }}>অথবা ছবি আপলোড করুন<input style={field} type="file" accept="image/jpeg,image/png,image/webp" onChange={e => uploadImage(e, setImageUrl)} /></label>
          {tab === 'updates' && <input style={field} value={version} onChange={e => setVersion(e.target.value)} placeholder="নতুন ভার্সন (যেমন 1.2.0)" />}
          <button disabled={busy} style={{ ...action, marginTop: 10, opacity: busy ? .6 : 1 }}>{busy ? 'প্রকাশ হচ্ছে...' : 'সবার কাছে প্রকাশ করুন'}</button>
          {tab === 'notifications' && <p style={muted}>সাধারণ নোটিফিকেশন ৩ দিন পর তালিকা থেকে নিজে থেকেই বাদ যাবে।</p>}
        </form>}

        {isAdmin && tab === 'books' && <form onSubmit={addBook} style={{ marginTop: 12 }}>
          <strong>বইয়ের সাজেশন প্রকাশ</strong>
          <input style={field} value={bookTitle} onChange={e => setBookTitle(e.target.value)} placeholder="বইয়ের নাম" required />
          <input style={field} value={author} onChange={e => setAuthor(e.target.value)} placeholder="লেখক" />
          <textarea style={{ ...field, minHeight: 65 }} value={description} onChange={e => setDescription(e.target.value)} placeholder="বই সম্পর্কে কিছু কথা" />
          <input style={field} value={coverUrl} onChange={e => setCoverUrl(e.target.value)} placeholder="প্রচ্ছদের ছবির লিংক" />
          <label style={{ ...muted, display: "block", marginTop: 8 }}>অথবা বইয়ের প্রচ্ছদ আপলোড করুন<input style={field} type="file" accept="image/jpeg,image/png,image/webp" onChange={e => uploadImage(e, setCoverUrl)} /></label>
          <button disabled={busy} style={{ ...action, marginTop: 10 }}>{busy ? 'প্রকাশ হচ্ছে...' : 'সাজেশন প্রকাশ করুন'}</button>
        </form>}

        {isSuper && tab === 'admins' && <div style={{ marginTop: 12 }}>
          <strong>Admin নিয়ন্ত্রণ</strong>
          <p style={muted}>শুধু Super Admin এখান থেকে Admin নিয়োগ বা বাতিল করতে পারবে।</p>
          {profiles.filter(p => p.id !== user.id && p.role !== 'super_admin').map(person => <div key={person.id} style={{ ...card, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ minWidth: 0 }}><div style={{ fontSize: 13, overflowWrap: 'anywhere' }}>{person.email || 'ইমেইল নেই'}</div><div style={muted}>{person.role === 'admin' ? 'Admin' : 'সাধারণ ব্যবহারকারী'}</div></div>
            <button type="button" style={{ ...action, whiteSpace: 'nowrap', background: person.role === 'admin' ? '#a33' : '#276b45' }} onClick={() => changeAdmin(person, person.role !== 'admin')}>{person.role === 'admin' ? 'বাতিল' : 'Admin করুন'}</button>
          </div>)}
        </div>}

        <div style={{ marginTop: 16 }}>
          <strong>{isAdmin && tab === 'books' ? 'প্রকাশিত বইয়ের সাজেশন' : 'প্রকাশিত নোটিফিকেশন'}</strong>
          {isAdmin && tab === 'books' ? books.map(book => <article key={book.id} style={card}>
            <strong>{book.title}</strong>{book.author && <div style={muted}>লেখক: {book.author}</div>}
            {book.description && <p style={{ fontSize: 13 }}>{book.description}</p>}
            {book.cover_url && <img src={book.cover_url} alt="" style={{ width: 68, height: 90, objectFit: 'cover', borderRadius: 8 }} />}
            {isAdmin && <div><button style={{ ...action, background: '#a33', marginTop: 8 }} onClick={() => removeBook(book.id)}>মুছুন</button></div>}
          </article>) : items.map(item => <article key={item.id} style={card}>
            <strong>{item.title}</strong>
            {item.kind === 'app_update' && <span style={{ ...muted, display: 'block' }}>অ্যাপ আপডেট {item.min_app_version ? '• v' + item.min_app_version : ''}</span>}
            {item.body && <p style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>{item.body}</p>}
            {item.image_url && <img src={item.image_url} alt="" style={{ width: '100%', maxHeight: 150, objectFit: 'cover', borderRadius: 9 }} />}
            <div style={muted}>{new Date(item.created_at).toLocaleString('bn-BD')}</div>
            {isAdmin && <button style={{ ...action, background: '#a33', marginTop: 8 }} onClick={() => removeNotification(item.id)}>মুছুন</button>}
          </article>)}
          {((isAdmin && tab === 'books') ? books.length : items.length) === 0 && <p style={muted}>এখনো কিছু প্রকাশ করা হয়নি।</p>}
        </div>
      </section>}
    </>
  );
}
