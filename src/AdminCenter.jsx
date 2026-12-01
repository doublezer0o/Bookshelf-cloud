import { useCallback, useEffect, useState } from 'react';
import { supabase } from './lib/supabase';

const panel = { position:'fixed', inset:0, zIndex:10000, width:'100vw', height:'100dvh', maxHeight:'100dvh', overflowY:'auto', boxSizing:'border-box', background:'#fff', color:'#202124', border:0, borderRadius:0, padding:'max(18px, env(safe-area-inset-top)) 16px 24px', boxShadow:'none', fontFamily:'inherit' };
const field = { width:'100%', boxSizing:'border-box', padding:'11px 12px', border:'1px solid #ddd', borderRadius:10, marginTop:6, font:'inherit', background:'#fff', color:'#222' };
const action = { border:0, borderRadius:20, padding:'9px 14px', background:'#252525', color:'#fff', fontWeight:600, cursor:'pointer' };
const muted = { fontSize:12, color:'#777', marginTop:4 };
const card = { padding:12, border:'1px solid #ececf0', borderRadius:12, marginTop:10 };
const threeDaysAgo = () => new Date(Date.now() - 3 * 86400000).toISOString();

export default function AdminCenter({ user }) {
  const [role,setRole]=useState('user'), [mode,setMode]=useState(''), [adminPage,setAdminPage]=useState('menu'), [detail,setDetail]=useState(null);
  const [items,setItems]=useState([]), [books,setBooks]=useState([]), [profiles,setProfiles]=useState([]), [dismissed,setDismissed]=useState([]);
  const [title,setTitle]=useState(''), [body,setBody]=useState(''), [imageUrl,setImageUrl]=useState('');
  const [bookTitle,setBookTitle]=useState(''), [author,setAuthor]=useState(''), [description,setDescription]=useState(''), [coverUrl,setCoverUrl]=useState('');
  const [busy,setBusy]=useState(false), [notice,setNotice]=useState('');
  const isAdmin=role==='admin'||role==='super_admin', isSuper=role==='super_admin';

  const sendFrame=(type,data)=>document.querySelector('iframe[title="Bookshelf"]')?.contentWindow?.postMessage({type,data},window.location.origin);
  const load=useCallback(async()=>{
    if(!supabase||!user?.id)return;
    const {data:profile}=await supabase.from('profiles').select('role').eq('id',user.id).maybeSingle();
    const currentRole=profile?.role||'user'; setRole(currentRole);
    const now=new Date().toISOString();
    const {data:rows,error}=await supabase.from('notifications').select('*').eq('is_published',true).eq('kind','announcement').or('expires_at.is.null,expires_at.gt.'+now).gte('created_at',threeDaysAgo()).order('created_at',{ascending:false});
    if(!error)setItems(rows||[]);
    const {data:dismissals}=await supabase.from('user_notification_dismissals').select('notification_id').eq('user_id',user.id);
    setDismissed((dismissals||[]).map(x=>x.notification_id));
    const {data:bookRows}=await supabase.from('suggested_books').select('*').eq('is_published',true).order('created_at',{ascending:false});
    setBooks(bookRows||[]);
    if(currentRole==='admin'||currentRole==='super_admin'){
      const {data:people}=await supabase.from('profiles').select('id,email,role').order('created_at',{ascending:false});
      if(currentRole==='super_admin')setProfiles(people||[]);
    }
  },[user?.id]);

  useEffect(()=>{load();},[load]);
  useEffect(()=>{
    const onMessage=(e)=>{
      if(e.origin!==window.location.origin)return;
      if(e.data?.type==='BOOKSHELF_OPEN_NOTIFICATIONS'){setMode(current=>current==='notifications'?'': 'notifications');setDetail(null);setAdminPage('menu');load();}
      if(e.data?.type==='BOOKSHELF_OPEN_SUPER_ADMIN'){load().then(()=>{setAdminPage('menu');setMode('admin');});}
      if(e.data?.type==='BOOKSHELF_READY'){load();}
    };
    window.addEventListener('message',onMessage);
    return ()=>window.removeEventListener('message',onMessage);
  },[load]);

  useEffect(()=>{
    if(!supabase||!user?.id)return;
    const channel=supabase.channel('bookshelf-notification-feed-'+user.id)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'notifications'},payload=>{
        const n=payload.new;
        if(n?.is_published&&n.kind==='announcement'&&(!n.expires_at||new Date(n.expires_at)>new Date())){
          setItems(old=>[n,...old.filter(x=>x.id!==n.id)]);
          sendFrame('BOOKSHELF_NEW_NOTIFICATION',n);
        }
      }).on('postgres_changes',{event:'*',schema:'public',table:'suggested_books'},async()=>{
        const {data}=await supabase.from('suggested_books').select('*').eq('is_published',true).order('created_at',{ascending:false});
        setBooks(data||[]);
      }).subscribe();
    return ()=>{supabase.removeChannel(channel);};
  },[user?.id]);

  const publishNotification=async(e)=>{
    e.preventDefault(); if(!title.trim())return;
    setBusy(true);setNotice('');
    const {error}=await supabase.from('notifications').insert({
      kind:'announcement',title:title.trim(),body:body.trim(),image_url:imageUrl.trim()||null,
      is_published:true,created_by:user.id,expires_at:new Date(Date.now()+3*86400000).toISOString(),min_app_version:null
    });
    setBusy(false);if(error){setNotice(error.message);return;}
    setTitle('');setBody('');setImageUrl('');setNotice('নোটিশ প্রকাশ করা হয়েছে।');await load();
  };
  const addBook=async(e)=>{
    e.preventDefault();if(!bookTitle.trim())return;
    setBusy(true);setNotice('');
    const {error}=await supabase.from('suggested_books').insert({
      title:bookTitle.trim(),author:author.trim()||null,description:description.trim()||null,
      cover_url:coverUrl.trim()||null,is_published:true
    });
    if(error){setBusy(false);setNotice(error.message);return;}
    const suggestionBody=[author.trim()?('লেখক: '+author.trim()):'',description.trim()].filter(Boolean).join('\n');
    const {error:noticeError}=await supabase.from('notifications').insert({
      kind:'announcement',title:'📚 বইয়ের সাজেশন: '+bookTitle.trim(),body:suggestionBody||'আপনার জন্য একটি বই সাজেস্ট করা হয়েছে।',
      image_url:coverUrl.trim()||null,is_published:true,created_by:user.id,
      expires_at:new Date(Date.now()+3*86400000).toISOString(),min_app_version:null
    });
    setBusy(false);if(noticeError){setNotice('বইটি সংরক্ষিত হয়েছে, কিন্তু নোটিফিকেশন পাঠানো যায়নি: '+noticeError.message);return;}
    setBookTitle('');setAuthor('');setDescription('');setCoverUrl('');setNotice('বইয়ের সাজেশন নোটিফিকেশন হিসেবে পাঠানো হয়েছে।');await load();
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
    const {error}=await supabase.from('user_notification_dismissals').upsert({user_id:user.id,notification_id:id},{onConflict:'user_id,notification_id'});
    if(error){setNotice(error.message);return;}
    setDismissed(old=>[...old,id]);if(detail?.id===id)setDetail(null);
  };
  const removeBook=async(id)=>{
    if(!window.confirm('এই বইয়ের সাজেশনটি মুছবেন?'))return;
    const {error}=await supabase.from('suggested_books').delete().eq('id',id);
    if(error)setNotice(error.message);else await load();
  };
  const changeAdmin=async(person,makeAdmin)=>{
    const {error}=await supabase.rpc('set_admin_role',{target_user_id:person.id,make_admin:makeAdmin});
    if(error){setNotice(error.message);return;}
    setNotice(makeAdmin?'Admin করা হয়েছে।':'Admin ক্ষমতা বাতিল হয়েছে।');await load();
  };

  const visibleItems=items.filter(x=>!dismissed.includes(x.id));
  const close=()=>{setMode('');setDetail(null);setAdminPage('menu');};
  return <>
    {mode==='notifications'&&<section style={panel}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><strong style={{fontSize:19}}>নোটিফিকেশন</strong><button style={{...action,padding:'8px 13px',borderRadius:999}} onClick={close} aria-label="নোটিফিকেশন বন্ধ" title="নোটিফিকেশন বন্ধ">🔔</button></div>
      {notice&&<p style={{fontSize:13,color:'#236b3a'}}>{notice}</p>}
      {detail?<div style={{marginTop:12}}>
        <button style={{...action,background:'#666'}} onClick={()=>setDetail(null)}>← ফিরে যান</button>
        <h3 style={{fontSize:18,margin:'14px 0 8px'}}>{detail.title}</h3>
        {detail.image_url&&<img src={detail.image_url} alt="" style={{width:'100%',aspectRatio:'16/9',objectFit:'cover',borderRadius:10}}/>}
        <p style={{fontSize:13,whiteSpace:'pre-wrap'}}>{detail.body}</p>
        <button style={{...action,background:'#a33'}} onClick={()=>dismiss(detail.id)}>আমার তালিকা থেকে মুছুন</button>
      </div>:visibleItems.map(item=><article key={item.id} style={{...card,cursor:'pointer'}} onClick={()=>setDetail(item)}>
        <strong style={{display:'block',fontSize:15,marginBottom:3}}>{item.title}</strong>
        <p style={{fontSize:12,color:'#666',margin:'3px 0',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{item.body||'বিস্তারিত দেখতে খুলুন'}</p>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><span style={muted}>{new Date(item.created_at).toLocaleDateString('bn-BD')}</span><button style={{...action,background:'#a33',padding:'6px 10px'}} onClick={e=>{e.stopPropagation();dismiss(item.id);}}>মুছুন</button></div>
      </article>)}
      {visibleItems.length===0&&!detail&&<p style={muted}>এখন কোনো নোটিফিকেশন নেই।</p>}
    </section>}
    {mode==='admin'&&isAdmin&&<section style={panel}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><strong style={{fontSize:19}}>{isSuper?'Super Admin':'Admin Panel'}</strong><button style={{...action,padding:'8px 13px'}} onClick={close}>✕</button></div>
      {adminPage!=='menu'&&<button style={{...action,background:'#666',marginTop:14}} onClick={()=>{setAdminPage('menu');setNotice('');}}>← Admin মেনুতে ফিরে যান</button>}
      {notice&&<p style={{fontSize:13,color:'#236b3a'}}>{notice}</p>}
      {adminPage==='menu'&&<div style={{display:'grid',gap:10,marginTop:18}}>
        <button style={action} onClick={()=>{setNotice('');setAdminPage('notice');}}>নোটিফিকেশন পাঠান</button>
        <button style={action} onClick={()=>{setNotice('');setAdminPage('book');}}>বইয়ের সাজেশন পাঠান</button>
        <button style={action} onClick={()=>{setNotice('');setAdminPage('books');}}>প্রকাশিত সাজেশন পরিচালনা</button>
        {isSuper&&<button style={action} onClick={()=>{setNotice('');setAdminPage('admins');}}>Admin নিয়ন্ত্রণ</button>}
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
        <input style={field} value={bookTitle} onChange={e=>setBookTitle(e.target.value)} placeholder="বইয়ের নাম" required/>
        <input style={field} value={author} onChange={e=>setAuthor(e.target.value)} placeholder="লেখক"/>
        <textarea style={{...field,minHeight:65}} value={description} onChange={e=>setDescription(e.target.value)} placeholder="বই সম্পর্কে বিস্তারিত"/>
        <input style={field} value={coverUrl} onChange={e=>setCoverUrl(e.target.value)} placeholder="প্রচ্ছদের ছবির লিংক"/>
        <label style={muted}>অথবা প্রচ্ছদ আপলোড করুন<input style={field} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>uploadImage(e,setCoverUrl)}/></label>
        <button disabled={busy} style={{...action,marginTop:10}}>{busy?'পাঠানো হচ্ছে...':'সাজেশন নোটিফিকেশন পাঠান'}</button>
        <p style={muted}>সাজেশনটি হোমপেজে নয়, নোটিফিকেশন সেন্টারে যাবে।</p>
      </form>}
      {adminPage==='books'&&<div style={{marginTop:18}}><strong>প্রকাশিত বইয়ের সাজেশন</strong>
        {books.map(book=><article key={book.id} style={card}><strong>{book.title}</strong>{book.author&&<div style={muted}>লেখক: {book.author}</div>}{book.cover_url&&<img src={book.cover_url} alt="" style={{width:90,aspectRatio:'2/3',objectFit:'cover',marginTop:8,borderRadius:8}}/>}<button style={{...action,background:'#a33',marginTop:8}} onClick={()=>removeBook(book.id)}>মুছুন</button></article>)}
      </div>}
      {adminPage==='admins'&&isSuper&&<div style={{marginTop:18}}><strong>Admin নিয়ন্ত্রণ</strong><p style={muted}>শুধু Super Admin Admin নিয়োগ বা বাতিল করতে পারবেন।</p>
        {profiles.filter(p=>p.id!==user.id&&p.role!=='super_admin').map(person=><div key={person.id} style={{...card,display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}}><div style={{minWidth:0,overflowWrap:'anywhere',fontSize:13}}>{person.email||'ইমেইল নেই'}<div style={muted}>{person.role==='admin'?'Admin':'সাধারণ ব্যবহারকারী'}</div></div><button style={{...action,background:person.role==='admin'?'#a33':'#276b45'}} onClick={()=>changeAdmin(person,person.role!=='admin')}>{person.role==='admin'?'বাতিল':'Admin করুন'}</button></div>)}
      </div>}
    </section>}}
  </>;
}
