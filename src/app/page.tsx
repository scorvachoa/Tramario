import Link from "next/link";
import type { Metadata } from "next";
import UcNotas from "@/components/uc-notas";
import BrandMark from "@/components/brand-mark";

export const metadata: Metadata = {
  title: "Tramario · Horarios para estudiantes de la Universidad Continental",
  description:
    "Exclusivo para estudiantes de la Universidad Continental. Organiza tus cursos, evita cruces, genera alternativas y guarda tu horario con Tramario, un proyecto independiente.",
};

const features = [
  {
    number: "01",
    title: "Importa tus cursos del portal.",
    text: "Carga los cursos disponibles en el portal UC con tu cookie de sesión o importa un respaldo JSON de Tramario.",
    tag: "Tu oferta académica",
  },
  {
    number: "02",
    title: "Elige secciones sin cruces.",
    text: "Compara los horarios de cada sección (NRC). Las que se cruzan con tu selección quedan bloqueadas.",
    tag: "Selección manual",
  },
  {
    number: "03",
    title: "Genera un horario automáticamente.",
    text: "Genera una combinación sin cruces según tus cursos, días y créditos.",
    tag: "Generador automático",
  },
  {
    number: "04",
    title: "Revisa tu horario por día.",
    text: "Consulta el calendario de cada bloque o revisa tus clases en la agenda del celular.",
    tag: "Calendario y agenda",
  },
  {
    number: "05",
    title: "Conoce quién dicta cada curso.",
    text: "Busca por nombre o curso y compara las secciones de cada docente.",
    tag: "Directorio de docentes",
  },
  {
    number: "06",
    title: "Guarda y compara tus horarios.",
    text: "Guarda varios horarios en este navegador. Descarga el calendario y el resumen de cursos en PDF, o un respaldo JSON para volver a importarlo.",
    tag: "Mis horarios",
  },
];

export default function Home() {
  return (
    <>
      <main className="shell welcome" id="contenido">
        <section className="hero">
          <div>
            <p className="eyebrow">
              <span /> PARA ESTUDIANTES DE LA UNIVERSIDAD CONTINENTAL
            </p>
            <h1>
              Organiza tus cursos,
              <br />
              <em>planifica tu horario.</em>
            </h1>
            <p className="hero-description">
              Un planificador exclusivo para la Universidad Continental.
              Organiza tus cursos, evita cruces y encuentra una combinación que
              se adapte a tus días disponibles.
            </p>
            <div className="hero-actions">
              <Link className="button" href="/planificador">
                Crear mi horario ↗
              </Link>
              <Link className="text-button" href="/cookie-guide">
                Cómo empezar →
              </Link>
            </div>
            <p className="hero-footnote">
              Sin crear una cuenta en Tramario. Tus horarios, en tu navegador.
            </p>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="art-caption">
              TUS CURSOS ORGANIZADOS.
              <br />
              TU HORARIO SIN CRUCES.
            </div>
            <div className="hero-mark-stage">
              <BrandMark className="hero-mark" />
              <span className="hero-mark-label">
                PLANIFICA TU PRÓXIMO CICLO.
              </span>
            </div>
            <span className="art-note">Organiza tu semana de clases ↗</span>
          </div>
        </section>
        <div className="welcome-university">
          <span className="university-monogram" aria-hidden="true">
            UC
          </span>
          <div>
            <strong>Planifica tus cursos de la Universidad Continental.</strong>
            <p>
              Proyecto independiente, sin afiliación oficial con la universidad.
            </p>
          </div>
          <span className="welcome-exclusive">
            USO EXCLUSIVO PARA ESTUDIANTES UC
          </span>
        </div>

        <section
          className="welcome-section"
          id="funciones"
          aria-labelledby="features-title"
        >
          <div className="welcome-section-heading">
            <div>
              <p className="eyebrow">QUÉ PUEDES HACER EN TRAMARIO</p>
              <h2 id="features-title">Todo para organizar tu ciclo.</h2>
            </div>
          </div>
          <div className="welcome-feature-grid">
            {features.map((feature) => (
              <article className="welcome-feature" key={feature.number}>
                <div className="welcome-feature-top">
                  <span>{feature.number}</span>
                  <span className="pill">{feature.tag}</span>
                </div>
                <h3>{feature.title}</h3>
                <p>{feature.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="welcome-blocks" aria-labelledby="blocks-title">
          <div>
            <p className="eyebrow">ORGANIZA TUS CURSOS POR BLOQUE</p>
            <h2 id="blocks-title">Planifica los bloques A y B o el verano.</h2>
            <p>Bloques A y B, verano y cursos de periodo completo.</p>
            <ul>
              <li>
                <strong>Bloques A y B.</strong> Planifica cada bloque y revisa
                sus créditos por separado.
              </li>
              <li>
                <strong>Cursos de verano (periodos terminados en 00).</strong>{" "}
                Organiza el verano en un solo bloque, con un calendario y un
                objetivo de créditos.
              </li>
              <li>
                <strong>Cursos de periodo completo.</strong> Una sección A+B,
                como las de algunos cursos de inglés, ocupa horario en ambos
                bloques. Sus créditos se cuentan una sola vez en el total del
                ciclo.
              </li>
            </ul>
            <p className="welcome-block-note">
              Si la oferta no indica la duración de una sección, puedes
              ajustarla al elegir su NRC.
            </p>
          </div>
          <div className="block-illustration" aria-hidden="true">
            <div className="block-illustration-head">
              <span>TU CICLO</span>
              <span>A</span>
              <span>B</span>
            </div>
            <div className="block-illustration-row">
              <span>Curso de bloque A</span>
              <i />
              <i />
            </div>
            <div className="block-illustration-row">
              <span>Curso de bloque B</span>
              <i />
              <i />
            </div>
            <div className="block-illustration-full">
              <span>Periodo completo · A + B</span>
              <strong>El mismo curso en ambos bloques.</strong>
            </div>
            <p>Menos cruces. Más claridad.</p>
          </div>
        </section>

        <UcNotas />

        <section className="welcome-faq" aria-labelledby="faq-title">
          <p className="eyebrow">ANTES DE EMPEZAR</p>
          <h2 id="faq-title">Preguntas frecuentes.</h2>
          <details>
            <summary>¿Puedo matricularme desde Tramario?</summary>
            <p>
              Tramario te ayuda a planificar. La disponibilidad de cupos y la
              matrícula definitiva se revisan y realizan en el portal de la
              universidad.
            </p>
          </details>
          <details>
            <summary>¿Qué pasa con mi cookie y mis horarios?</summary>
            <p>
              La cookie se utiliza para consultar tu oferta y permanece solo en
              memoria durante la importación. Los catálogos y horarios se
              guardan en este navegador. Puedes descargar tus respaldos cuando
              quieras.
            </p>
          </details>
        </section>
      </main>
      <footer className="footer">
        <span className="wordmark">Tramario.</span>
        <p>
          Para estudiantes UC · Proyecto independiente, sin afiliación oficial.
        </p>
        <Link href="/cookie-guide">Guía de importación →</Link>
      </footer>
    </>
  );
}
