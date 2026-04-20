const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const sendReportReadyEmail = async (userEmail, userName, startupName, downloadUrl, overallScore, recommendation) => {
  const recColors = { 'Strong Buy': '#16a34a', 'Hold': '#ca8a04', 'Pass': '#dc2626' };
  const color = recColors[recommendation] || '#374151';

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background: #f8fafc;">
  <div style="background: #0f172a; border-radius: 8px; padding: 30px; text-align: center; margin-bottom: 24px;">
    <h1 style="color: #f8fafc; margin: 0; font-size: 22px;">Investment Thesis Ready</h1>
    <p style="color: #94a3b8; margin: 8px 0 0;">${startupName}</p>
  </div>
  
  <div style="background: white; border-radius: 8px; padding: 24px; margin-bottom: 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
    <p style="color: #374151;">Hi ${userName},</p>
    <p style="color: #374151;">Your investment thesis report for <strong>${startupName}</strong> is ready.</p>
    
    <div style="display: flex; gap: 16px; margin: 20px 0;">
      <div style="background: ${color}; color: white; padding: 12px 20px; border-radius: 6px; font-weight: bold; font-size: 16px;">
        ${recommendation}
      </div>
      <div style="background: #1e293b; color: white; padding: 12px 20px; border-radius: 6px; font-weight: bold; font-size: 16px;">
        Score: ${overallScore}/100
      </div>
    </div>
    
    <a href="${downloadUrl}" 
       style="display: inline-block; background: #2563eb; color: white; padding: 14px 28px; 
              border-radius: 6px; text-decoration: none; font-weight: bold; margin-top: 8px;">
      Download PDF Report
    </a>
    
    <p style="color: #94a3b8; font-size: 12px; margin-top: 16px;">
      This download link expires in 24 hours.
    </p>
  </div>
  
  <p style="color: #94a3b8; font-size: 11px; text-align: center;">
    This is an automated notification. This report is for informational purposes only.
  </p>
</body>
</html>`;

  try {
    await transporter.sendMail({
      from: process.env.EMAIL_FROM || 'noreply@investmentthesis.app',
      to: userEmail,
      subject: `📊 Investment Thesis Ready: ${startupName} — ${recommendation}`,
      html,
    });
  } catch (err) {
    console.error('Failed to send email notification:', err.message);
    // Non-fatal — don't throw
  }
};

module.exports = { sendReportReadyEmail };
