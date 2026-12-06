import {useEffect,useState} from 'react';
import {Link,useNavigate,useParams} from 'react-router-dom';
import {useAuth} from '../context/AuthContext.jsx';
import {apiFetch} from '../lib/api.js';
import Navbar from '../components/Navbar';
import './ClassDetails.css';

const isUuid=value=>/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(value||'');
export default function ClassDetails(){
  const {id}=useParams();const {user}=useAuth();const navigate=useNavigate();
  const [item,setItem]=useState(null);const [loading,setLoading]=useState(false);const [error,setError]=useState('');const [notice,setNotice]=useState('');
  useEffect(()=>{
    if(!isUuid(id))return;
    if(!user){setError('Log in to view this class.');return}
    let active=true;setLoading(true);
    apiFetch('/classes/'+id).then(d=>{if(active)setItem(d.class)}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setLoading(false)});
    return()=>{active=false}
  },[id,user]);
  async function join(){
    if(!user){navigate('/login');return}
    setError('');setNotice('');
    try{await apiFetch('/classes/'+id+'/enroll',{method:'POST'});setNotice('Your place is saved.');}
    catch(e){if(e.message.includes('log in')||e.message.includes('Please log in'))navigate('/login');else setError(e.message)}
  }
  if(isUuid(id)){
    return <div className="details-container"><div className="glow glow-1"></div><Navbar/><main className="details-main">
      {loading&&<p>Loading class…</p>}{error&&!loading&&<p role="alert">{error} <Link to="/login">Log in</Link></p>}
      {item&&!loading&&<div className="details-content"><div className="details-info"><span className="level-badge">{item.level}</span><h1>{item.title}</h1>
        <p className="instructor">Taught by <strong>{item.host_name}</strong></p><p className="description">{item.description}</p>
        <div className="info-grid"><div className="info-item"><span>Date</span><p>{new Date(item.starts_at).toLocaleString()}</p></div><div className="info-item"><span>Duration</span><p>{item.duration_min} min</p></div><div className="info-item"><span>Seats</span><p>{item.enrolled_count} / {item.max_participants}</p></div></div>
      </div><div className="join-card"><h2>{item.status==='live'?'This class is live':'Ready to learn?'}</h2><p>{item.category} · {item.session_type.replaceAll('_',' ')}</p>
        {notice?<p role="status">{notice}</p>:item.is_host?<p>You are hosting this class.</p>:item.is_enrolled?<p>You are enrolled in this class.</p>:<button className="btn-primary join-btn" onClick={join}>Join Class</button>}
        {(item.is_host||item.is_enrolled||notice)&&<Link to={'/classroom?classId='+item.id} className="btn-primary join-btn">Open classroom</Link>}
        {error&&<p role="alert">{error}</p>}
      </div></div>}
    </main></div>;
  }
  return <div className="details-container"><div className="glow glow-1"></div><Navbar/><main className="details-main"><div className="details-content">
    <div className="details-info"><span className="level-badge">Beginner</span><h1>HTML &amp; CSS Masterclass</h1><p className="instructor">Taught by <strong>Prof. Sarah Jenkins</strong></p>
      <p className="description">Learn the fundamentals of web development. In this live session, we will build a responsive webpage from scratch using HTML5 and modern CSS. Perfect for absolute beginners!</p>
      <div className="info-grid"><div className="info-item"><span>Date</span><p>Tomorrow, 6:00 PM</p></div><div className="info-item"><span>Duration</span><p>1.5 Hours</p></div><div className="info-item"><span>Seats Left</span><p>12 out of 30</p></div></div>
    </div><div className="join-card"><h2>Ready to learn?</h2><p>Join the live classroom to interact with the instructor and other students.</p><Link to="/classroom" className="btn-primary join-btn">Join Class Now</Link></div>
  </div></main></div>;
}