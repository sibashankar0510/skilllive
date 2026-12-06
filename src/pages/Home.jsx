import {Link} from 'react-router-dom';
import {useAuth} from '../context/AuthContext.jsx';
import Navbar from '../components/Navbar';
import './Home.css';
const classes=[{id:1,title:'Python',rating:4.9,color:'#3b82f6'},{id:2,title:'Graphic Design',rating:4.8,color:'#ec4899'},{id:3,title:'Public Speaking',rating:4.7,color:'#8b5cf6'}];
export default function Home(){
 const {user,mode,switchMode}=useAuth();const canTeach=['faculty','admin'].includes(user?.role);
 let action;
 if(canTeach&&mode==='faculty')action=<Link to="/create" className="btn-secondary">Create a Class</Link>;
 else if(canTeach)action=<button type="button" className="btn-secondary" onClick={switchMode}>Switch to Faculty Mode</button>;
 else action=<Link to={user?'/profile':'/register'} className="btn-secondary">{user?'Apply to Teach':'Become Faculty'}</Link>;
 return <div className="home-container"><div className="glow glow-1"></div><div className="glow glow-2"></div><Navbar/>
  <main className="hero"><h1 className="hero-title">Discover Your Next <br/><span className="gradient-text">Passion, Learn Live</span></h1><div className="hero-buttons"><Link to="/explore" className="btn-primary">Explore Classes</Link>{action}</div></main>
  <section className="classes-section" id="classes-section"><h2>Live &amp; Upcoming Classes</h2><div className="classes-grid">{classes.map(item=><Link to="/explore" key={item.id} className="class-card"><div className="card-image" style={{background:'linear-gradient(45deg, '+item.color+'44, #000)'}}><span className="live-badge">🔴 LIVE</span></div><div className="card-footer"><h3>{item.title}</h3><span className="rating">⭐ {item.rating}</span></div></Link>)}</div></section>
 </div>
}