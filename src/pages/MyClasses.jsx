import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import Navbar from '../components/Navbar';
import {apiFetch} from '../lib/api.js';
import './MyClasses.css';
export default function MyClasses(){
  const [activeTab,setActiveTab]=useState('Upcoming');const [classes,setClasses]=useState([]);const [loading,setLoading]=useState(true);const [error,setError]=useState('');
  useEffect(()=>{let active=true;apiFetch('/classes/mine').then(d=>{if(active)setClasses(d.classes)}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[]);
  const visible=classes.filter(c=>activeTab==='Upcoming'?(c.status==='scheduled'||c.status==='live'):activeTab==='Joined'?c.relation==='participant':c.status==='completed');
  return <div className="myclasses-container"><div className="glow glow-1"></div><Navbar/><main className="myclasses-main">
    <div className="myclasses-header"><h1>My Classes</h1><p>Your classes saved to your SkillLive account.</p></div>
    <div className="myclasses-tabs" role="tablist">{['Upcoming','Joined','Completed'].map(tab=><button key={tab} role="tab" aria-selected={activeTab===tab} className={activeTab===tab?'tab active':'tab'} onClick={()=>setActiveTab(tab)}>{tab}</button>)}</div>
    {loading&&<p>Loading your classes…</p>}{error&&<p role="alert" className="classes-error">{error}</p>}
    {!loading&&!error&&!visible.length&&<div className="no-results"><h2>No classes here yet</h2><p>Create a class or join one from Explore.</p><Link to="/explore" className="btn-primary small-btn">Explore classes</Link></div>}
    {!loading&&!error&&visible.length>0&&<div className="class-list-grid">{visible.map(c=><div className="class-list-card" key={c.id}>
      <div className="list-card-image"><span className="live-badge">{c.status}</span></div>
      <div className="list-card-body"><h3>{c.title}</h3><p>{c.host_name} · {c.category} · {c.relation}</p>
        <div className="list-card-footer"><span>{new Date(c.starts_at).toLocaleString()} · {c.duration_min} min</span><Link to={'/class/'+c.id} className="btn-primary small-btn">{c.status==='live'?'Open class':'View class'}</Link></div>
      </div></div>)}</div>}
  </main></div>
}