import Link from "next/link";
export default function CookieGuide() {
  return (
    <main className="reading" id="contenido">
      <p className="eyebrow">GUÍA DE IMPORTACIÓN</p>
      <h1>
        Cómo importar tus cursos
        <br />
        del Portal del Estudiante.
      </h1>
      <p>
        Para cargar tus cursos en Tramario, inicia sesión en el Portal del
        Estudiante y copia tu cookie de sesión con uno de estos dos métodos. La
        cookie permite consultar el portal con tu sesión: trátala como una
        contraseña temporal y compártela únicamente con aplicaciones de
        confianza.
      </p>
      <h2>Opción 1: copiar la cookie desde el navegador</h2>
      <ol className="guide">
        <li>
          Inicia sesión en el Portal del Estudiante desde tu computadora y abre
          tu oferta académica.
        </li>
        <li>
          Abre las herramientas de desarrollo del navegador (F12) y entra a{" "}
          <strong>Red / Network</strong>.
        </li>
        <li>
          Recarga la página de tu oferta académica. En la lista de solicitudes,
          selecciona una del dominio{" "}
          <strong>estudiantes.continental.edu.pe</strong> hacia{" "}
          <strong>/api/academic/</strong>.
        </li>
        <li>
          Abre <strong>Encabezados / Headers</strong> y busca la sección de
          encabezados de la solicitud. Copia el valor completo de{" "}
          <strong>Cookie</strong>.
        </li>
        <li>
          Vuelve al planificador de Tramario, pulsa{" "}
          <strong>Importar mis cursos</strong>, introduce el código de seis
          dígitos de tu periodo académico y pega el valor en{" "}
          <strong>Cookie del portal</strong>.
        </li>
        <li>
          Pulsa <strong>Importar cursos</strong>, revisa el resultado y
          selecciona <strong>Usar este catálogo</strong> para cargarlo en el
          planificador.
        </li>
      </ol>
      <h2>Opción 2: importar un archivo de cookies con LOCALLY</h2>
      <p>
        También puedes usar la extensión{" "}
        <strong>Get cookies.txt LOCALLY</strong>.
      </p>
      <ol className="guide">
        <li>Abre el Portal del Estudiante e inicia sesión.</li>
        <li>
          Abre la extensión LOCALLY y exporta las cookies del dominio{" "}
          <strong>estudiantes.continental.edu.pe</strong> en formato{" "}
          <strong>Netscape (.txt)</strong> o <strong>JSON (.json)</strong>.
        </li>
        <li>
          En el planificador de Tramario, pulsa{" "}
          <strong>Importar mis cursos</strong>, introduce el código de seis
          dígitos de tu periodo académico y selecciona el archivo en{" "}
          <strong>Archivo de Get cookies.txt LOCALLY</strong>. También puedes
          pegar el contenido en el campo de cookie.
        </li>
        <li>
          Pulsa <strong>Importar cursos</strong>, revisa el resultado y
          selecciona <strong>Usar este catálogo</strong> para cargarlo en el
          planificador.
        </li>
      </ol>
      <p>
        Tramario lee el archivo y usa únicamente las cookies vigentes del
        portal. El archivo no se guarda. Si tu sesión vence, vuelve a iniciar
        sesión y exporta un archivo nuevo.
      </p>
      <p>
        <a
          href="https://chromewebstore.google.com/detail/get-cookiestxt-locally/cclelndahbckbenkjhflpdbgdldlbecc"
          target="_blank"
          rel="noopener noreferrer"
        >
          Get cookies.txt LOCALLY en Chrome Web Store ↗
        </a>
      </p>
      <p>
        La importación conserva tu catálogo anterior hasta que aceptes el nuevo
        resultado. Puedes cancelar en cualquier momento.
      </p>
      <Link className="button" href="/planificador">
        Ir al planificador →
      </Link>
    </main>
  );
}
