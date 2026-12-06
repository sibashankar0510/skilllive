import {createContext,useCallback,useContext,useEffect,useMemo,useState} from 'react';
import {apiFetch,getToken,setToken} from '../lib/api.js';
const AuthContext=createContext(null);
export const useAuth=()=>useContext(AuthContext);
const canTeach=(user)=>['faculty','admin'].includes(user?.role);
function storeMode(value){try{localStorage.setItem('skilllive_mode',value)}catch{}}
export function AuthProvider({children}){
 const [user,setUser]=useState(null),[loading,setLoading]=useState(true),[mode,setModeState]=useState('student');
 const logout=useCallback(()=>{setToken(null);setUser(null);setModeState('student');storeMode('student')},[]);
 const updateUser=useCallback((patch)=>setUser(current=>current?({...current,...patch}):current),[]);
 const switchMode=useCallback(()=>{if(!canTeach(user))return;const next=mode==='faculty'?'student':'faculty';setModeState(next);storeMode(next)},[user,mode]);
 useEffect(()=>{
  if(!getToken()){setModeState('student');setLoading(false);return}
  apiFetch('/auth/me').then(d=>{setUser(d.user);let saved='student';try{saved=localStorage.getItem('skilllive_mode')||'student'}catch{};const next=canTeach(d.user)&&saved==='faculty'?'faculty':'student';setModeState(next);storeMode(next)})
   .catch(()=>{setToken(null);setModeState('student')}).finally(()=>setLoading(false));
 },[]);
 const authenticate=useCallback(async(path,credentials,requestedMode='student')=>{
  const body=path==='/auth/login'?{...credentials,mode:requestedMode}:credentials;
  const d=await apiFetch(path,{method:'POST',body});setToken(d.token);setUser(d.user);
  const next=canTeach(d.user)&&requestedMode==='faculty'?'faculty':'student';setModeState(next);storeMode(next);return d.user;
 },[]);
 const value=useMemo(()=>({user,loading,mode,login:(c,m)=>authenticate('/auth/login',c,m||'student'),register:(d)=>authenticate('/auth/register',d,'student'),logout,updateUser,switchMode}),[user,loading,mode,authenticate,logout,updateUser,switchMode]);
 return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}