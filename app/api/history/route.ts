// Node runtime — cookies() from next/headers requires Node, not Edge
import { createSupabaseServer } from "@/lib/db";

// GET /api/history — list all saved generations for the logged-in user
export async function GET() {
  const supabase = await createSupabaseServer();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const { data, error: dbError } = await supabase
    .from("generations")
    .select("id, params, created_at, attempts")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);

  if (dbError) return Response.json({ error: dbError.message }, { status: 500 });
  return Response.json({ generations: data });
}

// DELETE /api/history — delete all history for the user
export async function DELETE() {
  const supabase = await createSupabaseServer();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  await supabase.from("generations").delete().eq("user_id", user.id);
  return Response.json({ success: true });
}
