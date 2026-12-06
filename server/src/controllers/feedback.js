import { z } from 'zod';
import { query } from '../config/db.js';
import { AppError, forbidden, notFound } from '../utils/http.js';
import { notify } from '../services/notifications.js';

export const schemas = { create: z.object({ classId: z.uuid(), rating: z.coerce.number().int().min(1).max(5), comment: z.string().trim().max(1000).default('') }) };

export async function create(req, res) {
  const { classId, rating, comment } = req.valid.body;
  const cls = (await query('SELECT id,title,host_id,status FROM classes WHERE id=$1', [classId])).rows[0];
  if (!cls) throw notFound('Class');
  if (cls.status !== 'completed') throw new AppError(409, 'Feedback opens after the class has ended.');
  if (cls.host_id === req.user.id) throw forbidden("You can't rate your own class.");
  const attended = await query('SELECT 1 FROM class_enrollments WHERE class_id=$1 AND user_id=$2', [classId, req.user.id]);
  if (!attended.rowCount) throw forbidden('Only students who joined this class can leave feedback.');
  const { rows } = await query(
    `INSERT INTO feedback(class_id,user_id,rating,comment) VALUES ($1,$2,$3,$4)
     ON CONFLICT (class_id,user_id) DO UPDATE SET rating=$3, comment=$4 RETURNING *`, [classId, req.user.id, rating, comment]);
  await notify(cls.host_id, { type: 'feedback', title: `New ${rating}★ rating for ${cls.title}`, body: comment.slice(0, 120), link: `/classes/${classId}` });
  res.status(201).json({ feedback: rows[0] });
}

export async function forClass(req, res) {
  const { rows } = await query(
    `SELECT f.id,f.rating,f.comment,f.created_at,p.display_name,p.avatar_url FROM feedback f JOIN profiles p ON p.user_id=f.user_id
      WHERE f.class_id=$1 ORDER BY f.created_at DESC LIMIT 50`, [req.params.classId]);
  const mine = (await query('SELECT rating,comment FROM feedback WHERE class_id=$1 AND user_id=$2', [req.params.classId, req.user.id])).rows[0] || null;
  const cls = (await query('SELECT id,title,status FROM classes WHERE id=$1', [req.params.classId])).rows[0];
  if (!cls) throw notFound('Class');
  res.json({ class: cls, feedback: rows, mine });
}
