import { workspace, AuthenticationError } from "@/lib/data";
export const dynamic = "force-dynamic";
export async function GET() {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const data = await workspace(false);
    if (!data)
      return Response.json(
        { error: "Workspace unavailable" },
        { status: 503, headers },
      );
    return Response.json(data, { headers });
  } catch (error) {
    if (error instanceof AuthenticationError)
      return Response.json(
        { error: "Authentication required" },
        { status: 401, headers },
      );
    return Response.json(
      { error: "Workspace unavailable" },
      { status: 503, headers },
    );
  }
}
