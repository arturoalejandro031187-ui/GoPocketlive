-- ═══════════════════════════════════════════════════════════════════════════════
-- GoPocket Live: Meeting Tools Tables (Q&A, Polls)
-- ═══════════════════════════════════════════════════════════════════════════════

-- Q&A items for live sessions
CREATE TABLE IF NOT EXISTS live_qa_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL,
  user_id UUID NOT NULL,
  user_name TEXT DEFAULT 'Anónimo',
  question TEXT NOT NULL,
  is_answered BOOLEAN DEFAULT FALSE,
  is_pinned BOOLEAN DEFAULT FALSE,
  answer TEXT,
  upvotes INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Polls for live sessions
CREATE TABLE IF NOT EXISTS live_polls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL,
  question TEXT NOT NULL,
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Poll votes (one vote per user per poll)
CREATE TABLE IF NOT EXISTS live_poll_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id UUID NOT NULL REFERENCES live_polls(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  option_index INT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(poll_id, user_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_qa_session ON live_qa_items(session_id);
CREATE INDEX IF NOT EXISTS idx_polls_session ON live_polls(session_id);
CREATE INDEX IF NOT EXISTS idx_poll_votes_poll ON live_poll_votes(poll_id);

-- RLS policies
ALTER TABLE live_qa_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE live_polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE live_poll_votes ENABLE ROW LEVEL SECURITY;

-- Everyone can read Q&A and polls for any session
CREATE POLICY "qa_read" ON live_qa_items FOR SELECT USING (true);
CREATE POLICY "polls_read" ON live_polls FOR SELECT USING (true);
CREATE POLICY "votes_read" ON live_poll_votes FOR SELECT USING (true);

-- Authenticated users can insert Q&A questions
CREATE POLICY "qa_insert" ON live_qa_items FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Authenticated users can vote
CREATE POLICY "votes_insert" ON live_poll_votes FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Anyone authenticated can create/update polls (host will be validated at API level)
CREATE POLICY "polls_insert" ON live_polls FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "polls_update" ON live_polls FOR UPDATE USING (auth.uid() IS NOT NULL);

-- Host can update Q&A items (answer, pin, etc.)
CREATE POLICY "qa_update" ON live_qa_items FOR UPDATE USING (auth.uid() IS NOT NULL);

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE live_qa_items;
ALTER PUBLICATION supabase_realtime ADD TABLE live_polls;
ALTER PUBLICATION supabase_realtime ADD TABLE live_poll_votes;
