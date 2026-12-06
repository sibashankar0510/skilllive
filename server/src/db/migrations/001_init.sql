CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$ LANGUAGE plpgsql;

-- ───────── users & profiles ─────────
CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username      VARCHAR(30) NOT NULL UNIQUE,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          VARCHAR(12) NOT NULL DEFAULT 'user' CHECK (role IN ('user','moderator','admin')),
  is_suspended  BOOLEAN NOT NULL DEFAULT false,
  reset_token_hash TEXT,
  reset_token_expires TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE profiles (
  user_id       UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name  VARCHAR(60) NOT NULL,
  avatar_url    TEXT,
  bio           VARCHAR(300) NOT NULL DEFAULT '',
  interests     TEXT[] NOT NULL DEFAULT '{}',
  learning_goals VARCHAR(500) NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE skills (
  id    SERIAL PRIMARY KEY,
  name  VARCHAR(40) NOT NULL UNIQUE,
  category VARCHAR(40) NOT NULL DEFAULT 'General'
);
CREATE TABLE user_skills (
  user_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  skill_id INT  NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, skill_id)
);

CREATE TABLE user_blocks (
  blocker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

-- ───────── study groups ─────────
CREATE TABLE study_groups (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        VARCHAR(80) NOT NULL,
  description VARCHAR(600) NOT NULL DEFAULT '',
  category    VARCHAR(40) NOT NULL DEFAULT 'General',
  is_private  BOOLEAN NOT NULL DEFAULT false,
  owner_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  max_members INT NOT NULL DEFAULT 50 CHECK (max_members BETWEEN 2 AND 500),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_groups_public ON study_groups(is_private, created_at DESC);

CREATE TABLE group_members (
  group_id  UUID NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  user_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role      VARCHAR(10) NOT NULL DEFAULT 'member' CHECK (role IN ('owner','admin','member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX idx_group_members_user ON group_members(user_id);

CREATE TABLE group_resources (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id   UUID NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      VARCHAR(120) NOT NULL,
  url        TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_group_resources_group ON group_resources(group_id, created_at DESC);

-- ───────── classes ─────────
CREATE TABLE classes (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  group_id     UUID REFERENCES study_groups(id) ON DELETE CASCADE,
  title        VARCHAR(120) NOT NULL,
  description  VARCHAR(2000) NOT NULL DEFAULT '',
  category     VARCHAR(40) NOT NULL DEFAULT 'General',
  level        VARCHAR(12) NOT NULL DEFAULT 'beginner' CHECK (level IN ('beginner','intermediate','advanced')),
  session_type VARCHAR(20) NOT NULL DEFAULT 'instructor_led'
               CHECK (session_type IN ('instructor_led','collaborative','discussion','practice')),
  starts_at    TIMESTAMPTZ NOT NULL,
  duration_min INT NOT NULL DEFAULT 60 CHECK (duration_min BETWEEN 10 AND 480),
  max_participants INT NOT NULL DEFAULT 20 CHECK (max_participants BETWEEN 2 AND 100),
  thumbnail_url TEXT,
  status       VARCHAR(10) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','live','completed','cancelled')),
  reminder_sent BOOLEAN NOT NULL DEFAULT false,
  started_at   TIMESTAMPTZ,
  ended_at     TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_classes_status_start ON classes(status, starts_at);
CREATE INDEX idx_classes_host ON classes(host_id);
CREATE INDEX idx_classes_category ON classes(category);

CREATE TABLE class_enrollments (
  class_id   UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (class_id, user_id)
);
CREATE INDEX idx_enrollments_user ON class_enrollments(user_id);

-- ───────── rooms (chat + live session container; one per class or group) ─────────
CREATE TABLE rooms (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind       VARCHAR(8) NOT NULL CHECK (kind IN ('class','group')),
  class_id   UUID UNIQUE REFERENCES classes(id) ON DELETE CASCADE,
  group_id   UUID UNIQUE REFERENCES study_groups(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((kind='class' AND class_id IS NOT NULL AND group_id IS NULL)
      OR (kind='group' AND group_id IS NOT NULL AND class_id IS NULL))
);

CREATE TABLE room_participants (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id   UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  left_at   TIMESTAMPTZ,
  can_publish BOOLEAN NOT NULL DEFAULT false,
  can_share_screen BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX idx_room_participants_room ON room_participants(room_id, left_at);
CREATE INDEX idx_room_participants_user ON room_participants(user_id);

CREATE TABLE room_permissions (
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  can_publish BOOLEAN NOT NULL DEFAULT true,
  can_share_screen BOOLEAN NOT NULL DEFAULT false,
  is_removed BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (room_id, user_id)
);

CREATE TABLE messages (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id    UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       VARCHAR(12) NOT NULL DEFAULT 'text' CHECK (kind IN ('text','announcement')),
  body       VARCHAR(2000) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_messages_room_time ON messages(room_id, created_at DESC);

-- ───────── notifications, invitations, feedback, reports ─────────
CREATE TABLE notifications (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       VARCHAR(30) NOT NULL,
  title      VARCHAR(160) NOT NULL,
  body       VARCHAR(400) NOT NULL DEFAULT '',
  link       VARCHAR(300),
  is_read    BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_notifications_user ON notifications(user_id, is_read, created_at DESC);

CREATE TABLE invitations (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id   UUID NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  max_uses   INT NOT NULL DEFAULT 25,
  uses       INT NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked    BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE feedback (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id   UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating     INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment    VARCHAR(1000) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (class_id, user_id)
);

CREATE TABLE reports (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type VARCHAR(10) NOT NULL CHECK (target_type IN ('user','message','class','group')),
  target_id   UUID NOT NULL,
  reason      VARCHAR(30) NOT NULL,
  details     VARCHAR(1000) NOT NULL DEFAULT '',
  status      VARCHAR(12) NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved','dismissed')),
  moderator_id UUID REFERENCES users(id) ON DELETE SET NULL,
  moderator_note VARCHAR(1000),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_reports_status ON reports(status, created_at DESC);

-- updated_at triggers
CREATE TRIGGER t_users_u BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER t_profiles_u BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER t_groups_u BEFORE UPDATE ON study_groups FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER t_classes_u BEFORE UPDATE ON classes FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER t_reports_u BEFORE UPDATE ON reports FOR EACH ROW EXECUTE FUNCTION set_updated_at();
