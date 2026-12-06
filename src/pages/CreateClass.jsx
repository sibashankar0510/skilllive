import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { apiFetch } from '../lib/api.js';
import './CreateClass.css';

export default function CreateClass() {
  const navigate=useNavigate();
  const [form,setForm]=useState({title:'',skill:'',level:'beginner',description:'',date:'',time:'18:00',duration:'1'});
  const [error,setError]=useState('');const [busy,setBusy]=useState(false);
  const change=e=>setForm({...form,[e.target.name]:e.target.value});
  async function submit(e){
    e.preventDefault();setBusy(true);setError('');
    const startsAt=new Date(form.date+'T'+form.time);
    if(Number.isNaN(startsAt.getTime())||startsAt.getTime()<=Date.now()){setError('Choose a future date and time.');setBusy(false);return}
    try{
      await apiFetch('/classes',{method:'POST',body:{title:form.title,category:form.skill,level:form.level,description:form.description,sessionType:'instructor_led',startsAt:startsAt.toISOString(),durationMin:Number(form.duration)*60,maxParticipants:20}});
      navigate('/my-classes');
    }catch(err){setError(err.message)}finally{setBusy(false)}
  }
  return <div className="create-container"><div className="glow glow-1"></div><Navbar/><main className="create-main"><div className="create-card">
    <h1>Create a Live Class</h1><p>Share your skills with the community.</p>
    <form onSubmit={submit} className="create-form">
      <div className="form-group"><label htmlFor="title">Class Title</label><input id="title" name="title" required minLength={3} maxLength={120} placeholder="e.g., Intro to Python" value={form.title} onChange={change}/></div>
      <div className="form-row"><div className="form-group"><label htmlFor="skill">Skill Category</label><input id="skill" name="skill" required minLength={2} maxLength={40} placeholder="e.g., Coding" value={form.skill} onChange={change}/></div>
      <div className="form-group"><label htmlFor="level">Level</label><select id="level" name="level" value={form.level} onChange={change}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></div></div>
      <div className="form-group"><label htmlFor="description">Description</label><textarea id="description" name="description" rows="4" required maxLength={2000} placeholder="What will students learn?" value={form.description} onChange={change}></textarea></div>
      <div className="form-row"><div className="form-group"><label htmlFor="date">Date</label><input id="date" type="date" name="date" required value={form.date} onChange={change}/></div>
      <div className="form-group"><label htmlFor="time">Start time</label><input id="time" type="time" name="time" required value={form.time} onChange={change}/></div></div>
      <div className="form-group"><label htmlFor="duration">Duration (hours, 1–8)</label><input id="duration" type="number" name="duration" min="1" max="8" required value={form.duration} onChange={change}/></div>
      {error&&<p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="btn-primary submit-btn" disabled={busy}>{busy?'Publishing…':'Publish Class'}</button>
    </form>
  </div></main></div>
}