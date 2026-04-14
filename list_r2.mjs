import { S3Client, ListObjectsV2Command } from '@aws-sdk/client-s3';

const r2 = new S3Client({
  region: 'auto',
  endpoint: 'https://9f0b79427bd07eec4c484d8322a70d2f.r2.cloudflarestorage.com',
  credentials: {
    accessKeyId: '441ad9b240e130d0021e752081d41540',
    secretAccessKey: '2641c604d7d8816dbb41eb98284b9c3a34cb2eb9983ee20bbd95ddb95e3de49f',
  },
});

async function run() {
  const data = await r2.send(new ListObjectsV2Command({
    Bucket: 'gopocket-images',
    Prefix: 'loteria/'
  }));
  
  if (data.Contents) {
    for (const obj of data.Contents) {
      console.log(obj.Key, obj.LastModified.toISOString());
    }
  } else {
    console.log('No objects found in loteria/ prefix');
  }
}

run();
