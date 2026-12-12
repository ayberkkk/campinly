export class BodyTooLargeError extends Error {}

async function readLimited(req: Request, limit: number): Promise<Buffer> {
  if (!req.body) throw new Error("no body")
  const reader = req.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > limit) {
      await reader.cancel().catch(() => undefined)
      throw new BodyTooLargeError()
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks)
}

/** Formu akıştan sayarak okur: Content-Length eksik ya da yanlış olsa da `limit` aşılamaz (BodyTooLargeError). */
export async function readLimitedForm(req: Request, limit: number): Promise<FormData> {
  const body = await readLimited(req, limit)
  return new Response(new Uint8Array(body), { headers: { "content-type": req.headers.get("content-type") ?? "" } }).formData()
}
