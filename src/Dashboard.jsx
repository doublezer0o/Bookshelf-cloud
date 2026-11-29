
import { useEffect, useRef, useState } from 'react';
import { supabase } from './lib/supabase';

export default function Dashboard({ user, onLogout }) {
  const frameRef = useRef(null);
  const cloudReady = useRef(false);
  const started = useRef(false);
  const saveQueue = useRef(Promise.resolve());

  const [status, setStatus] = useState('সংযোগ হচ্ছে...');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user?.id || !supabase) {
      setError('Supabase সংযোগ পাওয়া যায়নি।');
      return;
    }

    cloudReady.current = false;
    started.current = false;

    const sendToBookshelf = (type, data) => {
      frameRef.current?.contentWindow?.postMessage(
        { type, data },
        window.location.origin
      );
    };

    const handleMessage = async (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== frameRef.current?.contentWindow) return;
      if (!event.data || typeof event.data !== 'object') return;

      if (event.data.type === 'BOOKSHELF_READY') {
        if (started.current) return;
        started.current = true;

        setStatus('ক্লাউড থেকে তথ্য আনা হচ্ছে...');
        setError('');

        try {
          const { data: cloudData, error: readError } =
            await supabase
              .from('bookshelf_app_data')
              .select('data')
              .eq('user_id', user.id)
              .maybeSingle();

          if (readError) throw readError;

          if (cloudData?.data) {
            sendToBookshelf('BOOKSHELF_LOAD', cloudData.data);
          } else {
            const localData = event.data.data || {};

            const { error: saveError } = await supabase
              .from('bookshelf_app_data')
              .upsert({
                user_id: user.id,
                data: localData,
                updated_at: new Date().toISOString()
              });

            if (saveError) throw saveError;

            sendToBookshelf('BOOKSHELF_LOAD', localData);
          }

          cloudReady.current = true;
          setStatus('Cloud Sync চালু আছে');
        } catch (err) {
          setError(err.message || 'ক্লাউড সংযোগে সমস্যা হয়েছে।');
          setStatus('Sync ব্যর্থ');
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

            setStatus('Cloud Sync চালু আছে');
            setError('');
          })
          .catch((err) => {
            setStatus('Sync ব্যর্থ');
            setError(err.message || 'তথ্য সংরক্ষণ করা যায়নি।');
          });
      }
    };

    window.addEventListener('message', handleMessage);

    return () => {
      window.removeEventListener('message', handleMessage);
      cloudReady.current = false;
      started.current = false;
    };
  }, [user?.id]);

  return (
    <div style={{
      width: '100%',
      height: '100dvh',
      display: 'flex',
      flexDirection: 'column',
      background: '#f5f5f8'
    }}>
      <div style={{
        minHeight: '38px',
        padding: '6px 12px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        fontSize: '12px',
        background: '#171717',
        color: 'white'
      }}>
        <span>
          {status}
          {error ? ' — ' + error : ''}
        </span>

        <button
          onClick={onLogout}
          style={{
            border: '1px solid #777',
            borderRadius: '6px',
            padding: '5px 9px',
            background: 'transparent',
            color: 'white'
          }}
        >
          Logout
        </button>
      </div>

      <iframe
        ref={frameRef}
        title="Bookshelf"
        src="/bookshelf.html"
        style={{
          width: '100%',
          flex: 1,
          border: 'none',
          display: 'block'
        }}
      />
    </div>
  );
}
