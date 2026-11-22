// Node runtime — cookies() from next/headers requires Node, not Edge
import { createSupabaseServer } from "@/lib/db";

// GET /api/history/[id] — open a single saved generation
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createSupabaseServer();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const { data, error: dbError } = await supabase
    .from("generations")
    .select("id, params, output, created_at, attempts, reject_reasons")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (dbError || !data) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ generation: data });
}

// DELETE /api/history/[id] — delete one generation
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createSupabaseServer();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  await supabase
    .from("generations")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  return Response.json({ success: true });
}
