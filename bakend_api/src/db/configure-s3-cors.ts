// Phase 4: Automated Neon S3 bucket provisioning, CORS policy & live smoke test.
// Creates songa-public-media & songa-private-documents if missing, applies CORS for the website addresses only,
// and verifies live PutObject -> HeadObject -> DeleteObject connectivity.
import "dotenv/config";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutBucketCorsCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import {
  getPrivateDocumentsBucket,
  getPublicMediaBucket,
  getS3Client,
} from "../config/s3.js";
import { parseAllowedOrigins } from "../config/security.js";

async function ensureBucketExists(bucket: string): Promise<"existed" | "created"> {
  const s3 = getS3Client();
  try {
    await s3.send(new HeadBucketCommand({ Bucket: bucket }));
    return "existed";
  } catch {
    await s3.send(new CreateBucketCommand({ Bucket: bucket }));
    return "created";
  }
}

export async function configureS3Cors(): Promise<{
  frontendOrigin: string;
  buckets: Record<string, { status: string; corsApplied: boolean; smokeTest: string }>;
}> {
  const frontendUrl = process.env.FRONTEND_URL?.trim().replace(/\/+$/, "");
  if (!frontendUrl) {
    throw new Error("FRONTEND_URL must be set in bakend_api/.env before configuring S3 CORS.");
  }

  // The live website and, for example, localhost can upload to the same buckets
  const origins = [
    ...new Set([frontendUrl, ...parseAllowedOrigins(process.env.CORS_ALLOWED_ORIGINS ?? "")]),
  ];

  const buckets = [getPublicMediaBucket(), getPrivateDocumentsBucket()];
  const s3 = getS3Client();
  const report: Record<string, { status: string; corsApplied: boolean; smokeTest: string }> = {};

  for (const bucket of buckets) {
    const status = await ensureBucketExists(bucket);

    let corsApplied = false;
    try {
      await s3.send(
        new PutBucketCorsCommand({
          Bucket: bucket,
          CORSConfiguration: {
            CORSRules: [
              {
                AllowedOrigins: origins,
                AllowedMethods: ["PUT", "GET", "HEAD"],
                AllowedHeaders: ["Content-Type", "Content-Length", "x-amz-*"],
                ExposeHeaders: ["ETag"],
                MaxAgeSeconds: 3000,
              },
            ],
          },
        })
      );
      corsApplied = true;
    } catch (err) {
      // Some S3-compatible providers manage CORS at the project/gateway level
      console.warn(`Note: PutBucketCors on '${bucket}' returned:`, err instanceof Error ? err.message : err);
    }

    // Live smoke test: PutObject -> HeadObject -> DeleteObject
    const probeKey = `_health/probe-${Date.now()}.txt`;
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: probeKey,
        Body: "songa-s3-ok",
        ContentType: "text/plain",
      })
    );
    await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: probeKey }));
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: probeKey }));

    report[bucket] = { status, corsApplied, smokeTest: "passed" };
  }

  return { frontendOrigin: origins.join(", "), buckets: report };
}

const isDirectExecution =
  typeof require !== "undefined" && require.main === module;

if (isDirectExecution) {
  configureS3Cors()
    .then((result) => {
      console.info("Neon S3 provisioning & verification completed:", JSON.stringify(result, null, 2));
    })
    .catch((err) => {
      console.error("Failed to provision/configure Neon S3:", err);
      process.exitCode = 1;
    });
}
