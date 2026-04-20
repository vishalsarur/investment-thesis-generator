const express = require('express');
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const axios = require('axios');
const FormData = require('form-data');
const pool = require('../config/database');
const { authenticate } = require('../middleware/auth');
const s3Service = require('../services/s3Service');
const llmService = require('../services/llmService');
const pdfService = require('../services/pdfService');
const emailService = require('../services/emailService');

const router = express.Router();

// Multer — in-memory storage, 50MB limit
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
  fileFilter: (req, file, cb) => {
    const allowed = [
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ];
    const ext = file.originalname.toLowerCase();
    if (!ext.endsWith('.ppt') && !ext.endsWith('.pptx')) {
      return cb(new Error('Only .ppt and .pptx files are accepted'), false);
    }
    cb(null, true);
  },
});

// Per-user rate limit: 5 uploads per hour
const uploadRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  keyGenerator: (req) => req.user?.id || req.ip,
  message: { error: 'Upload limit exceeded. Maximum 5 uploads per hour.', code: 'RATE_LIMIT_EXCEEDED' },
  standardHeaders: true,
  legacyHeaders: false,
});

// POST /upload
router.post('/upload', authenticate, uploadRateLimit, upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded', code: 'NO_FILE' });
  }

  const file = req.file;
  const userId = req.user.id;
  let uploadId = null;
  const startTime = Date.now();

  try {
    // 1. Save upload record
    const uploadResult = await pool.query(
      `INSERT INTO uploads (user_id, s3_key, filename, file_size_bytes, status, processing_started_at)
       VALUES ($1, 'pending', $2, $3, 'uploading', NOW()) RETURNING id`,
      [userId, file.originalname, file.size]
    );
    uploadId = uploadResult.rows[0].id;

    // Respond immediately with uploadId for polling
    res.status(202).json({
      message: 'Upload received, processing started',
      upload_id: uploadId,
    });

    // ── ASYNC PROCESSING PIPELINE ──────────────────────────────────
    processUpload(file, userId, uploadId, req.user, startTime).catch(async (err) => {
      console.error('Processing failed:', err.message);
      await pool.query(
        `UPDATE uploads SET status = 'failed', error_message = $1 WHERE id = $2`,
        [err.message, uploadId]
      );
    });

  } catch (err) {
    if (uploadId) {
      await pool.query(`UPDATE uploads SET status = 'failed', error_message = $1 WHERE id = $2`, [err.message, uploadId]);
    }
    // Already responded 202, so just log
    console.error('Upload initiation error:', err.message);
  }
});

