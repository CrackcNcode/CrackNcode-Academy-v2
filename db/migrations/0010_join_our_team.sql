-- 0010_join_our_team.sql: Join Our Team (Recruitment & Applications, Documents, History, Notes, Onboarding Profiles)

CREATE TABLE IF NOT EXISTS recruitment_settings (
  id TEXT PRIMARY KEY,
  applications_open BOOLEAN NOT NULL DEFAULT true,
  type_configs JSONB NOT NULL DEFAULT '{}'::jsonb,
  max_file_size_bytes BIGINT NOT NULL DEFAULT 10485760,
  accepted_file_types JSONB NOT NULL DEFAULT '["application/pdf","image/jpeg","image/png","image/webp","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document"]'::jsonb,
  notify_on_status_change BOOLEAN NOT NULL DEFAULT true,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO recruitment_settings (id, applications_open, type_configs)
VALUES (
  'default',
  true,
  '{
    "TUTOR": {
      "enabled": true,
      "requireInterview": true,
      "instructions": "Share your academic background, subjects you can teach, and availability.",
      "instructionsBn": "আপনার শিক্ষাগত যোগ্যতা, যেসব বিষয় পড়াতে পারেন এবং সময়সূচি উল্লেখ করুন।",
      "confirmationMessage": "Thank you for applying as a Tutor! Our academic team will review your application.",
      "confirmationMessageBn": "টিউটর হিসেবে আবেদন করার জন্য ধন্যবাদ! আমাদের একাডেমিক টিম আপনার আবেদন পর্যালোচনা করবে।",
      "requiredFields": ["fullName", "email", "phone", "currentAddress", "institution", "department", "educationLevel", "qualification", "subjects", "classes", "curriculum", "experienceLevel", "teachingMode", "whyJoin", "shortIntro"],
      "defaultReviewerId": null
    },
    "INSTRUCTOR": {
      "enabled": true,
      "requireInterview": true,
      "instructions": "Tell us about your expertise and the course you would like to create on CrackNCode Academy.",
      "instructionsBn": "আপনার দক্ষতা এবং CrackNCode Academy-তে যে কোর্সটি তৈরি করতে চান সে সম্পর্কে জানান।",
      "confirmationMessage": "Thank you for applying as an Instructor! Our curriculum team will review your proposal.",
      "confirmationMessageBn": "ইন্সট্রাক্টর হিসেবে আবেদন করার জন্য ধন্যবাদ! আমাদের কারিকুলাম টিম আপনার প্রস্তাব পর্যালোচনা করবে।",
      "requiredFields": ["fullName", "email", "phone", "location", "professionalTitle", "education", "experience", "courseCategory", "proposedCourseTitle", "courseDescription", "topics", "targetAudience", "teachingLanguage", "courseFormat", "acceptedGuidelines", "acceptedReviewPolicy", "acceptedRevenueShare"],
      "defaultReviewerId": null
    },
    "AFFILIATE": {
      "enabled": true,
      "requireInterview": false,
      "instructions": "Share your audience channels and how you plan to promote CrackNCode Academy courses.",
      "instructionsBn": "আপনার অডিয়েন্স চ্যানেল এবং কীভাবে কোর্স প্রচার করবেন তা জানান।",
      "confirmationMessage": "Thank you for applying to the Affiliate Partner Program! We will notify you once reviewed.",
      "confirmationMessageBn": "অ্যাফিলিয়েট পার্টনার প্রোগ্রামে আবেদন করার জন্য ধন্যবাদ! পর্যালোচনার পর আপনাকে জানানো হবে।",
      "requiredFields": ["fullName", "email", "phone", "location", "affiliateType", "facebookUrl", "marketingExperience", "promotionMethods", "whyJoin", "promotionPlan", "acceptedTerms"],
      "defaultReviewerId": null
    },
    "CAMPUS_AMBASSADOR": {
      "enabled": true,
      "requireInterview": true,
      "instructions": "Tell us about your campus involvement, leadership experience, and community reach.",
      "instructionsBn": "আপনার ক্যাম্পাস কার্যক্রম, নেতৃত্বের অভিজ্ঞতা এবং শিক্ষার্থী নেটওয়ার্ক সম্পর্কে জানান।",
      "confirmationMessage": "Thank you for applying as a Campus Ambassador! Our community team will review your application.",
      "confirmationMessageBn": "ক্যাম্পাস অ্যাম্বাসেডর হিসেবে আবেদন করার জন্য ধন্যবাদ! আমাদের কমিউনিটি টিম আপনার আবেদন পর্যালোচনা করবে।",
      "requiredFields": ["fullName", "email", "phone", "university", "department", "currentYear", "campusLocation", "leadershipExperience", "weeklyHours", "preferredActivities", "whyJoin"],
      "defaultReviewerId": null
    }
  }'::jsonb
)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS applications (
  id TEXT PRIMARY KEY,
  application_code TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('TUTOR', 'INSTRUCTOR', 'AFFILIATE', 'CAMPUS_AMBASSADOR')),
  status TEXT NOT NULL CHECK (status IN ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'INFO_REQUIRED', 'APPROVED', 'REJECTED', 'WITHDRAWN')),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  form_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  assigned_reviewer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  interview_at TIMESTAMPTZ,
  interview_notes TEXT,
  interview_link TEXT,
  applicant_message TEXT,
  applicant_response TEXT,
  submitted_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ,
  decided_at TIMESTAMPTZ,
  decided_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_applications_active_unique
  ON applications (user_id, type)
  WHERE status NOT IN ('REJECTED', 'WITHDRAWN');

