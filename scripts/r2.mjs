import { createHash, createHmac } from 'node:crypto';

const hash = value => createHash('sha256').update(value).digest('hex');
const hmac = (key, value) => createHmac('sha256', key).update(value).digest();
const encode = value => encodeURIComponent(value).replace(/[!'()*]/g, character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);

// AWS Signature V4 for read-only requests to the R2 S3 API. No public bucket needed.
export function signR2Get({ endpoint, bucket, key, accessKeyId, secretAccessKey, now = new Date() }) {
  if (!/^https:\/\/[a-f0-9]{32}(?:\.(?:eu|us|fedramp))?\.r2\.cloudflarestorage\.com\/?$/.test(endpoint)) throw new Error('Invalid R2_ENDPOINT: copy the S3 API endpoint from Cloudflare.');
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)) throw new Error('Invalid R2_BUCKET.');
  if (!key || key.split('/').some(segment => !/^[A-Za-z0-9_.-]+$/.test(segment) || ['.', '..'].includes(segment))) throw new Error('Invalid R2 object path.');
  if (!accessKeyId || !secretAccessKey || /[\r\n]/.test(accessKeyId + secretAccessKey)) throw new Error('Missing or invalid R2 credentials.');
  const url = new URL(`${endpoint.replace(/\/$/, '')}/${[bucket, ...key.split('/')].map(encode).join('/')}`);
  const timestamp = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const date = timestamp.slice(0, 8);
  const payloadHash = hash('');
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalHeaders = `host:${url.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${timestamp}\n`;
  const request = `GET\n${url.pathname}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;
  const scope = `${date}/auto/s3/aws4_request`;
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${secretAccessKey}`, date), 'auto'), 's3'), 'aws4_request');
  const signature = createHmac('sha256', signingKey).update(`AWS4-HMAC-SHA256\n${timestamp}\n${scope}\n${hash(request)}`).digest('hex');
  return {
    url: url.href,
    headers: {
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': timestamp,
      Authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`
    }
  };
}
