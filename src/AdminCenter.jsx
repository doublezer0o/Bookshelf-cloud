import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './lib/supabase';

const panel = { position:'fixed', inset:0, zIndex:10000, width:'100vw', height:'100dvh', maxHeight:'100dvh', overflowY:'auto', boxSizing:'border-box', background:'#fff', color:'#202124', border:0, borderRadius:0, padding:'max(18px, env(safe-area-inset-top)) 16px 24px', boxShadow:'none', fontFamily:'inherit' };
const field = { width:'100%', boxSizing:'border-box', padding:'11px 12px', border:'1px solid #ddd', borderRadius:10, marginTop:6, font:'inherit', background:'#fff', color:'#222' };
const action = { border:0, borderRadius:20, padding:'9px 14px', background:'#252525', color:'#fff', fontWeight:600, cursor:'pointer' };
const muted = { fontSize:12, color:'#777', marginTop:4 };
const card = { padding:12, border:'1px solid #ececf0', borderRadius:12, marginTop:10 };
const threeDaysAgo = () => new Date(Date.now() - 3 * 86400000).toISOString();

const normalizeBookTitle = value => String(value || '').normalize('NFKC').toLocaleLowerCase('bn-BD').replace(/\s+/g,' ').trim();

async function filterNotificationsForUser(rows, userId) {
  const list = Array.isArray(rows) ? rows : [];
  if (!userId) return list.filter(n => !n.body?.startsWith('BOOKSHELF_BOOK::') && !Array.isArray(n.target_user_ids));
  const targeted = list.filter(n => !Array.isArray(n.target_user_ids) || n.target_user_ids.includes(userId));
  const suggestions = targeted.filter(n => n.body?.startsWith('BOOKSHELF_BOOK::'));
  if (!suggestions.length) return targeted;
  const [shelfRes, cloudRes] = await Promise.all([
    supabase.from('user_books').select('title').eq('user_id', userId),
    supabase.from('bookshelf_app_data').select('data').eq('user_id', userId).maybeSingle()
  ]);
  if (shelfRes.error || cloudRes.error) {
    console.error('Could not verify bookshelf before showing book suggestions:', shelfRes.error || cloudRes.error);
    return targeted.filter(n => !n.body?.startsWith('BOOKSHELF_BOOK::'));
  }
  const owned = new Set((shelfRes.data || []).map(b => normalizeBookTitle(b.title)).filter(Boolean));
  const savedBooks = Array.isArray(cloudRes.data?.data?.books) ? cloudRes.data.data.books : [];
  savedBooks.forEach(b => { const title = normalizeBookTitle(b?.title); if (title) owned.add(title); });
  return targeted.filter(n => {
    if (!n.body?.startsWith('BOOKSHELF_BOOK::')) return true;
    try {
      const book = JSON.parse(n.body.slice('BOOKSHELF_BOOK::'.length));
      const title = normalizeBookTitle(book?.title);
      return !title || !owned.has(title);
    } catch { return false; }
  });
}

