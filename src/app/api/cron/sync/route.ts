import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { syncAll } from "@/lib/integrations/sync";

export const maxDuration = 300;

/** Sincronização automática (Vercel Cron envia Authorization: Bearer CRON_SECRET). */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  if (!secret || got.length !== expected.length || !timingSafeEqual(Buffer.from(got), Buffer.from(expected))) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }
  const results = await syncAll("sincronização automática");
  return NextResponse.json({ results });
}
