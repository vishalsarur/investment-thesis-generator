const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { v4: uuidv4 } = require('uuid');

const s3 = new S3Client({
  region: process.env.AWS_REGION || 'us-east-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
});

const BUCKET = process.env.AWS_S3_BUCKET;

/**
 * Upload a file buffer to S3
 */
const uploadFile = async (buffer, originalName, userId, contentType = 'application/octet-stream') => {
  const ext = originalName.split('.').pop();
  const key = `uploads/${userId}/${uuidv4()}.${ext}`;

  await s3.send(new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    Body: buffer,
    ContentType: contentType,
    ServerSideEncryption: 'AES256',
    Metadata: {
      'original-name': encodeURIComponent(originalName),
      'user-id': userId,
      'upload-time': new Date().toISOString(),
    },
  }));

  return key;
};

/**
 * Upload a PDF report to S3
 */
const uploadReport = async (pdfBuffer, startupName, userId) => {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const filename = `Investment_Thesis_${startupName.replace(/\s+/g, '_')}_${dateStr}.pdf`;
  const key = `reports/${userId}/${filename}`;

  await s3.send(new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    Body: pdfBuffer,
    ContentType: 'application/pdf',
    ServerSideEncryption: 'AES256',
    ContentDisposition: `attachment; filename="${filename}"`,
  }));

  return { key, filename };
};

/**
 * Generate a pre-signed download URL (24h expiry)
 */
const getDownloadUrl = async (key, expiresIn = 86400) => {
  const command = new GetObjectCommand({ Bucket: BUCKET, Key: key });
  return getSignedUrl(s3, command, { expiresIn });
};

/**
 * Delete a file from S3
 */
const deleteFile = async (key) => {
  await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
};

module.exports = { uploadFile, uploadReport, getDownloadUrl, deleteFile };
