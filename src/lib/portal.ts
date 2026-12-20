import {
  dayNumber,
  minutes,
  meetingSchema,
  type Course,
  type Meeting,
} from "./domain";

type Row = Record<string, unknown>;
export function rows(value: unknown): Row[] {
  return Array.isArray(value)
    ? value.filter(
        (v): v is Row => !!v && typeof v === "object" && !Array.isArray(v),
      )
    : [];
}
export { normalizeCookie } from "./cookies";
export function offeredCourses(data: unknown): Course[] {
  let blocks = rows(data);
  if (!Array.isArray(data) && data && typeof data === "object") {
    const object = data as Row;
    for (const key of ["data", "items", "results", "courses", "value"]) {
      if (Array.isArray(object[key])) {
        blocks = rows(object[key]);
        break;
      }
    }
  }
  const offers = blocks.flatMap((b) => rows(b.offertAcademic));
  const unique = new Map<string, Course>();
  for (const c of offers.filter((c) => c.recommended === "Y")) {
    const subject = String(c.subject ?? ""),
      code = String(c.course ?? "");
    if (!subject || !code) continue;
    const id = `${subject}:${code}`;
    unique.set(id, {
      id,
      subject,
      code,
      name: String(c.name ?? c.nameCourse ?? id),
      credits: Number(c.credits) || 0,
      sections: [],
    });
  }
  return [...unique.values()];
}
export function scheduleMeetings(data: unknown): Meeting[] {
  return rows(data)
    .flatMap((block) =>
      rows(block.courses).map((item) => {
        const room = String(item.classroom ?? "")
          .trim()
          .toLowerCase();
        const modality = room
          ? /meet|zoom|teams|virtual/.test(room)
            ? "virtual"
            : "presencial"
          : item.attrCode === "AREM"
            ? "virtual"
            : "presencial";
        return {
          day: dayNumber(String(block.day ?? "")),
          start: minutes(String(item.start ?? "")),
          end: minutes(String(item.end ?? "")),
          modality,
        };
      }),
    )
    .filter((m) => meetingSchema.safeParse(m).success);
}
export function candidateNrcs(section: Row): string[] {
  const initial = [
    ...new Set(
      [
        "nrcpadre",
        "nrc",
        "nrcPadre",
        "nrc_parent",
        "parentNrc",
        "nrcchild",
        "nrcChild",
      ]
        .map((k) => String(section[k] ?? "").trim())
        .filter(Boolean),
    ),
  ];
  return [
    ...new Set([
      ...initial,
      ...initial
        .filter((n) => /^\d+$/.test(n) && Number(n) > 1)
        .map((n) => String(Number(n) - 1).padStart(n.length, "0")),
    ]),
  ];
}

export class PortalError extends Error {
  constructor(
    message: string,
    public status = 502,
  ) {
    super(message);
  }
}
export async function portalGet(
  path: "coursesoffered" | "academicoffercourse" | "scheduleoffercourse",
  cookie: string,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<unknown> {
  const url = new URL(
    `https://estudiantes.continental.edu.pe/api/academic/${path}`,
  );
  url.search = new URLSearchParams(params).toString();
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetch(url, {
      headers: {
        Cookie: cookie,
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0",
      },
      cache: "no-store",
      redirect: "error",
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(12000)])
        : AbortSignal.timeout(12000),
    });
    if (response.status === 401 || response.status === 403)
      throw new PortalError(
        "Tu sesión del portal venció o fue rechazada. Copia una cookie nueva.",
        401,
      );
    if (response.status >= 500 && attempt === 0) continue;
    if (!response.ok)
      throw new PortalError(
        "El portal no pudo responder esta consulta. Inténtalo otra vez.",
      );
    try {
      return await response.json();
    } catch {
      throw new PortalError(
        "El portal no devolvió datos válidos. Revisa tu sesión.",
      );
    }
  }
  throw new PortalError("El portal no está disponible.");
}
