const fs = require("node:fs");
const { randomUUID } = require("node:crypto");
const {
  S3Client,
  CreateBucketCommand,
  HeadBucketCommand,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} = require("@aws-sdk/client-s3");
const config = JSON.parse(
  fs.readFileSync("../.seaweedfs-s3.json", "utf8")
);
const credential = config.identities[0].credentials[0];
const options = {
  endpoint: "http://127.0.0.1:9000",
  region: "us-east-1",
  forcePathStyle: true,
  maxAttempts: 2,
};
const client = new S3Client({
  ...options,
  credentials: {
    accessKeyId: credential.accessKey,
    secretAccessKey: credential.secretKey,
  },
});
const unauthorized = new S3Client({
  ...options,
  credentials: {
    accessKeyId: "invalid-access-key",
    secretAccessKey: "invalid-secret-key",
  },
});
const Bucket = "worksphere-attachments";
const Key = `healthcheck/${randomUUID()}.txt`;
const content = "WorkSphere storage verification";
async function main() {
  try {
    await client.send(new HeadBucketCommand({ Bucket }));
  } catch (error) {
    if (error.$metadata?.httpStatusCode !== 404) {
      throw error;
    }
    await client.send(new CreateBucketCommand({ Bucket }));
  }
  console.log("PASS: Storage bucket ready");
  await client.send(new PutObjectCommand({
    Bucket,
    Key,
    Body: content,
    ContentType: "text/plain",
  }));
  console.log("PASS: Object uploaded");
  try {
    const result = await client.send(
      new GetObjectCommand({ Bucket, Key })
    );
    const received = await result.Body.transformToString();
    if (received !== content) {
      throw new Error("OBJECT_CONTENT_MISMATCH");
    }
    console.log("PASS: Object downloaded and verified");
    let denied = false;
    try {
      const response = await unauthorized.send(
        new GetObjectCommand({ Bucket, Key })
      );
      response.Body?.destroy();
    } catch (error) {
      denied = [401, 403].includes(
        error.$metadata?.httpStatusCode
      );
    }
    if (!denied) {
      throw new Error("INVALID_CREDENTIALS_NOT_REJECTED");
    }
    console.log("PASS: Invalid credentials rejected");
    const response = await fetch(
      `${options.endpoint}/${Bucket}/${Key}`,
      { signal: AbortSignal.timeout(5000) }
    );
    await response.body?.cancel();
    if (![401, 403].includes(response.status)) {
      throw new Error("ANONYMOUS_ACCESS_NOT_REJECTED");
    }
    console.log("PASS: Anonymous access rejected");
  } finally {
    await client.send(
      new DeleteObjectCommand({ Bucket, Key })
    );
    console.log("PASS: Test object deleted");
  }
  console.log("ALL STORAGE CHECKS PASSED");
}
main()
  .catch(error => {
    console.error(
      "Storage verification failed:",
      error.name,
      error.$metadata?.httpStatusCode ?? ""
    );
    process.exitCode = 1;
  })
  .finally(() => {
    client.destroy();
    unauthorized.destroy();
  });
