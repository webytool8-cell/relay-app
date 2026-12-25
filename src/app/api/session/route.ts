import { accessConfigured, isSignedIn, signIn, signOut } from "@/lib/server/auth";
import { sheetConfigured } from "@/lib/server/sheets";

export async function GET() {
  return Response.json({
    configured: accessConfigured() && sheetConfigured(),
    signedIn: await isSignedIn(),
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
  const ok = typeof body?.code === "string" && (await signIn(body.code));
  return Response.json({ signedIn: ok }, { status: ok ? 200 : 401 });
}

export async function DELETE() {
  await signOut();
  return Response.json({ signedIn: false });
}
