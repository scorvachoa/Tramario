<div align="center">

# Tramario

**Tu ciclo, bien tejido.**

Planifica tu horario de la Universidad Continental, compara alternativas y organiza tus cursos en un solo lugar.

[**Abrir Tramario ↗**](https://tramario.vercel.app/)

**Next.js · React · TypeScript**

[Inicio rápido](#inicio-rápido) · [Características](#características) · [Desarrollo](#desarrollo) · [Despliegue](#despliegue)

</div>

---

Tramario es un planificador académico independiente para estudiantes de la **Universidad Continental**. Permite importar la oferta de cursos del portal estudiantil, seleccionar secciones sin cruces, generar alternativas y descargar horarios en PDF o JSON.

La aplicación funciona con Next.js y guarda los horarios en el navegador, sin una base de datos externa. No tiene afiliación oficial con la universidad y no realiza la matrícula.

## Características

| Función | Descripción |
| --- | --- |
| Importación de cursos | Consulta la oferta del portal con una cookie de sesión vigente o recupera un respaldo JSON. |
| Planificación manual | Selecciona cursos y NRC con detección de cruces y conteo de créditos por bloque. |
| Generación automática | Busca combinaciones según días disponibles y objetivo de créditos por bloque. |
| Alternativas guardadas | Conserva distintas propuestas con su propio catálogo y selección. |
| Directorio de docentes | Revisa docentes, secciones y horarios disponibles. |
| Exportación PDF | Descarga calendarios y un resumen de cursos en A4 horizontal. |
| Respaldos JSON | Exporta e importa tu espacio de trabajo para trasladarlo a otro navegador o dispositivo. |
| Diseño adaptable | Calendario en escritorio y tablet, agenda en móvil y temas claro y oscuro. |

### Bloques y periodos

- **Ciclo regular:** planificación por bloques A y B, con créditos y conflictos independientes.
- **Periodo completo:** las secciones `AB`, `A+B` o `A/B` ocupan ambos bloques. Sus créditos cuentan una sola vez en el total y aparecen en la carga de cada bloque.
- **Verano:** los periodos terminados en `00`, como `202600`, usan un único bloque en el calendario, el generador y el PDF.

Las secciones numéricas sin indicador de bloque se importan como periodo completo y muestran una advertencia para revisarlas. Puedes ajustar **Duración de la sección** al seleccionar un NRC.

## Inicio rápido

### Requisitos

- Node.js **22 o 24**.
- npm.
- Una cookie vigente del portal estudiantil para importar cursos reales, o un respaldo JSON compatible.

### Instalación

Clona el repositorio y ejecuta:

```bash
git clone https://github.com/scorvachoa/course-scheduler-uc-web.git
cd course-scheduler-uc-web
npm ci
npm run dev
```

Abre [localhost:3000](http://localhost:3000). La configuración actual no requiere variables de entorno para iniciar la aplicación.

> En Windows, si PowerShell bloquea el comando `npm`, utiliza `npm.cmd` y `npx.cmd` en los comandos de esta guía.

### Primer horario

1. Entra al **Planificador** desde la bienvenida.
2. Abre **Traer mis cursos** e indica el periodo de seis dígitos.
3. Introduce tu cookie de sesión o carga un archivo `.txt` en formato Netscape o `.json` exportado por **Get cookies.txt LOCALLY**. El límite del archivo es 128 KiB.
4. Selecciona tus NRC manualmente o utiliza el generador automático.
5. Guarda alternativas y descarga un respaldo JSON o tu horario en PDF.

La guía para obtener la cookie está disponible en `/cookie-guide`. La aplicación no incluye un catálogo de demostración.

## Datos y privacidad

Los catálogos, horarios y preferencias se conservan localmente en el navegador. No se sincronizan entre dispositivos, dominios ni despliegues de Preview y producción. Utiliza los respaldos JSON para transferirlos o conservar una copia.

La cookie se envía a la ruta de servidor de Next.js para consultar el portal universitario y se mantiene únicamente en memoria durante la importación. No se guarda en el almacenamiento local ni en una caché compartida. Al importar un archivo de cookies, se filtran dominios, rutas y fechas de expiración antes de consultar el portal.

La generación del horario se ejecuta en un Web Worker y la exportación PDF se realiza en el navegador. El PDF utiliza fuentes locales y mantiene el tema claro.

### Límites y consideraciones

- Cada espacio de trabajo admite hasta **2 MiB** y **40 alternativas**.
- El generador tiene un tiempo de búsqueda acotado, prioriza el bloque A y permite cancelar la búsqueda. No garantiza el óptimo global.
- Las importaciones parciales se revisan antes de reemplazar la selección actual.
- Los respaldos antiguos requieren cargar primero el catálogo del mismo periodo; los NRC ausentes quedan pendientes de resolver.
- Si otra pestaña modifica los datos, el guardado se pausa hasta que elijas cargar esa versión o conservar la actual.
- La importación depende de la vigencia de la sesión y de la disponibilidad del portal universitario.

No incluyas cookies ni respaldos personales en commits, incidencias o solicitudes de cambio.

## Arquitectura

Toda la aplicación está implementada en **Next.js App Router, React y TypeScript**.

| Capa | Responsabilidad |
| --- | --- |
| Interfaz React | Selección de cursos, calendario, alternativas y preferencias. |
| Lógica TypeScript | Validación de datos con Zod, conflictos, créditos, persistencia y exportación con pdf-lib. |
| Web Worker | Búsqueda de combinaciones sin bloquear la interfaz. |
| API de Next.js | Consultas al host fijo del portal universitario mediante el runtime Node.js. |
| Almacenamiento del navegador | Persistencia local de catálogos, horarios y preferencias. |

```text
src/
├── app/                 # Páginas, estilos y rutas de servidor
│   ├── api/portal/      # API de importación del portal UC
│   ├── cookie-guide/    # Guía de importación
│   ├── health/          # Comprobación del servicio
│   └── planificador/    # Espacio de trabajo
├── components/          # Interfaz y componentes compartidos
├── lib/                 # Dominio, portal, almacenamiento y PDF
└── workers/             # Generador de horarios
public/
└── fonts/               # Fuentes del PDF y licencia
tests/                   # Pruebas unitarias y fixtures
e2e/                     # Pruebas de navegador
```

### Rutas

| Ruta | Descripción |
| --- | --- |
| `/` | Bienvenida y acceso a UCNotas. |
| `/planificador` | Planificación manual, generador, docentes y alternativas guardadas. |
| `/cookie-guide` | Instrucciones para importar cursos. |
| `POST /api/portal` | Consultas de cursos, secciones y horarios al portal UC. |
| `GET /health` | Comprobación del servicio. |

Las rutas `/auto` y `/teachers` redirigen a las pestañas correspondientes del planificador.

La bienvenida también enlaza a [UCNotas](https://github.com/Smith-conti/UCNotas), una [calculadora de notas](https://uc-notas.vercel.app/) independiente. Los proyectos no intercambian notas ni horarios.

## Desarrollo

### Comandos disponibles

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Inicia el servidor de desarrollo. |
| `npm run build` | Genera la compilación de producción. |
| `npm start` | Sirve la compilación de producción. |
| `npm run typecheck` | Comprueba los tipos de TypeScript. |
| `npm run lint` | Ejecuta ESLint. |
| `npm test` | Ejecuta las pruebas unitarias con Vitest. |
| `npm run test:e2e` | Ejecuta las pruebas de navegador con Playwright. |

Para comprobar la versión de producción localmente:

```bash
npm run build
npm start
```

### Verificación

Ejecuta los comandos en este orden:

```bash
npm run build
npm run typecheck
npm run lint
npm test
npx playwright install chromium
npm run test:e2e
```

Las pruebas de navegador utilizan la compilación de producción y arrancan la aplicación en el puerto **3100**. Las consultas al portal se simulan con datos ficticios; no se necesitan credenciales reales para ejecutar las pruebas.

No ejecutes `build` y `typecheck` al mismo tiempo: Next.js regenera los tipos dentro de `.next/`. En una instalación limpia, genera primero la compilación antes de comprobar los tipos.

Conserva `package-lock.json` en el repositorio. Las dependencias, compilaciones, resultados de pruebas y archivos locales de entorno están excluidos mediante `.gitignore`.

## Despliegue

Aplicación publicada: [tramario.vercel.app](https://tramario.vercel.app/).

El proyecto está preparado para desplegarse en Vercel con la siguiente configuración:

| Opción | Valor |
| --- | --- |
| Framework | Next.js |
| Root Directory | Raíz del repositorio |
| Node.js | 24.x |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | Valor predeterminado de Next.js |

No se requieren una base de datos ni claves de servicio. La ruta `/api/portal` necesita el runtime Node.js, por lo que no debes configurar `output: export`.

Antes de publicar, comprueba en Preview la ruta `/health`, la navegación, la recuperación de un respaldo JSON y la descarga del PDF. Verifica también la importación con una sesión de prueba autorizada: las pruebas con datos simulados no comprueban el acceso real al portal desde Vercel.

## Contribuir

Para reportar un problema, incluye los pasos para reproducirlo, el resultado esperado y el navegador utilizado. Si adjuntas capturas o archivos de ejemplo, elimina cualquier dato personal y cookie de sesión.

Para proponer cambios, describe el comportamiento que modificas y ejecuta las verificaciones correspondientes antes de abrir una solicitud de cambio.
