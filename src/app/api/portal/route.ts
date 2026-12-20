import { z } from "zod";
import {
  candidateNrcs,
  normalizeCookie,
  offeredCourses,
  PortalError,
  portalGet,
  rows,
  scheduleMeetings,
} from "@/lib/portal";

export const runtime = "nodejs";
export const maxDuration = 30;
const identifier = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[\w:.-]+$/);
const schema = z.object({
  action: z.enum(["courses", "sections", "schedules"]),
  cookie: z
    .string()
    .min(5)
    .max(128 * 1024),
  term: z.string().regex(/^\d{6}$/),
  subject: identifier.optional(),
  course: identifier.optional(),
  nrc: identifier.optional(),
  section: identifier.optional(),
});
const headers = { "Cache-Control": "private, no-store" };
export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin)
      return Response.json(
        { error: "Origen no permitido." },
        { status: 403, headers },
      );
    const text = await request.text();
    if (text.length > 256 * 1024)
      return Response.json(
        { error: "Solicitud demasiado grande." },
        { status: 413, headers },
      );
    const input = schema.parse(JSON.parse(text));
    let cookie: string;
    try {
      cookie = normalizeCookie(input.cookie);
    } catch {
      return Response.json(
        {
          error:
            "La cookie o el archivo exportado no es válido para el portal. Revisa la sesión y vuelve a exportarlo.",
        },
        { status: 400, headers },
      );
    }
    if (/[\r\n]/.test(cookie))
      return Response.json(
        { error: "Cookie inválida." },
        { status: 400, headers },
      );
    if (input.action === "courses") {
      const courses = offeredCourses(
        await portalGet("coursesoffered", cookie, {}, request.signal),
      );
      return Response.json({ courses }, { headers });
    }
    if (!input.subject || !input.course)
      return Response.json(
        { error: "Falta el curso." },
        { status: 400, headers },
      );
    const params = {
      term: input.term,
      subject: input.subject,
      course: input.course,
    };
    if (input.action === "sections") {
      const sections = rows(
        await portalGet("academicoffercourse", cookie, params, request.signal),
      ).map((section) => ({
        nrc: String(section.nrc ?? ""),
        teacher: String(section.teacher ?? ""),
        code: String(section.idseccion ?? ""),
        candidates: candidateNrcs(section),
      }));
      return Response.json({ sections }, { headers });
    }
    if (!input.nrc || !input.section)
      return Response.json(
        { error: "Falta la sección." },
        { status: 400, headers },
      );
    const meetings = scheduleMeetings(
      await portalGet(
        "scheduleoffercourse",
        cookie,
        {
          ...params,
          nrcpadre: input.nrc,
          codliga: input.section.slice(0, 2),
        },
        request.signal,
      ),
    );
    return Response.json({ meetings }, { headers });
  } catch (error) {
    const status =
      error instanceof PortalError
        ? error.status
        : error instanceof z.ZodError || error instanceof SyntaxError
          ? 400
          : 502;
    const message =
      error instanceof PortalError
        ? error.message
        : status === 400
          ? "Revisa el periodo, la cookie y los datos enviados."
          : "La consulta se interrumpió. Revisa tu conexión o vuelve a intentarlo.";
    return Response.json({ error: message }, { status, headers });
  }
}
