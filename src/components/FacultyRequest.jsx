import {useEffect,useState} from 'react';
import {apiFetch} from '../lib/api.js';
import './FacultyRequest.css';
export default function FacultyRequest({role}){
 const [application,setApplication]=useState(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [form,setForm]=useState({institution:'',department:'',institutionalEmail:'',verificationDetails:''});
 useEffect(()=>{let active=true;apiFetch('/faculty/application').then(d=>{if(active)setApplication(d.application)}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[]);
 const change=e=>setForm({...form,[e.target.name]:e.target.value});
 async function submit(e){e.preventDefault();setBusy(true);setError('');try{const d=await apiFetch('/faculty/applications',{method:'POST',body:form});setApplication(d.application)}catch(err){setError(err.message)}finally{setBusy(false)}}
 if(role==='faculty'||role==='admin')return <section className="faculty-request"><h2>Faculty access</h2><p>Your faculty privileges are active. Switch to Faculty Mode in the navigation bar to create classes.</p></section>;
 if(loading)return <section className="faculty-request"><h2>Faculty access</h2><p>Loading application status…</p></section>;
 return <section className="faculty-request"><h2>Teach on SkillLive</h2><p>Faculty access is reviewed by an administrator. Use your institutional email and provide enough information for the team to verify your affiliation.</p>
  {application?.status==='pending'&&<div className="faculty-status pending"><strong>Application under review</strong><span>{application.institution} · {application.department}</span><span>Submitted {new Date(application.created_at).toLocaleDateString()}</span></div>}
  {application?.status==='approved'&&<div className="faculty-status approved"><strong>Application approved</strong><span>Sign out, then log in using the Faculty option to activate Faculty Mode.</span></div>}
  {application?.status==='rejected'&&<div className="faculty-status rejected"><strong>Application not approved</strong><span>{application.reviewer_note||'Please check your details and submit a new application.'}</span></div>}
  {(!application||application.status==='rejected')&&<form className="faculty-request-form" onSubmit={submit}>
   <label>Institution / school<input name="institution" required minLength={3} maxLength={120} value={form.institution} onChange={change} placeholder="Your university or school"/></label>
   <label>Department<input name="department" required minLength={2} maxLength={80} value={form.department} onChange={change} placeholder="Department or subject area"/></label>
   <label>Institutional email<input type="email" name="institutionalEmail" required maxLength={255} value={form.institutionalEmail} onChange={change} placeholder="name@university.edu"/></label>
   <label>How can we verify your faculty role?<textarea name="verificationDetails" required minLength={20} maxLength={1500} rows={4} value={form.verificationDetails} onChange={change} placeholder="Share a public faculty profile link or explain how an administrator can verify your role."/></label>
   <small>Do not include passwords, government ID numbers, or private documents. An administrator will review this request.</small>
   {error&&<p className="faculty-error" role="alert">{error}</p>}<button className="faculty-submit" disabled={busy}>{busy?'Submitting…':'Submit for review'}</button>
  </form>}
  {error&&application?.status==='pending'&&<p className="faculty-error" role="alert">{error}</p>}
 </section>;
}