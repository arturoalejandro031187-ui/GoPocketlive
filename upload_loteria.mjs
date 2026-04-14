import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const r2 = new S3Client({
  region: 'auto',
  endpoint: 'https://9f0b79427bd07eec4c484d8322a70d2f.r2.cloudflarestorage.com',
  credentials: {
    accessKeyId: '441ad9b240e130d0021e752081d41540',
    secretAccessKey: '2641c604d7d8816dbb41eb98284b9c3a34cb2eb9983ee20bbd95ddb95e3de49f',
  },
});

const uploadFolder = 'C:\\Users\\ALEJANDRO\\Downloads\\LOTERIA GOPOCKETLIVE';
const files = readdirSync(uploadFolder);

async function uploadFile(fileName) {
  const match = fileName.match(/^(\d+)/);
  if (!match) return;
  const id = match[1];
  const fileContent = readFileSync(join(uploadFolder, fileName));
  
  const ext = fileName.split('.').pop().toLowerCase();
  let contentType = 'image/jpeg';
  if (ext === 'png') contentType = 'image/png';
  if (ext === 'webp') contentType = 'image/webp';

  const key = `loteria/${id}.${ext}`;
  
  await r2.send(new PutObjectCommand({
    Bucket: 'gopocket-images',
    Key: key,
    Body: fileContent,
    ContentType: contentType,
    CacheControl: 'public, max-age=31536000'
  }));
  console.log('Uploaded', key, 'from', fileName);
}

const queue = [];
for (const f of files) {
  queue.push(uploadFile(f));
}
await Promise.all(queue);
console.log('Done uploading all 54 cards to R2!');
