import type { NextRequest } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/db";
import { findReceipt } from "@/app/lib/receipts/service";
import { contentDisposition, getStorage, SIGNED_URL_SECONDS } from "@/app/lib/storage";

const notFound = () => new Response("Not found", { status: 404 });

/**
 * The receipt's file, for its owner only. Files in object storage are private:
 * this sends the browser on to a link that works for a few minutes.
 * Add ?download to save it instead of opening it.
 */
export async function GET(req: NextRequest, ctx: RouteContext<"/receipts/[id]/file">) {
  const session = await auth();
  const userId = session?.user?.id;
  const { id } = await ctx.params;
  if (!userId || !z.uuid().safeParse(id).success) return notFound();

  const receipt = await findReceipt(db, userId, id);
  if (!receipt) return notFound();

  const storage = getStorage();
  const serve = {
    contentType: receipt.contentType,
    fileName: receipt.fileName,
    download: req.nextUrl.searchParams.has("download"),
  };
  // Cached a little less than the link lives, so a cached redirect never points at an expired link.
  const cache = `private, max-age=${SIGNED_URL_SECONDS - 60}`;

  const url = await storage.signedUrl(receipt.fileKey, serve);
  if (url) {
    return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": cache } });
  }

  const bytes = await storage.read(receipt.fileKey);
  if (!bytes) return notFound();
  // Node returns a plain ArrayBuffer-backed array; the type just can't tell.
  return new Response(bytes as Uint8Array<ArrayBuffer>, {
    headers: {
      "Content-Type": receipt.contentType,
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": contentDisposition(serve.fileName, serve.download),
      "Cache-Control": cache,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
