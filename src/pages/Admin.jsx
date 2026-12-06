import {useCallback,useEffect,useState} from 'react';
import {useAuth} from '../context/AuthContext.jsx';
import Navbar from '../components/Navbar';
import {apiFetch} from '../lib/api.js';
import './Admin.css';
export default function Admin(){
 const {user}=useAuth(),isAdmin=user?.role==='admin';
 const [applications,setApplications]=useState([]),[moderators,setModerators]=useState([]),[loading,setLoading]=useState(true),[moderatorsLoading,setModeratorsLoading]=useState(true);
 const [error,setError]=useState(''),[busyId,setBusyId]=useState(''),[moderatorEmail,setModeratorEmail]=useState(''),[moderatorBusy,setModeratorBusy]=useState(false);
 const load=useCallback(async()=>{setError('');try{const d=await apiFetch('/faculty/applications');setApplications(d.applications)}catch(e){setError(e.message)}finally{setLoading(false)}},[]);
 const loadModerators=useCallback(async()=>{if(!isAdmin){setModeratorsLoading(false);return}try{const d=await apiFetch('/admin/moderators');setModerators(d.moderators)}catch(e){setError(e.message)}finally{setModeratorsLoading(false)}},[isAdmin]);
 useEffect(()=>{load();loadModerators()},[load,loadModerators]);
 async function review(id,status){setBusyId(id);setError('');try{await apiFetch('/faculty/applications/'+id,{method:'PATCH',body:{status}});await load()}catch(e){setError(e.message)}finally{setBusyId('')}}
 async function addModerator(e){e.preventDefault();setModeratorBusy(true);setError('');try{await apiFetch('/admin/moderators',{method:'POST',body:{email:moderatorEmail}});setModeratorEmail('');await loadModerators()}catch(e){setError(e.message)}finally{setModeratorBusy(false)}}
 async function removeModerator(id){setBusyId(id);setError('');try{await apiFetch('/admin/moderators/'+id,{method:'DELETE'});await loadModerators()}catch(e){setError(e.message)}finally{setBusyId('')}}
 return <div className="admin-container"><Navbar/><main className="admin-main">
  <div className="admin-header"><h1>Faculty applications</h1><p>Review affiliation details before granting class creation access.</p></div>
  {error&&<p className="admin-error" role="alert">{error}</p>}
  {isAdmin&&<section className="admin-card moderator-management">
   <h2>Review team</h2><p className="moderator-help">Add trusted student accounts as moderators so they can share the faculty review queue. Use a dedicated account: moderator access is separate from faculty access. Moderators can review faculty requests, but cannot manage other moderators.</p>
   <form className="moderator-form" onSubmit={addModerator}><label htmlFor="moderator-email">Account email</label><input id="moderator-email" type="email" required value={moderatorEmail} onChange={e=>setModeratorEmail(e.target.value)} placeholder="person@example.com"/><button disabled={moderatorBusy}>{moderatorBusy?'Adding…':'Add moderator'}</button></form>
   {moderatorsLoading?<p>Loading moderators…</p>:<div className="moderator-list">{moderators.length===0?<p>No moderators added yet.</p>:moderators.map(m=><div className="moderator-row" key={m.id}><div><strong>{m.username}</strong><span>{m.email}</span></div><button disabled={busyId===m.id} onClick={()=>removeModerator(m.id)}>{busyId===m.id?'Removing…':'Remove'}</button></div>)}</div>}
  </section>}
  <h2 className="admin-section-title">Pending faculty requests</h2>
  {loading?<p>Loading applications…</p>:applications.length===0?<section className="admin-card"><h2>No pending applications</h2><p>New faculty requests will appear here.</p></section>:
   <div className="admin-faculty-list">{applications.map(a=><article className="admin-card admin-faculty-card" key={a.id}>
    <div className="admin-applicant"><div className="admin-avatar">{a.avatar_url?<img src={a.avatar_url} alt=""/>:(a.display_name||a.username).slice(0,1).toUpperCase()}</div><div><h2>{a.display_name||a.username}</h2><p>@{a.username} · {a.email}</p><time>{new Date(a.created_at).toLocaleString()}</time></div></div>
    <dl className="admin-faculty-details"><div><dt>Institution</dt><dd>{a.institution}</dd></div><div><dt>Department</dt><dd>{a.department}</dd></div><div><dt>Institutional email</dt><dd>{a.institutional_email}</dd></div><div className="verification-details"><dt>Verification details</dt><dd>{a.verification_details}</dd></div></dl>
    <div className="admin-application-actions"><button className="btn-approve" disabled={busyId===a.id} onClick={()=>review(a.id,'approved')}>{busyId===a.id?'Saving…':'Approve faculty'}</button><button className="btn-reject" disabled={busyId===a.id} onClick={()=>review(a.id,'rejected')}>Reject</button></div>
   </article>)}</div>}
 </main></div>;
}