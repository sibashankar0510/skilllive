const API_URL=(import.meta.env.VITE_API_URL||'http://localhost:4000').replace(/\/$/,'');
const TOKEN_KEY='skilllive_token';
export const getToken=()=>{try{return localStorage.getItem(TOKEN_KEY)}catch{return null}};
export const setToken=(token)=>{try{token?localStorage.setItem(TOKEN_KEY,token):localStorage.removeItem(TOKEN_KEY)}catch{}};
export async function apiFetch(path,{method='GET',body}={}){
  let response;
  try{response=await fetch(API_URL+'/api'+path,{method,headers:{'Content-Type':'application/json',...(getToken()?{Authorization:'Bearer '+getToken()}:{})},body:body===undefined?undefined:JSON.stringify(body)})}
  catch{throw new Error('Cannot reach the SkillLive server. Start the backend, then try again.')}
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||'Request failed ('+response.status+')');
  return data;
}