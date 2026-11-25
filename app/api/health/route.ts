export const runtime = "edge";

export async function GET() {
  return Response.json({
    status: "ok",
    version: "v3-bearer-auth",
    timestamp: new Date().toISOString(),
  });
}
