import {Link} from 'react-router-dom';
import {useAuth} from '../context/AuthContext.jsx';
import './Navbar.css';
export default function Navbar(){
 const {user,logout,mode,switchMode}=useAuth();const canTeach=['faculty','admin'].includes(user?.role);
 return <nav className="navbar">
  <Link to="/" className="nav-logo" aria-label="SkillLive home"><span className="logo-icon">🔗</span> SkillLive</Link>
  <div className="nav-links"><Link to="/">Home</Link><Link to="/explore">Explore</Link>{canTeach&&mode==='faculty'&&<Link to="/create">Create Class</Link>}<Link to="/my-classes">My Classes</Link><Link to="/leaderboard">Leaderboard</Link>{user&&<Link to="/profile">Profile</Link>}{['admin','moderator'].includes(user?.role)&&<Link to="/admin">Admin</Link>}</div>
  <div className="nav-actions">{user?<><span className="nav-user">{user.displayName||user.username}</span>{canTeach&&<button type="button" className="role-btn faculty-mode-toggle" onClick={switchMode}>Switch to {mode==='faculty'?'Student':'Faculty'} Mode</button>}<button className="role-btn" onClick={logout}>Log out</button></>:<><Link className="role-btn" to="/login">Log in</Link><Link className="role-btn nav-register" to="/register">Sign up</Link></>}
   <button className="icon-btn" aria-label="Scroll to top" title="Scroll to top" onClick={()=>window.scrollTo({top:0,behavior:'smooth'})}>⬆</button>
   <button className="icon-btn" aria-label="Scroll to bottom" title="Scroll to bottom" onClick={()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:'smooth'})}>⬇</button>
  </div>
 </nav>
}