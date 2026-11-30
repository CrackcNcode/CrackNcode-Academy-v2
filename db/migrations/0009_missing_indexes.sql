-- Forward-only migration: add missing foreign-key and hot-path query indexes.

CREATE INDEX IF NOT EXISTS lectures_provider_ref_idx ON lectures (video_provider, video_ref) WHERE video_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS course_items_section_idx ON course_items (section_id);
CREATE INDEX IF NOT EXISTS quiz_questions_question_idx ON quiz_questions (question_id);
CREATE INDEX IF NOT EXISTS quiz_attempts_course_idx ON quiz_attempts (course_id);
CREATE INDEX IF NOT EXISTS assignment_submissions_course_idx ON assignment_submissions (course_id);
CREATE INDEX IF NOT EXISTS submission_files_upload_idx ON submission_files (upload_id);
CREATE INDEX IF NOT EXISTS item_progress_item_idx ON item_progress (item_id);
CREATE INDEX IF NOT EXISTS notes_item_idx ON notes (item_id);
CREATE INDEX IF NOT EXISTS bookmarks_item_idx ON bookmarks (item_id);
CREATE INDEX IF NOT EXISTS roles_department_idx ON roles (department_id) WHERE department_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS video_playback_sessions_course_idx ON video_playback_sessions (course_id);
CREATE INDEX IF NOT EXISTS video_access_logs_item_created_idx ON video_access_logs (item_id, created_at DESC);
