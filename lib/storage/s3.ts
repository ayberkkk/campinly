import { DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3"
import { getEnv } from "@/lib/env"

export { publicUrl } from "./url"

const globalForS3 = globalThis as unknown as { s3?: S3Client }

/** MinIO/S3 istemcisi (path-style, aşama c fotoğraf hattı kullanacak). */
export function getS3(): S3Client {
  if (!globalForS3.s3) {
    const env = getEnv()
    globalForS3.s3 = new S3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
    })
  }
  return globalForS3.s3
}

export const bucket = (): string => getEnv().S3_BUCKET

export async function putObject(key: string, body: Uint8Array | Buffer, contentType: string): Promise<void> {
  await getS3().send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  )
}

export async function deleteObject(key: string): Promise<void> {
  await getS3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }))
}

export async function getObject(key: string) {
  return getS3().send(new GetObjectCommand({ Bucket: bucket(), Key: key }))
}

export async function checkBucket(): Promise<void> {
  await getS3().send(new HeadBucketCommand({ Bucket: bucket() }))
}
