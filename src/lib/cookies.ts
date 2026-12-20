const HOST = "estudiantes.continental.edu.pe";
const API_PATH = "/api/academic/";
export const MAX_COOKIE_FILE_BYTES = 128 * 1024;
const applies = (domain: string, path = "/") => {
  const value = domain
    .replace(/^#HttpOnly_/i, "")
    .replace(/^\./, "")
    .toLowerCase();
  return (
    (value === HOST || value === "continental.edu.pe") &&
    (API_PATH === path ||
      API_PATH.startsWith(path.endsWith("/") ? path : `${path}/`))
  );
};
function pair(name: unknown, value: unknown): string {
  if (
    typeof name !== "string" ||
    typeof value !== "string" ||
    !/^[!#$%&'*+.^_`|~0-9a-z-]+$/i.test(name) ||
    /[\x00-\x20\x7f;]/.test(value)
  )
    throw new Error(
      "El archivo contiene una cookie inválida. Exporta de nuevo desde LOCALLY.",
    );
  return `${name}=${value}`;
}
export function normalizeCookie(raw: string): string {
  if (new TextEncoder().encode(raw).length > MAX_COOKIE_FILE_BYTES)
    throw new Error(
      "El archivo de cookies supera 128 KiB. Exporta solo las cookies del portal.",
    );
  const original = raw.replace(/^\uFEFF/, "");
  const text = original.trim();
  let pairs: string[];
  if (text.startsWith("[") || text.startsWith("{")) {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(
        "El JSON de cookies no es válido. Vuelve a exportarlo desde LOCALLY.",
      );
    }
    const items = Array.isArray(data)
      ? data
      : data && typeof data === "object"
        ? (data as Record<string, unknown>).cookies
        : undefined;
    if (!Array.isArray(items))
      throw new Error("Selecciona una exportación de cookies JSON de LOCALLY.");
    pairs = items.flatMap((item) => {
      if (
        !item ||
        typeof item !== "object" ||
        typeof item.domain !== "string" ||
        !applies(item.domain, typeof item.path === "string" ? item.path : "/")
      )
        return [];
      if (
        typeof item.expirationDate === "number" &&
        item.expirationDate > 0 &&
        item.expirationDate * 1000 <= Date.now()
      )
        return [];
      return [pair(item.name, item.value)];
    });
  } else if (original.includes("\t") || /^#.*cookie/im.test(text)) {
    pairs = original.split(/\r?\n/).flatMap((line) => {
      const value = line.replace(/^\s+(?=\S)/, "").replace(/\r$/, "");
      if (!value || (value.startsWith("#") && !value.startsWith("#HttpOnly_")))
        return [];
      const parts = value.split("\t");
      if (parts.length !== 7 || !applies(parts[0], parts[2])) return [];
      const expires = Number(parts[4]);
      if (
        Number.isFinite(expires) &&
        expires > 0 &&
        expires * 1000 <= Date.now()
      )
        return [];
      return [pair(parts[5], parts[6])];
    });
  } else {
    pairs = text
      .replace(/^cookie:\s*/i, "")
      .split(";")
      .filter((part) => part.trim())
      .map((part) => {
        const index = part.indexOf("=");
        if (index < 1)
          throw new Error(
            "Pega el valor del encabezado Cookie o carga un archivo .txt o .json de LOCALLY.",
          );
        return pair(part.slice(0, index).trim(), part.slice(index + 1).trim());
      });
  }
  if (!pairs.length)
    throw new Error(
      "No se encontraron cookies vigentes del Portal del Estudiante. Exporta las de estudiantes.continental.edu.pe.",
    );
  const header = [...new Set(pairs)].join("; ");
  if (header.length > 20000)
    throw new Error(
      "Las cookies del portal son demasiado grandes. Vuelve a exportar solo la sesión actual.",
    );
  return header;
}
