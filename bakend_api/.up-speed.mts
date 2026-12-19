// Upload speed test: one PUT vs parallel multipart (presigned URLs, like a browser). Deletes its objects.
import "dotenv/config";
import crypto from "node:crypto";
import { PutObjectCommand, CreateMultipartUploadCommand, UploadPartCommand, CompleteMultipartUploadCommand, ListPartsCommand, DeleteObjectCommand, AbortMultipartUploadCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getS3Client, getPublicMediaBucket } from "./src/config/s3.ts";
const s3 = getS3Client(), Bucket = getPublicMediaBucket();
const SIZE = 24 * 1024 * 1024, PART = 6 * 1024 * 1024;
const data = crypto.randomBytes(SIZE);
const k1 = `speedtest/${Date.now()}-single.bin`, k2 = `speedtest/${Date.now()}-multi.bin`;
try {
  const url = await getSignedUrl(s3, new PutObjectCommand({ Bucket, Key: k1 }), { expiresIn: 600 });
  let t = Date.now();
  const r = await fetch(url, { method: "PUT", body: data });
  const single = (Date.now() - t) / 1000;
  console.log(`single PUT  ${r.status}  ${single.toFixed(1)} s  ${(SIZE / 1048576 / single).toFixed(2)} MB/s`);

  t = Date.now();
  const { UploadId } = await s3.send(new CreateMultipartUploadCommand({ Bucket, Key: k2 }));
  const parts = Math.ceil(SIZE / PART);
  const res = await Promise.all(Array.from({ length: parts }, async (_, i) => {
    const u = await getSignedUrl(s3, new UploadPartCommand({ Bucket, Key: k2, UploadId, PartNumber: i + 1 }), { expiresIn: 600 });
    const p = await fetch(u, { method: "PUT", body: data.subarray(i * PART, (i + 1) * PART) });
    return { status: p.status, etag: p.headers.get("etag") };
  }));
  const listed = await s3.send(new ListPartsCommand({ Bucket, Key: k2, UploadId }));
  await s3.send(new CompleteMultipartUploadCommand({ Bucket, Key: k2, UploadId, MultipartUpload: { Parts: (listed.Parts ?? []).map((p) => ({ PartNumber: p.PartNumber, ETag: p.ETag })) } }));
  const multi = (Date.now() - t) / 1000;
  console.log(`multipart x${parts} parallel  ${res.map((x) => x.status).join(",")}  ${multi.toFixed(1)} s  ${(SIZE / 1048576 / multi).toFixed(2)} MB/s  (ListParts ok: ${listed.Parts?.length})`);
} finally {
  for (const Key of [k1, k2]) await s3.send(new DeleteObjectCommand({ Bucket, Key })).then(() => console.log("deleted", Key)).catch((e) => console.log("delete failed", Key, e.message));
}
