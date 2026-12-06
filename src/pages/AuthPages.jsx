import {useState} from 'react';
import {Link,Navigate,useLocation,useNavigate} from 'react-router-dom';
import {useAuth} from '../context/AuthContext.jsx';
import AvatarPicker from '../components/AvatarPicker.jsx';
import './AuthPages.css';
function Shell({title,subtitle,children}){return <main className="auth-page"><section className="auth-card"><Link to="/" className="auth-brand">🔗 SkillLive</Link><h1>{title}</h1><p className="auth-subtitle">{subtitle}</p>{children}</section></main>}
export function Login(){
 const {user,loading,login}=useAuth();const nav=useNavigate();const loc=useLocation();
 const [identifier,setIdentifier]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[mode,setMode]=useState('student');
 if(!loading&&user)return <Navigate to="/" replace/>;
 async function submit(e){e.preventDefault();setBusy(true);setError('');try{await login({identifier,password},mode);nav(loc.state?.from||'/',{replace:true})}catch(err){setError(err.message)}finally{setBusy(false)}}
 return <Shell title={mode==='faculty'?'Faculty log in':'Welcome back'} subtitle={mode==='faculty'?'Use your approved SkillLive faculty account.':'Log in to your SkillLive account.'}>
  <div className="login-mode-switch" role="tablist" aria-label="Choose account type">
   <button type="button" role="tab" aria-selected={mode==='student'} className={mode==='student'?'selected':''} onClick={()=>{setMode('student');setError('')}}>Student</button>
   <button type="button" role="tab" aria-selected={mode==='faculty'} className={mode==='faculty'?'selected':''} onClick={()=>{setMode('faculty');setError('')}}>Faculty</button>
  </div>
  <form className="auth-form" onSubmit={submit}>
   <label>Email or username<input autoComplete="username" required value={identifier} onChange={e=>setIdentifier(e.target.value)}/></label>
   <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>
   {error&&<p className="auth-error" role="alert">{error}</p>}
   {mode==='faculty'&&<p className="faculty-login-note">Faculty login is available after an administrator approves your application. <Link to="/register">Create a student account</Link> first, then apply from your Profile page.</p>}
   <button className="auth-submit" disabled={busy}>{busy?(mode==='faculty'?'Checking access…':'Logging in…'):(mode==='faculty'?'Log in as Faculty':'Log in as Student')}</button>
  </form><p className="auth-switch">New to SkillLive? <Link to="/register">Create an account</Link></p>
 </Shell>;
}
export function Register(){
 const {user,loading,register}=useAuth();const nav=useNavigate();
 const [form,setForm]=useState({displayName:'',username:'',email:'',password:'',avatarUrl:''}),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 if(!loading&&user)return <Navigate to="/" replace/>;
 const update=(key,value)=>setForm(s=>({...s,[key]:value}));
 async function submit(e){e.preventDefault();setBusy(true);setError('');try{await register({...form,displayName:form.displayName||undefined,avatarUrl:form.avatarUrl||undefined});nav('/',{replace:true})}catch(err){setError(err.message)}finally{setBusy(false)}}
 return <Shell title="Create your account" subtitle="Join classes and share what you know."><form className="auth-form" onSubmit={submit}>
  <AvatarPicker value={form.avatarUrl} onChange={value=>update('avatarUrl',value)} label="Profile picture (optional)"/>
  <label>Display name<input maxLength={60} value={form.displayName} onChange={e=>update('displayName',e.target.value)}/></label>
  <label>Username<input required minLength={3} maxLength={30} pattern="[A-Za-z0-9_]{3,30}" autoComplete="username" value={form.username} onChange={e=>update('username',e.target.value)}/></label>
  <label>Email<input type="email" required autoComplete="email" value={form.email} onChange={e=>update('email',e.target.value)}/></label>
  <label>Password<input type="password" required minLength={8} maxLength={100} autoComplete="new-password" value={form.password} onChange={e=>update('password',e.target.value)}/></label>
  {error&&<p className="auth-error" role="alert">{error}</p>}<button className="auth-submit" disabled={busy}>{busy?'Creating account…':'Create account'}</button>
 </form><p className="auth-switch">Already registered? <Link to="/login">Log in</Link></p></Shell>;
}