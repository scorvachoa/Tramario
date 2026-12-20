import Image from "next/image";

export const UC_NOTAS_URL = "https://uc-notas.vercel.app/";
export const UC_NOTAS_PREVIEW =
  "https://raw.githubusercontent.com/Smith-conti/UCNotas/main/app.png";

export default function UcNotas() {
  return (
    <section className="uc-notas" aria-labelledby="uc-notas-title">
      <div className="uc-notas-copy">
        <p className="eyebrow">CALCULA TAMBIÉN TUS NOTAS</p>
        <span className="pill">UCNotas · Calculadora de notas</span>
        <h2 id="uc-notas-title">
          Tu horario organizado.
          <br />
          <em>Tu promedio, bajo control.</em>
        </h2>
        <p>
          Calcula tu promedio, descubre qué notas necesitas para aprobar y
          simula tu evaluación sustitutoria con UCNotas.
        </p>
        <a
          className="button"
          href={UC_NOTAS_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          Abrir calculadora de notas ↗
        </a>
        <p className="uc-notas-external">
          Se abre UCNotas en otra pestaña. Tus horarios de Tramario se quedan
          aquí.
        </p>
        <a
          className="text-button"
          href="https://github.com/Smith-conti/UCNotas"
          target="_blank"
          rel="noopener noreferrer"
        >
          Conocer el proyecto UCNotas ↗
        </a>
      </div>
      <a
        className="uc-notas-preview"
        href={UC_NOTAS_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Abrir UCNotas desde su captura de pantalla (nueva pestaña)"
      >
        <Image
          src={UC_NOTAS_PREVIEW}
          alt="Vista de la calculadora de promedios y notas de UCNotas"
          width={1600}
          height={1000}
          unoptimized
          className="uc-notas-image"
        />
      </a>
    </section>
  );
}
