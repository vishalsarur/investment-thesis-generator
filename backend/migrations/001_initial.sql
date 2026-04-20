-- =====================================================
-- Investment Thesis Generator — Initial DB Migration
-- =====================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255),
    oauth_provider VARCHAR(50),   -- 'google', 'linkedin', or NULL for email/password
    oauth_id VARCHAR(255),
    name VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_oauth ON users(oauth_provider, oauth_id);

-- Uploads table
CREATE TABLE IF NOT EXISTS uploads (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    s3_key VARCHAR(500) NOT NULL,
    filename VARCHAR(255) NOT NULL,
    file_size_bytes BIGINT,
    slide_count INTEGER,
    uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    status VARCHAR(50) DEFAULT 'uploaded',
    -- status: uploaded | extracting | analyzing | generating | completed | failed
    error_message TEXT,
    processing_started_at TIMESTAMP WITH TIME ZONE,
    processing_completed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_uploads_user_id ON uploads(user_id);
CREATE INDEX idx_uploads_status ON uploads(status);

-- Reports table
CREATE TABLE IF NOT EXISTS reports (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    upload_id UUID NOT NULL REFERENCES uploads(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    s3_key VARCHAR(500),
    startup_name VARCHAR(255),
    overall_score INTEGER CHECK (overall_score >= 0 AND overall_score <= 100),
    recommendation VARCHAR(20) CHECK (recommendation IN ('Strong Buy', 'Hold', 'Pass')),
    confidence_score INTEGER CHECK (confidence_score >= 0 AND confidence_score <= 100),
    strengths JSONB,      -- array of strings
    weaknesses JSONB,     -- array of strings
    recommendations_text TEXT,
    generated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    pdf_filename VARCHAR(255),
    download_expiry TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_reports_upload_id ON reports(upload_id);
CREATE INDEX idx_reports_user_id ON reports(user_id);
CREATE INDEX idx_reports_generated_at ON reports(generated_at DESC);

-- Analysis history table (one row per category per report)
CREATE TABLE IF NOT EXISTS analysis_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    category VARCHAR(100) NOT NULL,
    score NUMERIC(4,1) CHECK (score >= 0 AND score <= 10),
    weight_percent NUMERIC(4,1),
    feedback TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_analysis_history_report_id ON analysis_history(report_id);

-- Upload rate limiting table
CREATE TABLE IF NOT EXISTS upload_rate_limits (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    upload_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_rate_limits_user_time ON upload_rate_limits(user_id, upload_at);

-- =====================================================
-- Seed: Category weights reference table
-- =====================================================
CREATE TABLE IF NOT EXISTS category_weights (
    category VARCHAR(100) PRIMARY KEY,
    weight_percent NUMERIC(4,1) NOT NULL,
    display_name VARCHAR(150) NOT NULL
);

INSERT INTO category_weights (category, display_name, weight_percent) VALUES
    ('problem_statement',    'Problem Statement',       10.0),
    ('solution_product',     'Solution / Product',      15.0),
    ('market_opportunity',   'Market Opportunity',      20.0),
    ('business_model',       'Business Model',          15.0),
    ('competitive_landscape','Competitive Landscape',   10.0),
    ('team',                 'Team',                    15.0),
    ('traction_milestones',  'Traction / Milestones',   10.0),
    ('financial_projections','Financial Projections',   10.0),
    ('clarity_presentation', 'Clarity & Presentation',   5.0)
ON CONFLICT DO NOTHING;

-- =====================================================
-- Helper: updated_at trigger
-- =====================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
