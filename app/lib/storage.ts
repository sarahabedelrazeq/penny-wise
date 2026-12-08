import "server-only";

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/**
 * Where uploaded files live.
 *
 * - Neon Object Storage (S3-compatible) when the AWS_* variables are set.
 *   `neon env pull` writes them, or copy them from Connect → Storage in the Console.
 * - A local `.uploads/` folder in development when they aren't, so the app
 *   works before a bucket exists. Never in production.
 */
export interface FileStorage {
  kind: "s3" | "local";
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  /** Deleting a file that's already gone is not an error. */
  remove(key: string): Promise<void>;
  /** A short-lived link to the file, or null when it must be streamed with read(). */
  signedUrl(key: string, opts: ServeOptions): Promise<string | null>;
  read(key: string): Promise<Uint8Array | null>;
}

export type ServeOptions = { contentType: string; fileName: string; download?: boolean };

/** How long a link to a private file works. */
export const SIGNED_URL_SECONDS = 300;

export class StorageNotConfiguredError extends Error {
  constructor() {
    super(
      "File storage isn’t set up. Set AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_ENDPOINT_URL_S3 and AWS_REGION.",
    );
  }
}

/** `inline; filename="…"` with a UTF-8 fallback for non-ASCII names (RFC 6266). */
export function contentDisposition(fileName: string, download = false) {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `${download ? "attachment" : "inline"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

function s3Storage(bucket: string): FileStorage {
  const client = new S3Client({
    endpoint: process.env.AWS_ENDPOINT_URL_S3,
    region: process.env.AWS_REGION || "us-east-2",
    // Neon only supports path-style addressing (endpoint/bucket/key).
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return {
    kind: "s3",
    async put(key, body, contentType) {
      await client.send(
        new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }),
      );
    },
    async remove(key) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },
    signedUrl(key, { contentType, fileName, download }) {
      return getSignedUrl(
        client,
        new GetObjectCommand({
          Bucket: bucket,
          Key: key,
          ResponseContentType: contentType,
          ResponseContentDisposition: contentDisposition(fileName, download),
          ResponseCacheControl: `private, max-age=${SIGNED_URL_SECONDS}`,
        }),
        { expiresIn: SIGNED_URL_SECONDS },
      );
    },
    async read(key) {
      try {
        const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        return (await res.Body?.transformToByteArray()) ?? null;
      } catch (e) {
        if ((e as { name?: string }).name === "NoSuchKey") return null;
        throw e;
      }
    },
  };
}

function localStorage(root: string): FileStorage {
  const resolve = (key: string) => {
    const file = path.resolve(root, key);
    if (!file.startsWith(root + path.sep)) throw new Error(`Bad storage key: ${key}`);
    return file;
  };
  return {
    kind: "local",
    async put(key, body) {
      const file = resolve(key);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, body);
    },
    async remove(key) {
      await rm(resolve(key), { force: true });
    },
    async signedUrl() {
      return null;
    },
    async read(key) {
      try {
        return new Uint8Array(await readFile(resolve(key)));
      } catch (e) {
        if ((e as { code?: string }).code === "ENOENT") return null;
        throw e;
      }
    },
  };
}

let storage: FileStorage | undefined;

export function getStorage(): FileStorage {
  if (storage) return storage;
  const env = process.env;
  if (env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY && env.AWS_ENDPOINT_URL_S3) {
    storage = s3Storage(env.RECEIPTS_BUCKET || "receipts");
  } else if (env.NODE_ENV !== "production") {
    console.warn("[storage] AWS_* not set: saving uploads to .uploads/ (development only).");
    storage = localStorage(path.join(process.cwd(), ".uploads"));
  } else {
    throw new StorageNotConfiguredError();
  }
  return storage;
}
