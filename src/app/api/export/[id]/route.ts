import { NextResponse } from "next/server";
import { getMeeting } from "@/lib/store";
import { renderMeetingMarkdown, slugify } from "@/lib/export";

/** GET /api/export/[id] — download a meeting as a Markdown attachment. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const detail = await getMeeting(id);

    if (!detail) {
      return new NextResponse("Meeting not found", {
        status: 404,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    }

    const markdown = renderMeetingMarkdown(detail);
    const filename = `${slugify(detail.title) || "meeting"}.md`;

    return new NextResponse(markdown, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Failed to export meeting:", error);
    return new NextResponse("Failed to export meeting", {
      status: 500,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }
}