ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('user','faculty','moderator','admin'));

CREATE TABLE faculty_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  institution VARCHAR(120) NOT NULL,
  department VARCHAR(80) NOT NULL,
  institutional_email VARCHAR(255) NOT NULL,
  verification_details VARCHAR(1500) NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  reviewer_id UUID REFERENCES users(id),
  reviewer_note VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX faculty_applications_one_pending_per_user_idx ON faculty_applications(user_id) WHERE status='pending';
CREATE INDEX faculty_applications_user_created_idx ON faculty_applications(user_id,created_at DESC);