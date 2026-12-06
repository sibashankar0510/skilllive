import { z } from 'zod';
import { query } from '../config/db.js';
import { AppError, notFound } from '../utils/http.js';
export const schemas={grant:z.object({email:z.string().trim().email().max(255)}),remove:z.object({})};
export async function list(_req,res){
 const {rows}=await query("SELECT id,username,email,created_at FROM users WHERE role='moderator' AND is_suspended=false ORDER BY username");
 res.json({moderators:rows});
}
export async function grant(req,res){
 const email=req.valid.body.email.toLowerCase();
 const {rows}=await query('SELECT id,username,email,role FROM users WHERE email=lower($1)',[email]);
 const target=rows[0];if(!target)throw notFound('Account. Ask this person to sign up first.');
 if(target.role==='moderator')return res.json({moderator:{id:target.id,username:target.username,email:target.email}});
 if(target.role!=='user')throw new AppError(409,'Only a student account can be made a moderator. Use a separate account for admin duties.');
 const updated=await query("UPDATE users SET role='moderator' WHERE id=$1 AND role='user' RETURNING id,username,email,created_at",[target.id]);
 if(!updated.rowCount)throw new AppError(409,'This account role changed. Refresh and try again.');
 res.status(201).json({moderator:updated.rows[0]});
}
export async function remove(req,res){
 const updated=await query("UPDATE users SET role='user' WHERE id=$1 AND role='moderator' RETURNING id,username,email",[req.params.id]);
 if(!updated.rowCount)throw notFound('Moderator');
 res.json({account:updated.rows[0],role:'user'});
}