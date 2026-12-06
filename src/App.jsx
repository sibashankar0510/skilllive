import {BrowserRouter as Router,Routes,Route,Navigate,useLocation} from 'react-router-dom';
import {AuthProvider,useAuth} from './context/AuthContext.jsx';
import Home from './pages/Home';import Classroom from './pages/Classroom';import Explore from './pages/Explore';import ClassDetails from './pages/ClassDetails';
import CreateClass from './pages/CreateClass';import Feedback from './pages/Feedback';import Profile from './pages/Profile';import Leaderboard from './pages/Leaderboard';import MyClasses from './pages/MyClasses';import Admin from './pages/Admin';
import {Login,Register} from './pages/AuthPages.jsx';
function RequireAuth({children,roles,facultyMode=false}){
 const {user,loading,mode}=useAuth();const loc=useLocation();
 if(loading)return <div className="route-loading">Loading SkillLive…</div>;
 if(!user)return <Navigate to="/login" state={{from:loc.pathname}} replace/>;
 if(roles&&!roles.includes(user.role))return <Navigate to="/" replace/>;
 if(facultyMode&&mode!=='faculty')return <Navigate to="/" replace/>;
 return children;
}
function AppRoutes(){return <Routes>
 <Route path="/" element={<Home/>}/><Route path="/login" element={<Login/>}/><Route path="/register" element={<Register/>}/>
 <Route path="/classroom" element={<RequireAuth><Classroom/></RequireAuth>}/><Route path="/explore" element={<Explore/>}/><Route path="/class/:id" element={<ClassDetails/>}/>
 <Route path="/create" element={<RequireAuth roles={['faculty','admin']} facultyMode><CreateClass/></RequireAuth>}/><Route path="/feedback" element={<RequireAuth><Feedback/></RequireAuth>}/>
 <Route path="/profile" element={<RequireAuth><Profile/></RequireAuth>}/><Route path="/leaderboard" element={<Leaderboard/>}/>
 <Route path="/my-classes" element={<RequireAuth><MyClasses/></RequireAuth>}/><Route path="/admin" element={<RequireAuth roles={['admin','moderator']}><Admin/></RequireAuth>}/>
 <Route path="*" element={<Navigate to="/" replace/>}/>
 </Routes>}
function App(){return <AuthProvider><Router><AppRoutes/></Router></AuthProvider>}
export default App;