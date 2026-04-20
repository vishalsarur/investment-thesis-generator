const PDFDocument = require('pdfkit');

const WEIGHTS = {
  problem_statement:     { label: 'Problem Statement',     weight: 10 },
  solution_product:      { label: 'Solution / Product',    weight: 15 },
  market_opportunity:    { label: 'Market Opportunity',    weight: 20 },
  business_model:        { label: 'Business Model',        weight: 15 },
  competitive_landscape: { label: 'Competitive Landscape', weight: 10 },
  team:                  { label: 'Team',                  weight: 15 },
  traction_milestones:   { label: 'Traction / Milestones', weight: 10 },
  financial_projections: { label: 'Financial Projections', weight: 10 },
  clarity_presentation:  { label: 'Clarity & Presentation',weight: 5  },
};

const REC_COLORS = {
  'Strong Buy': '#16a34a',
  'Hold':       '#ca8a04',
  'Pass':       '#dc2626',
};

const PAGE_W    = 595.28;
const MARGIN    = 50;
const CONTENT_W = PAGE_W - MARGIN * 2;

const generatePDF = (analysis, overallScore, recommendation) => {
  return new Promise((resolve, reject) => {
    const buffers = [];

    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
      bufferPages: true,
      info: {
        Title:   `Investment Thesis — ${analysis.startup_name}`,
        Author:  'Investment Thesis Generator',
        Subject: 'Startup Investment Analysis',
      },
    });

    doc.on('data',  chunk => buffers.push(chunk));
    doc.on('end',   ()    => resolve(Buffer.concat(buffers)));
    doc.on('error', reject);

    const recColor = REC_COLORS[recommendation] || '#374151';
    const now      = new Date();
    const dateStr  = now.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

    // HEADER
    doc.rect(0, 0, PAGE_W, 100).fill('#0f172a');

    doc.fillColor('#ffffff')
       .font('Helvetica-Bold')
       .fontSize(20)
       .text('INVESTMENT THESIS REPORT', MARGIN, 22, { width: CONTENT_W, align: 'left' });

    doc.fillColor('#94a3b8')
       .font('Helvetica')
       .fontSize(13)
       .text(analysis.startup_name || 'Unknown Startup', MARGIN, 50, { width: CONTENT_W });

    doc.fillColor('#64748b')
       .fontSize(9)
       .text('Generated: ' + dateStr, MARGIN, 72, { width: CONTENT_W });

    doc.y = 118;

    // SECTION 1 — SUMMARY
    sectionTitle(doc, '1. Investment Summary');

    const badgeX = MARGIN;
    const badgeY = doc.y;
    const badgeW = 150;
    const badgeH = 38;

    doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 5).fill(recColor);
    doc.fillColor('#ffffff')
       .font('Helvetica-Bold')
       .fontSize(14)
       .text(recommendation, badgeX, badgeY + 11, { width: badgeW, align: 'center' });

    const scoreX = badgeX + badgeW + 14;
    doc.roundedRect(scoreX, badgeY, 110, badgeH, 5).fill('#1e293b');
    doc.fillColor('#f8fafc')
       .font('Helvetica-Bold')
       .fontSize(18)
       .text(overallScore + ' / 100', scoreX, badgeY + 9, { width: 110, align: 'center' });

    const confX = scoreX + 124;
    doc.fillColor('#374151')
       .font('Helvetica')
       .fontSize(11)
       .text('Confidence Score:', confX, badgeY + 6, { width: CONTENT_W - (confX - MARGIN) });
    doc.fillColor('#1e293b')
       .font('Helvetica-Bold')
       .fontSize(13)
       .text(analysis.confidence_score + '%', confX, badgeY + 21, { width: CONTENT_W - (confX - MARGIN) });

    doc.y = badgeY + badgeH + 18;
    divider(doc);

    // SECTION 2 — CATEGORIES
    sectionTitle(doc, '2. Category-wise Analysis');

    Object.entries(WEIGHTS).forEach(function(entry) {
      var key      = entry[0];
      var meta     = entry[1];
      var score    = (analysis.scores && analysis.scores[key] !== undefined) ? analysis.scores[key] : 0;
      var feedback = ((analysis.feedback && analysis.feedback[key]) || 'No feedback provided.').trim();
      var scoreColor = score >= 7 ? '#16a34a' : score >= 5 ? '#ca8a04' : '#dc2626';

      if (doc.y > 700) doc.addPage();

      var blockY = doc.y;

      doc.font('Helvetica-Bold')
         .fontSize(11)
         .fillColor('#0f172a')
         .text(meta.label + '  (Weight: ' + meta.weight + '%)', MARGIN, blockY, { width: CONTENT_W - 70 });

      doc.font('Helvetica-Bold')
         .fontSize(12)
         .fillColor(scoreColor)
         .text(score + ' / 10', PAGE_W - MARGIN - 60, blockY, { width: 60, align: 'right' });

      var barY = doc.y + 3;

      doc.rect(MARGIN, barY, CONTENT_W, 7).fill('#e2e8f0');
      var fillW = Math.round((score / 10) * CONTENT_W);
      if (fillW > 0) doc.rect(MARGIN, barY, fillW, 7).fill(scoreColor);

      doc.y = barY + 14;

      doc.font('Helvetica')
         .fontSize(10)
         .fillColor('#374151')
         .text(feedback, MARGIN, doc.y, {
           width:   CONTENT_W,
           align:   'justify',
           lineGap: 2,
         });

      doc.y += 14;
    });

    divider(doc);

    // SECTION 3 — STRENGTHS & WEAKNESSES
    if (doc.y > 650) doc.addPage();
    sectionTitle(doc, '3. Strengths & Weaknesses');

    doc.font('Helvetica-Bold').fontSize(11).fillColor('#16a34a').text('Strengths', MARGIN, doc.y);
    doc.moveDown(0.3);
    (analysis.strengths || []).forEach(function(s) {
      doc.font('Helvetica').fontSize(10).fillColor('#374151')
         .text('•  ' + s.trim(), MARGIN + 8, doc.y, { width: CONTENT_W - 8, lineGap: 2 });
      doc.moveDown(0.35);
    });

    doc.moveDown(0.5);

    doc.font('Helvetica-Bold').fontSize(11).fillColor('#dc2626').text('Weaknesses', MARGIN, doc.y);
    doc.moveDown(0.3);
    (analysis.weaknesses || []).forEach(function(w) {
      doc.font('Helvetica').fontSize(10).fillColor('#374151')
         .text('•  ' + w.trim(), MARGIN + 8, doc.y, { width: CONTENT_W - 8, lineGap: 2 });
      doc.moveDown(0.35);
    });

    doc.moveDown(0.5);
    divider(doc);

    // SECTION 4 — RECOMMENDATIONS
    if (doc.y > 680) doc.addPage();
    sectionTitle(doc, '4. Recommendations');

    doc.font('Helvetica').fontSize(10.5).fillColor('#1e293b')
       .text((analysis.recommendations || '').trim(), MARGIN, doc.y, {
         width:   CONTENT_W,
         align:   'justify',
         lineGap: 3,
       });

    doc.moveDown(1);
    divider(doc);

    // SECTION 5 — CONFIDENCE
    if (doc.y > 720) doc.addPage();
    sectionTitle(doc, '5. Analyst Confidence Score');

    var confText =
      'Based on the completeness and quality of the pitch deck, this analysis was conducted ' +
      'with a confidence score of ' + analysis.confidence_score + '%. ' +
      'A lower confidence score may indicate missing information or insufficient data in certain sections.';

    doc.font('Helvetica').fontSize(10.5).fillColor('#374151')
       .text(confText, MARGIN, doc.y, { width: CONTENT_W, align: 'justify', lineGap: 3 });

    // FOOTER on every page
    var totalPages = doc.bufferedPageRange().count;
    for (var i = 0; i < totalPages; i++) {
      doc.switchToPage(i);
      var footerY = doc.page.height - 36;
      doc.rect(0, footerY - 4, PAGE_W, 42).fill('#0f172a');
      doc.font('Helvetica').fontSize(8).fillColor('#94a3b8')
         .text(
           'This report is generated by an AI system for informational purposes only. It does not constitute financial advice.',
           MARGIN, footerY + 5,
           { width: CONTENT_W - 80, align: 'left' }
         );
      doc.fillColor('#64748b')
         .text('Page ' + (i + 1) + ' of ' + totalPages, MARGIN, footerY + 5, {
           width: CONTENT_W,
           align: 'right',
         });
    }

    doc.end();
  });
};

function sectionTitle(doc, title) {
  doc.font('Helvetica-Bold').fontSize(13).fillColor('#0f172a')
     .text(title, MARGIN, doc.y, { width: CONTENT_W });
  doc.moveDown(0.6);
}

function divider(doc) {
  var y = doc.y + 2;
  doc.moveTo(MARGIN, y).lineTo(MARGIN + CONTENT_W, y)
     .strokeColor('#cbd5e1').lineWidth(0.5).stroke();
  doc.y = y + 12;
}

module.exports = { generatePDF };