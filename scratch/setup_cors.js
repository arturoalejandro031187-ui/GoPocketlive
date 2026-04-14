const { S3Client, PutBucketCorsCommand } = require('@aws-sdk/client-s3');
const fs = require('fs');

const envProd = fs.readFileSync('.env.production', 'utf8');
let endpoint, region, bucket, key, secret;
for (const line of envProd.split('\n')) {
    if (line.startsWith('R2_ENDPOINT=')) endpoint = line.split('=')[1].trim().replace(/['"\r\s]/g, '');
    if (line.startsWith('R2_BUCKET_NAME=')) bucket = line.split('=')[1].trim().replace(/['"\r\s]/g, '');
    if (line.startsWith('R2_ACCESS_KEY_ID=')) key = line.split('=')[1].trim().replace(/['"\r\s]/g, '');
    if (line.startsWith('R2_SECRET_ACCESS_KEY=')) secret = line.split('=')[1].trim().replace(/['"\r\s]/g, '');
}

const s3 = new S3Client({
    region: 'auto',
    endpoint: endpoint,
    credentials: { accessKeyId: key, secretAccessKey: secret }
});

(async () => {
    try {
        await s3.send(new PutBucketCorsCommand({
            Bucket: bucket,
            CORSConfiguration: {
                CORSRules: [
                    {
                        AllowedHeaders: ['*'],
                        AllowedMethods: ['GET', 'PUT', 'POST', 'DELETE', 'HEAD'],
                        AllowedOrigins: ['*'],
                        ExposeHeaders: ['ETag']
                    }
                ]
            }
        }));
        console.log(`CORS successfully configured for bucket: ${bucket}`);
    } catch (e) {
        console.error('Failed to configure CORS:', e);
    }
})();
