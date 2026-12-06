import { NextResponse } from "next/server";
import { incrementToolViews } from "@/lib/tools";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as { slug?: string } | null;
    const slug = body?.slug;
    if (typeof slug === "string" && slug.length <= 100) {
      await incrementToolViews(slug);
    }
    return new NextResponse(null, { status: 204 });
  } catch {
    return new NextResponse(null, { status: 204 });
  }
}
