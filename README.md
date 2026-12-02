# Hockey Tactical Lab

Seminario Práctico: Del Modelo a la Tarea

Aplicación web para diseñar y analizar tareas de entrenamiento de hockey en **grupos y en tiempo real**. Los alumnos trabajan por grupos (acceso con un código) y el profesor recibe y revisa las entregas desde un panel propio.

## Cómo funciona

### Alumnos — `index.html`
1. Abren la app (URL de GitHub Pages).
2. **Crear grupo**: introducen el nombre del grupo + el **código de clase** que da el profesor. Reciben un **código de grupo** de 8 caracteres.
3. **Abrir grupo**: el resto del grupo entra con ese código de grupo, desde cualquier dispositivo.
4. Trabajan **a la vez en tiempo real**: análisis táctico y diseño de las 3 tareas. Todo se guarda solo en la nube.
5. **Entregar trabajo final**: al pulsar "Entregar", el proyecto pasa a solo-lectura y queda disponible para el profesor.

Requiere conexión a internet (si se cae, la app se bloquea y reconecta sola).

### Profesor — `profesor.html`
- Página separada protegida por **clave de profesor**.
- Lista todos los grupos: nombre, código, estado (borrador/entregado) y última edición.
- Permite ver cada entrega (análisis + tareas), imprimir y descargar el JSON.

## Características

- ✅ Colaboración en tiempo real por grupo (Supabase Realtime)
- ✅ Acceso por código de grupo, sin registro
- ✅ Guardado automático en la nube
- ✅ Diseño de 3 tipos de tarea (Dirigida, Estructurada, Especial). La competitiva se quitó en 2026-27: al final los grupos exponen. `crear_grupo` en la BD aún crea `COMPETITIVA: null`; la app lo ignora.
- ✅ Pizarra para dibujar cada tarea (campo de hierba entero, medio campo o espacio libre; fichas, pases, conducciones, desplazamientos, zonas y texto). Se guarda el dibujo editable (`task.diagram`) y una imagen JPEG (`task.image`); también se puede subir una foto
- ✅ Informe técnico imprimible (PDF) y exportación JSON
- ✅ Panel del profesor con todas las entregas
- ✅ Responsive (móvil, tablet, ordenador)

## Tecnologías

- React 18 + Babel Standalone + Tailwind (vía CDN, sin build)
- Supabase (Postgres + RPC `SECURITY DEFINER` + Realtime Broadcast)

## Backend (Supabase)

El esquema está versionado en [`supabase/schema.sql`](supabase/schema.sql): tablas privadas (RLS deny-all) y todo el acceso vía funciones RPC. Los secretos (clave de profesor y código de clase) **no** están en el repositorio; se guardan cifrados (bcrypt) en la tabla de configuración.

## Tests

```
pnpm install
pnpm test
```

Playwright con el Chrome instalado. No tocan el Supabase real: `tests/mock-supabase.js` lo sustituye en el navegador y `tests/helpers.js` hace de servidor (grupos en memoria y reenvío del tiempo real entre pestañas). Necesitan internet para React, Babel y Tailwind.

- `colaboracion.spec.js`: dos alumnos a la vez (cambios simultáneos, editar el mismo análisis o tarea, entregar justo después de escribir, crear y abrir grupo).
- `profesor.spec.js`: clave, lista y ver una entrega.
- `cdn.spec.js`: versiones exactas y hashes SRI correctos. Para subir una librería, cambiar la versión y recalcular el `sha384` (este test dice cuál es).

Para pasar los tests a otra versión de la app: `APP_DIR=<carpeta con index.html y profesor.html> pnpm test`.

## GitHub Pages

- App de alumnos: `https://TU_USUARIO.github.io/hockey-tactical-lab/`
- Panel del profesor: `https://TU_USUARIO.github.io/hockey-tactical-lab/profesor.html`

## Licencia

Uso educativo.
