import { z } from "zod";
import { audit } from "@/server/audit";
import { requireAdminApi } from "@/server/auth";
import { getSql } from "@/server/db";
import { addPhoto, deletePhoto, MAX_PHOTO_BYTES, renameAlbum } from "@/server/gallery";
import { errorResponse, json, readJson } from "@/server/http";
import { isUuid, PurchaseError } from "@/server/purchases";

/**
 * POST multipart (envio de uma foto: album, caption, width, height, file) ou
 * POST JSON ({ action: "delete", id } / { action: "rename", from, to }).
 */
export async function POST(request: Request) {
  const admin = await requireAdminApi(request);
  if (admin instanceof Response) return admin;
  const sql = getSql();
  try {
    const type = request.headers.get("content-type") ?? "";
    if (type.startsWith("multipart/form-data")) {
      if (Number(request.headers.get("content-length") ?? 0) > MAX_PHOTO_BYTES + 64_000) {
        return errorResponse("Foto grande demais (máximo 3 MB).", 413, "too_large");
      }
      const form = await request.formData();
      const file = form.get("file");
      if (!(file instanceof Blob)) return errorResponse("Escolha uma foto.", 400, "validation");
      if (file.size > MAX_PHOTO_BYTES) return errorResponse("Foto grande demais (máximo 3 MB).", 413, "too_large");
      const id = await addPhoto(sql, {
        album: String(form.get("album") ?? ""),
        caption: form.get("caption") ? String(form.get("caption")) : null,
        width: Number(form.get("width")) || null,
        height: Number(form.get("height")) || null,
        data: new Uint8Array(await file.arrayBuffer()),
      });
      await audit(sql, admin.id, "gallery_add", { id, album: String(form.get("album") ?? "").slice(0, 80) });
      return json({ ok: true, id });
    }

    const parsed = z
      .discriminatedUnion("action", [
        z.object({ action: z.literal("delete"), id: z.string() }),
        z.object({ action: z.literal("rename"), from: z.string().max(80), to: z.string().max(80) }),
      ])
      .safeParse(await readJson(request).catch(() => null));
    if (!parsed.success) return errorResponse("Confira os dados.", 400, "validation");
    if (parsed.data.action === "delete") {
      if (!isUuid(parsed.data.id) || !(await deletePhoto(sql, parsed.data.id))) {
        return errorResponse("Foto não encontrada.", 404, "not_found");
      }
      await audit(sql, admin.id, "gallery_delete", { id: parsed.data.id });
      return json({ ok: true });
    }
    const n = await renameAlbum(sql, parsed.data.from, parsed.data.to);
    await audit(sql, admin.id, "gallery_rename", { from: parsed.data.from, to: parsed.data.to, photos: n });
    return json({ ok: true, photos: n });
  } catch (err) {
    if (err instanceof PurchaseError) return errorResponse(err.message, err.httpStatus, err.code);
    throw err;
  }
}
