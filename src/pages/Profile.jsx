import {useState} from 'react';
import {useAuth} from '../context/AuthContext.jsx';
import {apiFetch} from '../lib/api.js';
import AvatarPicker from '../components/AvatarPicker.jsx';
import Navbar from '../components/Navbar';
import FacultyRequest from '../components/FacultyRequest.jsx';
import './Profile.css';
export default function Profile(){
 const {user,updateUser}=useAuth();const [activeTab,setActiveTab]=useState('Joined');
 const [editing,setEditing]=useState(false),[displayName,setDisplayName]=useState(user?.displayName||''),[avatarUrl,setAvatarUrl]=useState(user?.avatarUrl||'');
 const [error,setError]=useState(''),[saved,setSaved]=useState(''),[busy,setBusy]=useState(false);const name=user?.displayName||user?.username||'SkillLive learner';
 async function saveProfile(e){e.preventDefault();setBusy(true);setError('');setSaved('');try{const data=await apiFetch('/users/me',{method:'PATCH',body:{displayName:displayName.trim(),avatarUrl}});updateUser({displayName:data.profile.display_name,avatarUrl:data.profile.avatar_url});setEditing(false);setSaved('Profile updated.')}catch(err){setError(err.message)}finally{setBusy(false)}}
 function edit(){setDisplayName(user?.displayName||'');setAvatarUrl(user?.avatarUrl||'');setError('');setSaved('');setEditing(v=>!v)}
 return <div className="profile-container"><Navbar/><main className="profile-main"><div className="profile-wrapper">
  <div className="cover-banner"><div className="banner-overlay"></div></div>
  <div className="profile-header">
   {user?.avatarUrl?<img src={user.avatarUrl} alt={name+' profile'} className="profile-avatar"/>:<div className="profile-avatar profile-avatar-placeholder" aria-label="No profile photo">👤</div>}
   <div className="header-info"><div className="name-row"><h1>{name}</h1><span className="verified-badge">{user?.role||'user'}</span></div><p className="handle">@{user?.username} · {user?.email}</p><p className="bio">Welcome to your SkillLive profile. Create a class or join a session to start learning with the community.</p></div>
   <div className="profile-edit-action"><button type="button" className="profile-edit-button" onClick={edit}>{editing?'Cancel':'Edit profile'}</button></div>
  </div>
  {editing&&<form className="profile-edit-form" onSubmit={saveProfile}><AvatarPicker value={avatarUrl} onChange={setAvatarUrl}/>
   <label className="profile-name-field">Display name<input value={displayName} onChange={e=>setDisplayName(e.target.value)} maxLength={60} required/></label>
   {error&&<p className="auth-error" role="alert">{error}</p>}
   <div className="profile-edit-buttons"><button className="profile-save-button" disabled={busy}>{busy?'Saving…':'Save changes'}</button><button type="button" className="profile-cancel-button" onClick={()=>setEditing(false)}>Cancel</button></div>
  </form>}
  {saved&&<p className="profile-saved" role="status">{saved}</p>}
  <FacultyRequest role={user?.role}/>
  <div className="stats-bar"><div className="stat"><span>—</span> Classes Joined</div><div className="stat"><span>—</span> Classes Created</div><div className="stat"><span>—</span> Star Points</div><div className="stat"><span>—</span> Avg. Rating</div></div>
  <div className="profile-tabs">{['Joined','Created','Badges'].map(tab=><button key={tab} className={activeTab===tab?'tab active':'tab'} onClick={()=>setActiveTab(tab)}>{tab==='Joined'?'Joined Classes':tab==='Created'?'Created Classes':'Badges'}</button>)}</div>
  <div className="profile-content"><div className="bento-grid"><div className="bento-card large"><h3>{activeTab==='Joined'?'Your learning activity':activeTab==='Created'?'Your hosted classes':'Earned badges'}</h3><p>Your account is connected. Create a class or join a session to build your SkillLive activity.</p></div><div className="bento-card"><h3>Account</h3><p>@{user?.username}</p></div></div></div>
 </div></main></div>
}