const express = require('express');
const pool = require('../config/database');
const { authenticate } = require('../middleware/auth');
const s3Service = require('../services/s3Service');

const router = express.Router();

// GET /report/:report_id — get report download URL
router.get('/report/:report_id', authenticate, async (req, res) => {
  try {
    const { report_id } = req.params;

    const result = await pool.query(
      `SELECT r.*, 
              array_agg(json_build_object(
                'category', ah.category, 'score', ah.score, 
                'weight_percent', ah.weight_percent, 'feedback', ah.feedback
              ) ORDER BY ah.category) AS categories
       FROM reports r
       LEFT JOIN analysis_history ah ON ah.report_id = r.id
       WHERE r.id = $1 AND r.user_id = $2
       GROUP BY r.id`,
      [report_id, req.user.id]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: 'Report not found', code: 'NOT_FOUND' });
    }

    const report = result.rows[0];

    // Generate fresh pre-signed URL
    const downloadUrl = await s3Service.getDownloadUrl(report.s3_key);

    res.json({
      report_id: report.id,
      startup_name: report.startup_name,
      overall_score: report.overall_score,
      recommendation: report.recommendation,
      confidence_score: report.confidence_score,
      strengths: report.strengths,
      weaknesses: report.weaknesses,
      recommendations: report.recommendations_text,
      categories: report.categories,
      generated_at: report.generated_at,
      pdf_filename: report.pdf_filename,
      download_url: downloadUrl,
      download_expires_at: report.download_expiry,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to get report', code: 'INTERNAL_ERROR' });
  }
});

module.exports = router;
