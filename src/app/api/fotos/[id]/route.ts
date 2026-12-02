import { currentUser } from "@/lib/auth";
import { one } from "@/lib/db";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await currentUser())) return new Response("Não autenticado", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Não encontrado", { status: 404 });
  const photo = await one<{ content_type: string; data_base64: string }>(
    "select content_type, data_base64 from product_photos where product_id = $1",
    [id],
  );
  if (!photo) return new Response("Não encontrado", { status: 404 });
  return new Response(Buffer.from(photo.data_base64, "base64"), {
    headers: {
      "Content-Type": photo.content_type,
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
