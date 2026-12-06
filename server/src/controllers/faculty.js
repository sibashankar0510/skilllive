import { z } from 'zod';
import { query, tx } from '../config/db.js';
import { AppError, notFound } from '../utils/http.js';
export const schemas = {
  apply: z.object({institution:z.string().trim().min(3).max(120),department:z.string().trim().min(2).max(80),institutionalEmail:z.string().trim().email().max(255),verificationDetails:z.string().trim().min(20).max(1500)}),
  review: z.object({status:z.enum(['approved','rejected']),note:z.string().trim().max(500).optional()}),
};
export async function mine(req,res) {
  const {rows}=await query("SELECT id,institution,department,institutional_email,verification_details,status,reviewer_note,created_at,reviewed_at FROM faculty_applications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1",[req.user.id]);
  res.json({application:rows[0]||null});
}
export async function apply(req,res) {
  const d=req.valid.body;
  if(req.user.role!=='user') throw new AppError(409,'This account cannot submit a faculty application.');
  const pending=await query("SELECT id FROM faculty_applications WHERE user_id=$1 AND status='pending'",[req.user.id]);
  if(pending.rowCount) throw new AppError(409,'Your faculty application is already waiting for review.');
  const sql="INSERT INTO faculty_applications(user_id,institution,department,institutional_email,verification_details) VALUES ($1,$2,$3,$4,$5) RETURNING id,institution,department,institutional_email,verification_details,status,reviewer_note,created_at,reviewed_at";
  const {rows}=await query(sql,[req.user.id,d.institution,d.department,d.institutionalEmail,d.verificationDetails]);
  res.status(201).json({application:rows[0]});
}
export async function queue(_req,res) {
  const sql="SELECT a.id,a.institution,a.department,a.institutional_email,a.verification_details,a.status,a.created_at,u.username,p.display_name,u.email,p.avatar_url FROM faculty_applications a JOIN users u ON u.id=a.user_id JOIN profiles p ON p.user_id=u.id WHERE a.status='pending' ORDER BY a.created_at ASC LIMIT 100";
  const {rows}=await query(sql);res.json({applications:rows});
}
export async function review(req,res) {
  const result=await tx(async(c)=>{
    const app=(await c.query('SELECT * FROM faculty_applications WHERE id=$1 FOR UPDATE',[req.params.id])).rows[0];
    if(!app) throw notFound('Faculty application');
    if(app.status!=='pending') throw new AppError(409,'This application has already been reviewed.');
    const {status,note}=req.valid.body;
    await c.query('UPDATE faculty_applications SET status=$2,reviewer_id=$3,reviewer_note=$4,reviewed_at=now() WHERE id=$1',[app.id,status,req.user.id,note||null]);
    if(status==='approved') await c.query("UPDATE users SET role='faculty' WHERE id=$1 AND role='user'",[app.user_id]);
    return {id:app.id,status};
  });
  res.json({application:result});
}