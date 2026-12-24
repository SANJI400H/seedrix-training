import { NextResponse } from "next/server";
import { exportMaster } from "@/lib/backup/export";
import { getMe } from "@/lib/portal/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const { supabase, me } = await getMe();
  if (!supabase || me?.role !== "owner") return NextResponse.json({ error: "Only the owner can download the backup" }, { status: 403 });
  const { name, data } = await exportMaster(supabase);
  return new NextResponse(data, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