export default function AdminCenter({ user }) {
  const [role,setRole]=useState('user'), [mode,setMode]=useState(''), [adminPage,setAdminPage]=useState('menu'), [detail,setDetail]=useState(null);
  const [items,setItems]=useState([]), [books,setBooks]=useState([]), [profiles,setProfiles]=useState([]), [dismissed,setDismissed]=useState([]);
  const [title,setTitle]=useState(''), [body,setBody]=useState(''), [imageUrl,setImageUrl]=useState('');
  const [bookTitle,setBookTitle]=useState(''), [author,setAuthor]=useState(''), [description,setDescription]=useState(''), [coverUrl,setCoverUrl]=useState(''), [bookHeadline,setBookHeadline]=useState('');
  const [coverResults,setCoverResults]=useState([]), [coverStatus,setCoverStatus]=useState(''), [coverSearching,setCoverSearching]=useState(false), [profilesBusy,setProfilesBusy]=useState(false), [profilesLoaded,setProfilesLoaded]=useState(false), [adminSearch,setAdminSearch]=useState(''), [adminSearchResult,setAdminSearchResult]=useState(null), [adminSearchBusy,setAdminSearchBusy]=useState(false);
  const popupInFlight=useRef(new Set());
  const adminNavRef=useRef({mode:'',adminPage:'menu',detailId:null});
  const skipAdminNavRef=useRef(false);
  const frameReady=useRef(false);
  const [busy,setBusy]=useState(false), [notice,setNotice]=useState(''), [wishlistBusy,setWishlistBusy]=useState(false);
  const isAdmin=role==='admin'||role==='super_admin', isSuper=role==='super_admin';

  const sendFrame=(type,data)=>document.querySelector('iframe[title="Bookshelf"]')?.contentWindow?.postMessage({type,data},window.location.origin);
  const deliverPopup=async(n)=>{
    if(!n?.id||!frameReady.current||popupInFlight.current.has(n.id))return;
    popupInFlight.current.add(n.id);
    try{
      if(user?.id){
        const {error}=await supabase.from('notification_popup_views').insert({user_id:user.id,notification_id:n.id});
        if(error){if(error.code==='23505')return;console.error('Notification popup view error:',error);return;}
      }else{
        let seen=[];try{seen=JSON.parse(localStorage.getItem('bookshelf_guest_popup_seen_v1')||'[]');}catch(e){}
        if(seen.includes(n.id))return;
        seen=[...seen,n.id].slice(-1000);
        localStorage.setItem('bookshelf_guest_popup_seen_v1',JSON.stringify(seen));
      }
      if(n.image_url){const img=new Image();img.src=n.image_url;}
      sendFrame('BOOKSHELF_NEW_NOTIFICATION',n);
    }finally{popupInFlight.current.delete(n.id);}
  };

  const load=useCallback(async()=>{
    if(!supabase)return;
    const now=new Date().toISOString();
    const profileRes=user?.id?await supabase.from('profiles').select('role').eq('id',user.id).maybeSingle():{data:null};
    const rowsRes=await supabase.from('notifications').select('id,title,body,image_url,created_at,expires_at,target_user_ids').eq('is_published',true).eq('kind','announcement').or('expires_at.is.null,expires_at.gt.'+now).gte('created_at',threeDaysAgo()).order('created_at',{ascending:false}).limit(100);
    const dismissRes=user?.id?await supabase.from('user_notification_dismissals').select('notification_id').eq('user_id',user.id):{data:[]};
    const currentRole=profileRes.data?.role||'user';
    setRole(currentRole);
    if(!rowsRes.error){
      const rows=await filterNotificationsForUser(rowsRes.data||[],user?.id);
      setItems(rows);
      rows.forEach(n=>{if(n.image_url){const img=new Image();img.src=n.image_url;}});
      let seenIds=new Set();
      if(user?.id){
        const {data:views}=await supabase.from('notification_popup_views').select('notification_id').eq('user_id',user.id);
        seenIds=new Set((views||[]).map(v=>v.notification_id));
      }else{
        try{seenIds=new Set(JSON.parse(localStorage.getItem('bookshelf_guest_popup_seen_v1')||'[]'));}catch(e){}
      }
      for(const n of [...rows].reverse())if(!seenIds.has(n.id))await deliverPopup(n);
    }
    if(user?.id)setDismissed((dismissRes.data||[]).map(x=>x.notification_id));
    else{try{setDismissed(JSON.parse(localStorage.getItem('bookshelf_guest_dismissed_v1')||'[]'));}catch(e){setDismissed([]);}}
    if(user?.id&&(currentRole==='admin'||currentRole==='super_admin')){
      const {data:bookRows}=await supabase.from('suggested_books').select('id,title,author,description,cover_url,created_at').eq('is_published',true).order('created_at',{ascending:false}).limit(100);
      setBooks(bookRows||[]);
    }else setBooks([]);
  },[user?.id]);

  useEffect(()=>{if(frameReady.current)load();},[load]);
  useEffect(()=>{
    if(adminPage!=='admins'||!isSuper||profilesLoaded||!supabase)return;
    let active=true;setProfilesBusy(true);
    supabase.from('profiles').select('id,email,role').eq('role','admin').order('created_at',{ascending:false}).limit(300)
      .then(({data,error})=>{if(!active)return;if(!error){setProfiles(data||[]);setProfilesLoaded(true);}setProfilesBusy(false);});
    return()=>{active=false;};
  },[adminPage,isSuper,profilesLoaded]);
  useEffect(()=>{items.forEach(n=>{if(n.image_url){const img=new Image();img.src=n.image_url;}});},[items]);
  useEffect(()=>{
    const onMessage=(e)=>{
      if(e.origin!==window.location.origin)return;
      if(e.data?.type==='BOOKSHELF_OPEN_NOTIFICATIONS'){setMode(current=>current==='notifications'?'': 'notifications');setDetail(null);setAdminPage('menu');load();}
      if(e.data?.type==='BOOKSHELF_DELETE_NOTIFICATION'&&e.data.data?.id){setMode('notifications');setDetail(null);dismiss(e.data.data.id);load();}
       if(e.data?.type==='BOOKSHELF_WISHLIST_ADDED'&&e.data.data?.notificationId){setWishlistBusy(false);setMode('notifications');setDetail(null);dismiss(e.data.data.notificationId);load();setNotice('বইটি উইশলিস্টে যোগ হয়েছে।');}
      if(e.data?.type==='BOOKSHELF_OPEN_SUPER_ADMIN'){load().then(()=>{setAdminPage('menu');setMode('admin');});}
      if(e.data?.type==='BOOKSHELF_READY'){frameReady.current=true;load();}
    };
    window.addEventListener('message',onMessage);
    return ()=>window.removeEventListener('message',onMessage);
  },[load]);

  useEffect(()=>{
    const snapshot={mode,adminPage,detailId:detail?.id||null};
    const previous=adminNavRef.current;
    if(skipAdminNavRef.current){skipAdminNavRef.current=false;adminNavRef.current=snapshot;return;}
    if(previous.mode!==snapshot.mode||previous.adminPage!==snapshot.adminPage||previous.detailId!==snapshot.detailId){
      try{window.history.pushState({...window.history.state,bookshelfAdmin:snapshot},'');}catch(e){}
      adminNavRef.current=snapshot;
    }
  },[mode,adminPage,detail?.id]);

  useEffect(()=>{
    const onAdminPopState=(event)=>{
      skipAdminNavRef.current=true;
      const target=event.state?.bookshelfAdmin;
      if(target){
        setMode(target.mode||'');setAdminPage(target.adminPage||'menu');
        setDetail(target.detailId?items.find(item=>item.id===target.detailId)||null:null);
        adminNavRef.current=target;
      }else{
        setMode('');setAdminPage('menu');setDetail(null);
        adminNavRef.current={mode:'',adminPage:'menu',detailId:null};
      }
    };
    window.addEventListener('popstate',onAdminPopState);
    return()=>window.removeEventListener('popstate',onAdminPopState);
  },[items]);

  useEffect(()=>{
    if(!supabase)return;
    const channel=supabase.channel('bookshelf-notification-feed-'+(user?.id||'guest'))
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'notifications'},async payload=>{
        const n=payload.new;
        if(n?.is_published&&n.kind==='announcement'&&(!n.expires_at||new Date(n.expires_at)>new Date())){
          const [visible]=await filterNotificationsForUser([n],user?.id);
          if(visible){
            setItems(old=>[visible,...old.filter(x=>x.id!==visible.id)]);
            await deliverPopup(visible);
          }
        }
      }).subscribe();
    return ()=>{supabase.removeChannel(channel);};
  },[user?.id]);

  const publishNotification=async(e)=>{
    e.preventDefault(); if(!title.trim())return;
    setBusy(true);setNotice('');
    const {data:published,error}=await supabase.from('notifications').insert({
      kind:'announcement',title:title.trim(),body:body.trim(),image_url:imageUrl.trim()||null,
      is_published:true,created_by:user.id,expires_at:new Date(Date.now()+3*86400000).toISOString(),min_app_version:null
    }).select('id').single();
    if(error){setBusy(false);setNotice(error.message);return;}
    const {data:pushResult,error:pushError}=await supabase.functions.invoke('send-push-notification',{body:{notification_id:published.id}});
    setBusy(false);
    setTitle('');setBody('');setImageUrl('');
    setNotice(pushError
      ? 'নোটিশ ইন-অ্যাপে প্রকাশ হয়েছে, কিন্তু Push পাঠানো যায়নি: '+(pushError.message||'অজানা ত্রুটি')
      : (pushResult?.sent||0)+'টি ডিভাইসে Firebase Push গ্রহণ করেছে; ব্যর্থ: '+(pushResult?.failed||0)+(pushResult?.message?' — '+pushResult.message:'')+(pushResult?.results?.some(r=>!r.ok)?' — '+JSON.stringify(pushResult.results.filter(r=>!r.ok).map(r=>r.error)):'')
    );
    await load();
  };
  const addBook=async(e)=>{
    e.preventDefault();if(!bookTitle.trim()||!bookHeadline.trim())return;
    setBusy(true);setNotice('');
    const {error}=await supabase.from('suggested_books').insert({
      title:bookTitle.trim(),author:author.trim()||null,description:description.trim()||null,
      cover_url:coverUrl.trim()||null,is_published:true
    });
    if(error){setBusy(false);setNotice(error.message);return;}
    const {data:recipientIds,error:recipientError}=await supabase.rpc('get_book_suggestion_recipients',{
      p_title:bookTitle.trim(),p_author:author.trim()||null
    });
    if(recipientError){setBusy(false);setNotice('বইটি সংরক্ষিত হয়েছে, কিন্তু কারা সাজেশন পাবে তা নির্ধারণ করা যায়নি: '+recipientError.message);return;}
    const targets=Array.isArray(recipientIds)?recipientIds:[];
    if(targets.length===0){
      setBusy(false);setBookTitle('');setAuthor('');setDescription('');setCoverUrl('');setBookHeadline('');setCoverResults([]);setCoverStatus('');
      setNotice('এই বইটি যাদের শেলফে নেই, এমন কোনো সাধারণ ইউজার পাওয়া যায়নি। তাই নোটিফিকেশন পাঠানো হয়নি।');await load();return;
    }
    const {data:publishedBookNotice,error:noticeError}=await supabase.from('notifications').insert({
      kind:'announcement',title:bookHeadline.trim(),body:'BOOKSHELF_BOOK::'+JSON.stringify({title:bookTitle.trim(),author:author.trim(),description:description.trim()}),
      image_url:coverUrl.trim()||null,is_published:true,created_by:user.id,target_user_ids:targets,
      expires_at:new Date(Date.now()+3*86400000).toISOString(),min_app_version:null
    }).select('id').single();
    if(noticeError){setBusy(false);setNotice('বইটি সংরক্ষিত হয়েছে, কিন্তু নোটিফিকেশন পাঠানো যায়নি: '+noticeError.message);return;}
    const {data:pushResult,error:pushError}=await supabase.functions.invoke('send-push-notification',{body:{notification_id:publishedBookNotice.id}});
    setBusy(false);
    setBookTitle('');setAuthor('');setDescription('');setCoverUrl('');setBookHeadline('');setCoverResults([]);setCoverStatus('');
    setNotice(pushError
      ? 'বইয়ের সাজেশন ইন-অ্যাপে প্রকাশ হয়েছে, কিন্তু Push পাঠানো যায়নি: '+(pushError.message||'অজানা ত্রুটি')
      : (pushResult?.sent||0)+'টি ডিভাইসে Firebase Push গ্রহণ করেছে; ব্যর্থ: '+(pushResult?.failed||0)+(pushResult?.message?' — '+pushResult.message:'')+(pushResult?.results?.some(r=>!r.ok)?' — '+JSON.stringify(pushResult.results.filter(r=>!r.ok).map(r=>r.error)):'')
    );await load();
  };
  const searchSuggestionCover=async()=>{
    if(!bookTitle.trim()){setCoverStatus('আগে বইয়ের নাম লিখুন।');return;}
    setCoverSearching(true);setCoverStatus('কভার খোঁজা হচ্ছে…');setCoverResults([]);
    try{
      const response=await fetch('https://ylcvmhhhobygimexjwve.supabase.co/functions/v1/book-cover-search',{
        method:'POST',
        headers:{'Content-Type':'application/json','apikey':'sb_publishable_YX2kURCpz77q8TO3XT2MDA_gopuQhk7','Authorization':'Bearer sb_publishable_YX2kURCpz77q8TO3XT2MDA_gopuQhk7'},
        body:JSON.stringify({title:bookTitle.trim(),author:author.trim()})
      });
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||data.message||('HTTP '+response.status));
      const results=Array.isArray(data.results)?data.results:[];
      setCoverResults(results);setCoverStatus(results.length?results.length+'টি কভার পাওয়া গেছে — একটি বেছে নিন':'কোনো কভার পাওয়া যায়নি।');
    }catch(error){setCoverStatus('কভার সার্চে সমস্যা হয়েছে: '+(error.message||'আবার চেষ্টা করুন'));}
    finally{setCoverSearching(false);}
  };
  const uploadImage=async(e,setter)=>{
    const file=e.target.files?.[0];if(!file)return;
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){setNotice('JPG, PNG বা WEBP ছবি ৫ MB-এর মধ্যে হতে হবে।');e.target.value='';return;}
    setBusy(true);setNotice('ছবি আপলোড হচ্ছে...');
    const path=user.id+'/'+Date.now()+'-'+file.name.replace(/[^a-zA-Z0-9._-]/g,'-');
    const {error}=await supabase.storage.from('notification-media').upload(path,file,{contentType:file.type,upsert:false});
    if(error){setNotice(error.message);setBusy(false);e.target.value='';return;}
    const {data}=supabase.storage.from('notification-media').getPublicUrl(path);
    setter(data.publicUrl);setNotice('ছবি আপলোড হয়েছে।');setBusy(false);e.target.value='';
  };
  const dismiss=async(id)=>{
    if(user?.id){
      const {error}=await supabase.from('user_notification_dismissals').upsert({user_id:user.id,notification_id:id},{onConflict:'user_id,notification_id'});
      if(error){setNotice(error.message);return;}
    }else{
      let ids=[];try{ids=JSON.parse(localStorage.getItem('bookshelf_guest_dismissed_v1')||'[]');}catch(e){}
      if(!ids.includes(id))localStorage.setItem('bookshelf_guest_dismissed_v1',JSON.stringify([...ids,id].slice(-1000)));
    }
    setDismissed(old=>[...old,id]);setDetail(null);
  };
  const removeBook=async(id)=>{
    if(!window.confirm('এই বইয়ের সাজেশনটি মুছবেন?'))return;
    const {error}=await supabase.from('suggested_books').delete().eq('id',id);
    if(error)setNotice(error.message);else await load();
  };
  const changeAdmin=async(person,makeAdmin)=>{
    const {error}=await supabase.rpc('set_admin_role',{target_user_id:person.id,make_admin:makeAdmin});
    if(error){setNotice(error.message);return;}
    setNotice(makeAdmin?'Admin করা হয়েছে।':'Admin ক্ষমতা বাতিল হয়েছে।');
    if(makeAdmin)setAdminSearchResult(null);
    setAdminSearch('');setProfilesLoaded(false);
    const {data}=await supabase.from('profiles').select('id,email,role').eq('role','admin').order('created_at',{ascending:false}).limit(300);
    setProfiles(data||[]);setProfilesLoaded(true);await load();
  };
  const searchAdminUser=async(e)=>{
    e.preventDefault();
    const email=adminSearch.trim().toLowerCase();
    if(!email){setAdminSearchResult(null);return;}
    setAdminSearchBusy(true);setAdminSearchResult(null);setNotice('');
    const {data,error}=await supabase.from('profiles').select('id,email,role').eq('email',email).maybeSingle();
    setAdminSearchBusy(false);
    if(error){setNotice(error.message);return;}
    if(!data){setNotice('এই ইমেইলে কোনো নিবন্ধিত ইউজার পাওয়া যায়নি।');return;}
    setAdminSearchResult(data);
  };

  const addNotificationBookToWishlist=()=>{
    if(!detail?.body?.startsWith('BOOKSHELF_BOOK::')||wishlistBusy)return;
    let book={};try{book=JSON.parse(detail.body.slice('BOOKSHELF_BOOK::'.length));}catch(e){}
    if(!book.title)return;
    setWishlistBusy(true);
    sendFrame('BOOKSHELF_ADD_NOTIFICATION_TO_WISHLIST',{notificationId:detail.id,title:book.title,author:book.author||'',cover:detail.image_url||''});
  };
  const visibleItems=items.filter(x=>!dismissed.includes(x.id));
  const close=()=>{setMode('');setDetail(null);setAdminPage('menu');};
  return <>
    {mode==='notifications'&&<section style={panel}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><strong style={{fontSize:19}}>নোটিফিকেশন</strong></div>
      {notice&&<p style={{fontSize:13,color:'#236b3a'}}>{notice}</p>}
      {detail?<article style={{marginTop:12,border:'1px solid #d7d7dc',borderRadius:12,padding:12,background:'transparent'}}>
        <h3 style={{fontSize:18,margin:'2px 0 12px'}}>{detail.title}</h3>
        {detail.body?.startsWith('BOOKSHELF_BOOK::')?(()=>{let b={};try{b=JSON.parse(detail.body.slice('BOOKSHELF_BOOK::'.length));}catch(e){}return <div style={{display:'flex',gap:12,alignItems:'flex-start'}}>{detail.image_url&&<img src={detail.image_url} alt="" style={{width:88,height:124,flex:'0 0 88px',objectFit:'contain'}}/>}<div style={{minWidth:0,flex:1}}><strong>{b.title}</strong>{b.author&&<div style={{fontSize:13,color:'#666',marginTop:3}}>লেখক: {b.author}</div>}<p style={{fontSize:12,color:'#666',whiteSpace:'pre-wrap'}}>{b.description||'বইটির বিস্তারিত দেওয়া হয়নি।'}</p></div></div>})():<>{detail.image_url&&<img src={detail.image_url} alt="" style={{width:'100%',aspectRatio:'16/9',objectFit:'cover',borderRadius:10}}/>}<p style={{fontSize:13,whiteSpace:'pre-wrap'}}>{detail.body}</p></>}
        {detail.body?.startsWith('BOOKSHELF_BOOK::')&&<div style={{display:'flex',justifyContent:'flex-start',marginTop:14}}><button type="button" disabled={wishlistBusy} onClick={addNotificationBookToWishlist} style={{border:'1px solid #777',borderRadius:22,padding:'9px 16px',background:'transparent',color:'inherit',fontSize:13,fontWeight:600,cursor:wishlistBusy?'wait':'pointer',opacity:wishlistBusy ? 0.6 : 1}}>{wishlistBusy?'যোগ হচ্ছে…':'+ Wishlist'}</button></div>}
         <div style={{display:'flex',justifyContent:'flex-end',marginTop:16}}><span role="button" tabIndex={0} onClick={()=>dismiss(detail.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();dismiss(detail.id);}}} style={{fontSize:13,color:'#777',cursor:'pointer',userSelect:'none'}}>Dismiss</span></div>
      </article>:visibleItems.map(item=><article key={item.id} style={{border:'1px solid #d7d7dc',borderRadius:12,padding:10,marginBottom:10,cursor:'pointer',background:'transparent'}} onClick={()=>setDetail(item)}>
        <strong style={{display:'block',fontSize:15,marginBottom:8}}>{item.title}</strong>
        {item.body?.startsWith('BOOKSHELF_BOOK::')?(()=>{let b={};try{b=JSON.parse(item.body.slice('BOOKSHELF_BOOK::'.length));}catch(e){}return <div style={{display:'flex',gap:10,alignItems:'flex-start'}}>{item.image_url&&<img src={item.image_url} alt="" style={{width:70,height:98,flex:'0 0 70px',objectFit:'contain'}}/>}<div style={{minWidth:0,flex:1}}><strong style={{fontSize:14}}>{b.title}</strong>{b.author&&<div style={{fontSize:12,color:'#666'}}>লেখক: {b.author}</div>}<p style={{fontSize:12,color:'#666',margin:'5px 0 0',display:'-webkit-box',WebkitBoxOrient:'vertical',WebkitLineClamp:2,overflow:'hidden'}}>{b.description||'বিস্তারিত দেখতে খুলুন'}</p></div></div>})():<p style={{fontSize:12,color:'#666',margin:'3px 0',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{item.body||'বিস্তারিত দেখতে খুলুন'}</p>}
        <div style={{display:'flex',justifyContent:'flex-end',marginTop:7}}><span style={muted}>{new Date(item.created_at).toLocaleDateString('bn-BD')}</span></div>
      </article>)}
      {visibleItems.length===0&&!detail&&<p style={muted}>এখন কোনো নোটিফিকেশন নেই।</p>}
    </section>}
    {mode==='admin'&&isAdmin&&<section style={panel}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><strong style={{fontSize:19}}>{isSuper?'Super Admin':'Admin Panel'}</strong></div>
      {notice&&<p style={{fontSize:13,color:'#236b3a'}}>{notice}</p>}
      {adminPage==='menu'&&<div style={{display:'grid',gap:10,marginTop:18}}>
        <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:12}}>
          <button style={{...action,minHeight:112,borderRadius:16,background:'#fff',color:'#252525',border:'1px solid #e7e7eb',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:9}} onClick={()=>{setNotice('');setAdminPage('notice');}}><span style={{fontSize:26}}>🔔</span><span>নোটিফিকেশন পাঠান</span></button>
          <button style={{...action,minHeight:112,borderRadius:16,background:'#fff',color:'#252525',border:'1px solid #e7e7eb',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:9}} onClick={()=>{setNotice('');setAdminPage('book');}}><span style={{fontSize:26}}>📚</span><span>বইয়ের সাজেশন</span></button>
          <button style={{...action,minHeight:112,borderRadius:16,background:'#fff',color:'#252525',border:'1px solid #e7e7eb',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:9}} onClick={()=>{setNotice('');setAdminPage('books');}}><span style={{fontSize:26}}>🗂️</span><span>সাজেশন পরিচালনা</span></button>
          {isSuper&&<button style={{...action,minHeight:112,borderRadius:16,background:'#fff',color:'#252525',border:'1px solid #e7e7eb',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:9}} onClick={()=>{setNotice('');setAdminPage('admins');}}><span style={{fontSize:26}}>👥</span><span>Admin নিয়ন্ত্রণ</span></button>}
        </div>
      </div>}
      {adminPage==='notice'&&<form onSubmit={publishNotification} style={{marginTop:18}}>
        <strong>নতুন নোটিফিকেশন</strong>
        <input style={field} value={title} onChange={e=>setTitle(e.target.value)} placeholder="শিরোনাম" required/>
        <textarea style={{...field,minHeight:78}} value={body} onChange={e=>setBody(e.target.value)} placeholder="বিস্তারিত লিখুন"/>
        <input style={field} value={imageUrl} onChange={e=>setImageUrl(e.target.value)} placeholder="ছবির লিংক (ঐচ্ছিক)"/>
        <label style={muted}>অথবা ছবি আপলোড করুন<input style={field} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>uploadImage(e,setImageUrl)}/></label>
        <button disabled={busy} style={{...action,marginTop:10}}>{busy?'পাঠানো হচ্ছে...':'নোটিফিকেশন পাঠান'}</button>
        <p style={muted}>নোটিফিকেশন ৩ দিন পর স্বয়ংক্রিয়ভাবে সেন্টার থেকে বাদ যাবে।</p>
      </form>}
      {adminPage==='book'&&<form onSubmit={addBook} style={{marginTop:18}}>
        <strong>বইয়ের সাজেশন পাঠান</strong>
        <input style={field} value={bookHeadline} onChange={e=>setBookHeadline(e.target.value)} placeholder="নোটিফিকেশনের হেডলাইন (নিজে লিখুন)" required/>
        <input style={field} value={bookTitle} onChange={e=>setBookTitle(e.target.value)} placeholder="বইয়ের নাম" required/>
        <input style={field} value={author} onChange={e=>setAuthor(e.target.value)} placeholder="লেখক"/>
        <div style={{display:'flex',gap:8,alignItems:'center',marginTop:8}}><button type="button" disabled={coverSearching} style={{...action,background:'#f2f2f4',color:'#242424',border:'1px solid #ddd'}} onClick={searchSuggestionCover}>{coverSearching?'খোঁজা হচ্ছে…':'⌕ কভার খুঁজুন'}</button><span style={muted}>{coverStatus}</span></div>
        {coverResults.length>0&&<div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:8,marginTop:10}}>{coverResults.map((item,index)=><button type="button" key={item.url||index} onClick={()=>{setCoverUrl(item.url);setCoverResults([]);setCoverStatus('কভার নির্বাচন করা হয়েছে।');}} style={{border:coverUrl===item.url?'2px solid #d71932':'1px solid #ddd',borderRadius:10,padding:6,background:'#fff',color:'#222',textAlign:'left',minWidth:0}}><img src={item.url} alt="" loading="lazy" style={{width:'100%',height:112,objectFit:'contain',background:'#f4f4f4',borderRadius:7}}/><span style={{display:'block',fontSize:11,marginTop:4,overflow:'hidden'}}>{item.title||'Book cover'}</span></button>)}</div>}
        {coverUrl&&<div style={{display:'flex',alignItems:'center',gap:10,marginTop:8}}><img src={coverUrl} alt="নির্বাচিত কভার" style={{width:54,height:76,objectFit:'contain',borderRadius:7}}/><button type="button" style={{...action,background:'#a33'}} onClick={()=>setCoverUrl('')}>কভার বাদ দিন</button></div>}
        <textarea style={{...field,minHeight:65}} value={description} onChange={e=>setDescription(e.target.value)} placeholder="বই সম্পর্কে বিস্তারিত"/>
        <input style={field} value={coverUrl} onChange={e=>setCoverUrl(e.target.value)} placeholder="প্রচ্ছদের ছবির লিংক"/>
        <label style={muted}>অথবা প্রচ্ছদ আপলোড করুন<input style={field} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>uploadImage(e,setCoverUrl)}/></label>
        <button disabled={busy} style={{...action,marginTop:10}}>{busy?'পাঠানো হচ্ছে...':'সাজেশন নোটিফিকেশন পাঠান'}</button>
        <p style={muted}>সাজেশনটি হোমপেজে নয়, নোটিফিকেশন সেন্টারে যাবে।</p>
      </form>}
      {adminPage==='books'&&<div style={{marginTop:18}}><strong>প্রকাশিত বইয়ের সাজেশন</strong>
        {books.map(book=><article key={book.id} style={card}><strong>{book.title}</strong>{book.author&&<div style={muted}>লেখক: {book.author}</div>}{book.cover_url&&<img src={book.cover_url} alt="" style={{width:90,aspectRatio:'2/3',objectFit:'cover',marginTop:8,borderRadius:8}}/>}<button style={{...action,background:'#a33',marginTop:8}} onClick={()=>removeBook(book.id)}>মুছুন</button></article>)}
      </div>}
      {adminPage==='admins'&&isSuper&&<div style={{marginTop:18}}>
        <strong>নিয়োগকৃত Admin</strong>{profilesBusy&&<p style={muted}>তালিকা লোড হচ্ছে…</p>}
        {!profilesBusy&&profiles.length===0&&<p style={muted}>এখনো কোনো Admin নিয়োগ করা হয়নি।</p>}
        {profiles.map(person=><div key={person.id} style={{...card,display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,border:'1px solid #e2a4a4'}}><div style={{minWidth:0,overflowWrap:'anywhere',fontSize:13}}>{person.email||'ইমেইল নেই'}<div style={muted}>বর্তমান Admin</div></div><button style={{...action,background:'#b42332'}} onClick={()=>changeAdmin(person,false)}>Admin বাতিল</button></div>)}
        <div style={{height:1,background:'#ddd',margin:'18px 0'}}/>
        <strong>নতুন Admin নিয়োগ</strong>
        <form onSubmit={searchAdminUser} style={{marginTop:8}}>
          <input type="email" style={{...field,borderRadius:12,marginTop:0}} value={adminSearch} onChange={e=>setAdminSearch(e.target.value)} placeholder="ইউজারের ইমেইল লিখে সার্চ করুন" required/>
          <button disabled={adminSearchBusy} style={{...action,marginTop:8,background:'#333'}}>{adminSearchBusy?'খোঁজা হচ্ছে…':'ইমেইল সার্চ করুন'}</button>
        </form>
        {adminSearchResult&&<div style={{...card,display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}}>
          <div style={{minWidth:0,overflowWrap:'anywhere',fontSize:13}}>{adminSearchResult.email}<div style={muted}>{adminSearchResult.role==='admin'?'ইতোমধ্যেই Admin':adminSearchResult.role==='super_admin'?'Super Admin':'সাধারণ ব্যবহারকারী'}</div></div>
          {adminSearchResult.role==='user'&&adminSearchResult.id!==user?.id&&<button style={{...action,background:'#276b45'}} onClick={()=>changeAdmin(adminSearchResult,true)}>Admin করুন</button>}
        </div>}
      </div>}
    </section>}
  </>;
}
