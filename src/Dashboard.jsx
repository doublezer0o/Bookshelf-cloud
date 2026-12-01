import { useEffect, useRef } from 'react';
import { supabase } from './lib/supabase';
import AdminCenter from './AdminCenter.jsx';

export default function Dashboard({ user, onLogout, onLogin }) {
  const frameRef = useRef(null);
  const cloudReady = useRef(false);
  const started = useRef(false);
  const saveQueue = useRef(Promise.resolve());

  useEffect(() => {
    const handleGuestMessage = (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== frameRef.current?.contentWindow) return;
      if (event.data?.type === 'BOOKSHELF_READY') {
        frameRef.current?.contentWindow?.postMessage(
          { type: 'BOOKSHELF_GUEST_MODE', data: { guest: !user } },
          window.location.origin
        );
      }
      if (event.data?.type === 'BOOKSHELF_LOGIN') onLogin?.();
    };
    window.addEventListener('message', handleGuestMessage);
    return () => window.removeEventListener('message', handleGuestMessage);
  }, [user?.id, onLogin]);

  useEffect(() => {
    if (!user?.id || !supabase) return;

    cloudReady.current = false;
    started.current = false;

    const sendToBookshelf = (type, data) => {
      frameRef.current?.contentWindow?.postMessage(
        { type, data },
        window.location.origin
      );
    };

    const accountName =
      user.user_metadata?.display_name ||
      user.user_metadata?.name ||
      user.user_metadata?.full_name ||
      '';

    const accountEmail = user.email || '';

    const handleMessage = async (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== frameRef.current?.contentWindow) return;
      if (!event.data || typeof event.data !== 'object') return;

      if (event.data.type === 'BOOKSHELF_READY') {
        if (started.current) return;
        started.current = true;

        try {
          const { data: cloudData, error: readError } =
            await supabase
              .from('bookshelf_app_data')
              .select('data')
              .eq('user_id', user.id)
              .maybeSingle();

          if (readError) throw readError;

          let initialData;

          if (cloudData?.data) {
            initialData = cloudData.data;
          } else {
            // Never import shared browser localStorage into a newly signed-in account.
            // A new account starts with its own empty cloud library.
            initialData = { books: [], wish: [], loans: [], packages: [] };

            const { error: saveError } = await supabase
              .from('bookshelf_app_data')
              .upsert({
                user_id: user.id,
                data: initialData,
                updated_at: new Date().toISOString()
              });

            if (saveError) throw saveError;
          }

          sendToBookshelf('BOOKSHELF_LOAD', initialData);

          cloudReady.current = true;

          const { data: profileRole } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', user.id)
            .maybeSingle();

          sendToBookshelf('BOOKSHELF_PROFILE', {
            name: accountName,
            email: accountEmail,
            role: profileRole?.role || 'user',
            createdAt: user.created_at || ''
          });

        } catch (err) {
          console.error('Bookshelf cloud error:', err);
        }
      }

      if (
        event.data.type === 'BOOKSHELF_SAVE' &&
        cloudReady.current
      ) {
        const updatedData = event.data.data;

        saveQueue.current = saveQueue.current
          .then(async () => {
            const { error: saveError } = await supabase
              .from('bookshelf_app_data')
              .upsert({
                user_id: user.id,
                data: updatedData,
                updated_at: new Date().toISOString()
              });

            if (saveError) throw saveError;
          })
          .catch((err) => {
            console.error('Bookshelf save error:', err);
          });
      }

      if (event.data.type === 'BOOKSHELF_ACCOUNT_UPDATE') {
        const profile = event.data.data || {};
        try {
          const emailChanged = !!profile.email && profile.email !== (user.email || '');
          const update = {
            data: {
              ...(user.user_metadata || {}),
              display_name: profile.name || '',
              full_name: profile.name || ''
            }
          };
          if (emailChanged) update.email = profile.email;
          const passwordChanged = typeof profile.password === 'string' && profile.password.length > 0;
          if (passwordChanged) {
            if (profile.password.length < 6) throw new Error('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
            update.password = profile.password;
          }
          const { data, error } = await supabase.auth.updateUser(update);
          if (error) throw error;
          sendToBookshelf('BOOKSHELF_ACCOUNT_UPDATE_RESULT', {
            success: true,
            email: data?.user?.email || user.email || '',
            pendingEmail: emailChanged && !!profile.email,
            passwordChanged
          });
        } catch (err) {
          sendToBookshelf('BOOKSHELF_ACCOUNT_UPDATE_RESULT', {
            success: false,
            message: err.message || 'প্রোফাইল আপডেট করা যায়নি।'
          });
        }
      }


      if (event.data.type === 'BOOKSHELF_LOGOUT') {
        onLogout?.();
      }
    };

    window.addEventListener('message', handleMessage);

    return () => {
      window.removeEventListener('message', handleMessage);
      cloudReady.current = false;
      started.current = false;
    };
  }, [user?.id, onLogout]);

  return (
    <div
      style={{
        width: '100%',
        height: '100dvh',
        background: '#f5f5f8'
      }}
    >
      {user?.id && <AdminCenter user={user} />}
      <iframe
        ref={frameRef}
        title="Bookshelf"
        src="/bookshelf.html"
        style={{
          width: '100%',
          height: '100%',
          border: 'none',
          display: 'block'
        }}
      />
    </div>
  );
}
