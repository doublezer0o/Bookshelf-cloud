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
  LogOut
} from 'lucide-react';

const menuItems = [
  { name: 'আমার সব বই', icon: BookOpen, count: '০' },
  { name: 'বর্তমানে পড়ছি', icon: BookMarked, count: '০' },
  { name: 'পড়া শেষ', icon: CheckCircle, count: '০' },
  { name: 'পড়া বাকি', icon: Clock, count: '০' },
  { name: 'ধার দেওয়া বই', icon: Handshake, count: '০' },
  { name: 'গুরুত্বপূর্ণ সংগ্রহ', icon: Star, count: '০' },
  { name: 'রিমাইন্ডার', icon: Bell, count: '০' }
];

export default function Dashboard({ user, onLogout }) {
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
          <strong>০</strong>
          <span>মোট বই</span>
        </div>

        <div className="summary-card">
          <BookMarked size={23} />
          <strong>০</strong>
          <span>পড়ছি</span>
        </div>

        <div className="summary-card">
          <CheckCircle size={23} />
          <strong>০</strong>
          <span>পড়া শেষ</span>
        </div>
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <h2>আমার লাইব্রেরি</h2>
          <button className="dashboard-add-button">
            <Plus size={18} />
            নতুন বই
          </button>
        </div>

        <div className="dashboard-menu">
          {menuItems.map((item) => {
            const Icon = item.icon;

            return (
              <button className="dashboard-menu-item" key={item.name}>
                <span className="menu-icon">
                  <Icon size={21} />
                </span>

                <span className="menu-name">{item.name}</span>
                <span className="menu-count">{item.count}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="dashboard-empty">
        <BookOpen size={42} />
        <h3>আপনার বইয়ের সংগ্রহ এখনো খালি</h3>
        <p>প্রথম বইটি যোগ করে আপনার ডিজিটাল লাইব্রেরি শুরু করুন।</p>
      </section>

      <footer className="dashboard-footer">
        <button><Settings size={19} /> সেটিংস</button>
        <button><Search size={19} /> বই খুঁজুন</button>
      </footer>
    </main>
  );
}