CREATE INDEX IF NOT EXISTS idx_applications_user_id ON applications (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_applications_type_status ON applications (type, status, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_applications_reviewer ON applications (assigned_reviewer_id) WHERE assigned_reviewer_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS application_documents (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  field_key TEXT NOT NULL,
  media_upload_id TEXT NOT NULL REFERENCES media_uploads(id) ON DELETE RESTRICT,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_application_documents_app ON application_documents (application_id);

CREATE TABLE IF NOT EXISTS application_status_history (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  applicant_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_application_history_app ON application_status_history (application_id, created_at ASC);

CREATE TABLE IF NOT EXISTS application_internal_notes (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_application_notes_app ON application_internal_notes (application_id, created_at DESC);

CREATE TABLE IF NOT EXISTS application_notifications (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  email_sent BOOLEAN NOT NULL DEFAULT false,
  email_mode TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_application_notifications_app ON application_notifications (application_id, created_at DESC);

CREATE TABLE IF NOT EXISTS tutor_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  application_id TEXT REFERENCES applications(id) ON DELETE SET NULL,
  subjects JSONB NOT NULL DEFAULT '[]'::jsonb,
  classes JSONB NOT NULL DEFAULT '[]'::jsonb,
  curriculum TEXT,
  teaching_mode TEXT,
  locations JSONB NOT NULL DEFAULT '[]'::jsonb,
  availability JSONB NOT NULL DEFAULT '{}'::jsonb,
  expected_rate TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED')),
  approved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS affiliate_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  application_id TEXT REFERENCES applications(id) ON DELETE SET NULL,
  referral_code TEXT NOT NULL UNIQUE,
  affiliate_type TEXT,
  commission_rate_bps INTEGER NOT NULL DEFAULT 1500,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED')),
  approved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS campus_ambassador_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  application_id TEXT REFERENCES applications(id) ON DELETE SET NULL,
  university TEXT,
  department TEXT,
  campus_location TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED')),
  approved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed granular RBAC permissions for Recruitment & Applications
INSERT INTO permissions (id, key, module, action, description)
VALUES
  ('perm_recruitment_view', 'recruitment.view', 'recruitment', 'view', 'View recruitment applications and dashboard'),
  ('perm_recruitment_review', 'recruitment.review', 'recruitment', 'review', 'Review applications, add internal notes, schedule interviews, and request info'),
  ('perm_recruitment_approve', 'recruitment.approve', 'recruitment', 'approve', 'Approve or reject recruitment applications and trigger onboarding'),
  ('perm_recruitment_settings', 'recruitment.settings', 'recruitment', 'settings', 'Configure recruitment application settings and availability')
ON CONFLICT (key) DO NOTHING;

-- Grant recruitment permissions to existing system admin / super-admin dynamic roles if present
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.slug IN ('super-admin', 'admin')
  AND p.module = 'recruitment'
ON CONFLICT DO NOTHING;