// GET /upload/:upload_id/status — poll processing status
router.get('/upload/:upload_id/status', authenticate, async (req, res) => {
  try {
    const { upload_id } = req.params;
    const result = await pool.query(
      `SELECT u.id, u.status, u.error_message, u.filename,
              r.id AS report_id, r.overall_score, r.recommendation, r.startup_name
       FROM uploads u
       LEFT JOIN reports r ON r.upload_id = u.id
       WHERE u.id = $1 AND u.user_id = $2`,
      [upload_id, req.user.id]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: 'Upload not found', code: 'NOT_FOUND' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to get status', code: 'INTERNAL_ERROR' });
  }
});

// ── Internal processing pipeline ──────────────────────────────────

async function processUpload(file, userId, uploadId, user, startTime) {
  const timeout = 300000; // 300 seconds

  const checkTimeout = () => {
    if (Date.now() - startTime > timeout) {
      throw new Error('Processing timeout exceeded (300 seconds)');
    }
  };

  // Step 1: Upload to S3
  await setStatus(uploadId, 'extracting');
  const s3Key = await s3Service.uploadFile(file.buffer, file.originalname, userId);
  await pool.query('UPDATE uploads SET s3_key = $1 WHERE id = $2', [s3Key, uploadId]);

  checkTimeout();

  // Step 2: Extract text via Python service
  const extractionResult = await extractSlides(file.buffer, file.originalname, uploadId);
  const { slides, slideCount } = extractionResult;

  checkTimeout();

  // Step 3: Validate
  if (slideCount < 5) {
    throw new Error(`Pitch deck has only ${slideCount} slides. Minimum required: 5`);
  }
  if (slideCount > 20) {
    throw new Error(`Pitch deck has ${slideCount} slides. Maximum allowed: 20`);
  }

  const uniqueTypes = new Set(slides.map(s => s.type).filter(Boolean));
  if (uniqueTypes.size < 3) {
    throw new Error(`Only ${uniqueTypes.size} recognized slide types found. Minimum required: 3`);
  }

  await pool.query('UPDATE uploads SET slide_count = $1 WHERE id = $2', [slideCount, uploadId]);

  // Step 4: LLM analysis
  await setStatus(uploadId, 'analyzing');
  checkTimeout();

  const analysis = await llmService.analyzePitchDeck(slides);
  const overallScore = llmService.calculateOverallScore(analysis.scores);
  const recommendation = llmService.getRecommendation(overallScore);

  checkTimeout();

  // Step 5: Generate PDF
  await setStatus(uploadId, 'generating');
  const pdfBuffer = await pdfService.generatePDF(analysis, overallScore, recommendation);

  // Step 6: Upload PDF to S3
  const { key: pdfKey, filename: pdfFilename } = await s3Service.uploadReport(
    pdfBuffer,
    analysis.startup_name,
    userId
  );

  // Step 7: Save report to DB
  const reportResult = await pool.query(
    `INSERT INTO reports (upload_id, user_id, s3_key, startup_name, overall_score, recommendation, 
                          confidence_score, strengths, weaknesses, recommendations_text, pdf_filename,
                          download_expiry)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW() + INTERVAL '24 hours')
     RETURNING id`,
    [
      uploadId, userId, pdfKey, analysis.startup_name, overallScore, recommendation,
      analysis.confidence_score,
      JSON.stringify(analysis.strengths),
      JSON.stringify(analysis.weaknesses),
      analysis.recommendations,
      pdfFilename,
    ]
  );
  const reportId = reportResult.rows[0].id;

  // Step 8: Save category analysis
  const categoryInserts = Object.entries(analysis.scores).map(([category, score]) => {
    const weight = getCategoryWeight(category);
    const feedback = analysis.feedback[category] || '';
    return pool.query(
      `INSERT INTO analysis_history (report_id, category, score, weight_percent, feedback)
       VALUES ($1, $2, $3, $4, $5)`,
      [reportId, category, score, weight, feedback]
    );
  });
  await Promise.all(categoryInserts);

  // Mark upload completed
  await pool.query(
    `UPDATE uploads SET status = 'completed', processing_completed_at = NOW() WHERE id = $1`,
    [uploadId]
  );

  // Send email notification (non-blocking)
  const downloadUrl = await s3Service.getDownloadUrl(pdfKey);
  emailService.sendReportReadyEmail(
    user.email, user.name || 'Investor',
    analysis.startup_name, downloadUrl, overallScore, recommendation
  );
}

async function extractSlides(fileBuffer, filename, uploadId) {
  const extractionUrl = process.env.EXTRACTION_SERVICE_URL || 'http://extraction-service:8000';

  const formData = new FormData();
  formData.append('file', fileBuffer, { filename, contentType: 'application/octet-stream' });

  try {
    const response = await axios.post(`${extractionUrl}/extract`, formData, {
      headers: formData.getHeaders(),
      timeout: 30000,
      maxContentLength: 100 * 1024 * 1024,
    });

    return response.data;
  } catch (err) {
    if (err.response?.data?.error) {
      throw new Error(err.response.data.error);
    }
    throw new Error(`Extraction service error: ${err.message}`);
  }
}

async function setStatus(uploadId, status) {
  await pool.query('UPDATE uploads SET status = $1 WHERE id = $2', [status, uploadId]);
}

function getCategoryWeight(category) {
  const weights = {
    problem_statement: 10, solution_product: 15, market_opportunity: 20,
    business_model: 15, competitive_landscape: 10, team: 15,
    traction_milestones: 10, financial_projections: 10, clarity_presentation: 5,
  };
  return weights[category] || 0;
}

module.exports = router;
