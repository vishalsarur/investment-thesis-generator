const express = require('express');
const pool = require('../config/database');
const { authenticate } = require('../middleware/auth');
const s3Service = require('../services/s3Service');

const router = express.Router();

// GET /history — get past analyses
router.get('/history', authenticate, async (req, res) => {
  try {
    const page = parseInt(req.query.page || '1');
    const limit = Math.min(parseInt(req.query.limit || '10'), 50);
    const offset = (page - 1) * limit;

    const result = await pool.query(
      `SELECT r.id AS report_id, r.startup_name, r.overall_score, r.recommendation,
              r.confidence_score, r.generated_at, r.pdf_filename,
              u.filename AS original_filename, u.slide_count, u.status
       FROM reports r
       JOIN uploads u ON u.id = r.upload_id
       WHERE r.user_id = $1
       ORDER BY r.generated_at DESC
       LIMIT $2 OFFSET $3`,
      [req.user.id, limit, offset]
    );

    const countResult = await pool.query(
      'SELECT COUNT(*) FROM reports WHERE user_id = $1',
      [req.user.id]
    );

    res.json({
      analyses: result.rows,
      pagination: {
        page,
        limit,
        total: parseInt(countResult.rows[0].count),
        total_pages: Math.ceil(parseInt(countResult.rows[0].count) / limit),
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to get history', code: 'INTERNAL_ERROR' });
  }
});

module.exports = router;
