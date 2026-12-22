import { accessConfigured, isSignedIn } from "@/lib/server/auth";
import { sheetConfigured, syncWithSheet } from "@/lib/server/sheets";
import { parseChanges } from "@/lib/validate";

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  if (!accessConfigured() || !sheetConfigured()) return fail("Sync is not set up", 503);
  if (!(await isSignedIn())) return fail("Sign in required", 401);

  const body = await request.json().catch(() => null);
  if (!body) return fail("Invalid request", 400);
  const { changes, rejected } = parseChanges(body);
  try {
    return Response.json({ ...(await syncWithSheet(changes)), rejected });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync failed";
    console.error("Sync failed:", message);
    return fail(message, 502);
  }
}
