import { useEffect,useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../lib/api.js';
import Navbar from '../components/Navbar';
import './Explore.css';

const demoClasses=[
{id:1,title:'Python',skill:'Coding',level:'Beginner',rating:4.9,color:'#3b82f6'},
{id:2,title:'Graphic Design',skill:'Design',level:'Intermediate',rating:4.8,color:'#ec4899'},
{id:3,title:'Public Speaking',skill:'Soft Skills',level:'Beginner',rating:4.7,color:'#8b5cf6'},
{id:4,title:'HTML & CSS',skill:'Coding',level:'Beginner',rating:4.6,color:'#f97316'},
{id:5,title:'Video Editing',skill:'Design',level:'Advanced',rating:4.9,color:'#10b981'},
{id:6,title:'Excel Mastery',skill:'Productivity',level:'Intermediate',rating:4.5,color:'#14b8a6'}];
const colorFor=name=>['#a855f7','#ec4899','#3b82f6','#f97316','#10b981'][(name||'').length%5];

export default function Explore(){
  const {user}=useAuth();const [classes,setClasses]=useState(demoClasses);const [loading,setLoading]=useState(false);const [error,setError]=useState('');
  const [searchTerm,setSearchTerm]=useState('');const [levelFilter,setLevelFilter]=useState('All');
  useEffect(()=>{
    if(!user){setClasses(demoClasses);setError('');return}
    let active=true;setLoading(true);
    apiFetch('/classes?status=all').then(data=>{if(active)setClasses(data.classes.map(item=>({id:item.id,title:item.title,skill:item.category,level:item.level[0].toUpperCase()+item.level.slice(1),rating:item.avg_rating,color:colorFor(item.category)})))})
      .catch(err=>{if(active){setClasses([]);setError(err.message)}}).finally(()=>{if(active)setLoading(false)});
    return()=>{active=false}
  },[user]);
  const filtered=classes.filter(item=>(item.title+' '+item.skill).toLowerCase().includes(searchTerm.toLowerCase())&&(levelFilter==='All'||item.level===levelFilter));
  return <div className="explore-container"><div className="glow glow-1"></div><div className="glow glow-2"></div><Navbar/>
    <main className="explore-main"><div className="explore-header"><h1>Explore Classes</h1><p>Find your next skill to master.</p></div>
      <div className="filter-bar"><input type="text" placeholder="🔍 Search by title or skill..." className="search-input" value={searchTerm} onChange={e=>setSearchTerm(e.target.value)}/>
        <select className="level-select" value={levelFilter} onChange={e=>setLevelFilter(e.target.value)}><option value="All">All Levels</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select>
      </div>
      {loading&&<p className="explore-state">Loading classes…</p>}{error&&<p className="explore-error" role="alert">{error}</p>}
      {!loading&&!error&&filtered.length===0?<div className="no-results"><h2>No classes found 🕵️‍♂️</h2><p>Try different filters, or create a class.</p></div>:!loading&&!error&&<div className="classes-grid">{filtered.map(item=><Link to={'/class/'+item.id} key={item.id} className="class-card">
        <div className="card-image" style={{background:'linear-gradient(45deg, '+item.color+'44, #000)'}}><span className="level-badge">{item.level}</span></div>
        <div className="card-footer"><div><h3>{item.title}</h3><span className="skill-text">{item.skill}</span></div><span className="rating">⭐ {item.rating||'New'}</span></div>
      </Link>)}</div>}
    </main>
  </div>
}