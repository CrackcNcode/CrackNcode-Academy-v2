-- Forward-only migration: add APPLICATION_DOC to upload_purpose enum for Join Our Team document uploads
ALTER TYPE upload_purpose ADD VALUE IF NOT EXISTS 'APPLICATION_DOC';
