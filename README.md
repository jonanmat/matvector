# MAT VECTOR

MAT VECTOR es una aplicación web instalable (PWA) que convierte fotografías en dibujos vectoriales editables: contornos, manchas, grises, color, rayados, puntillismo, técnicas de dibujo tradicional y tramas. Después prepara esos dibujos para un pen plotter (MATPLOT).

- Todo el procesamiento ocurre en el dispositivo, en un Web Worker. No hay servidores, cuentas ni suscripciones.
- No tiene dependencias externas ni necesita compilación: es HTML, CSS y JavaScript estándar.
- Está pensada para iPhone con Safari y funciona igual en cualquier navegador moderno.

## Instalación en el iPhone

La app tiene que servirse por **HTTPS** desde un dominio propio para que Safari la instale con su icono, a pantalla completa y con funcionamiento sin conexión.

1. Publica la carpeta `matvector/` en un alojamiento estático gratuito (ver más abajo).
2. En el iPhone, abre la URL en **Safari**.
3. Toca **Compartir → Añadir a pantalla de inicio → Añadir**.
4. Ábrela desde el icono. Arranca a pantalla completa, y el service worker (`sw.js`) guarda la aplicación para usarla sin conexión.

### Opción A · GitHub Pages (gratis)
```bash
git init matvector && cd matvector   # o copia esta carpeta en un repositorio
git add . && git commit -m "MAT VECTOR 1.0"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/matvector.git
git push -u origin main
```
Después ve a *Settings → Pages → Branch: main / (root)*. La URL será `https://TU_USUARIO.github.io/matvector/`.

### Opción B · Netlify Drop
Arrastra la carpeta `matvector/` a <https://app.netlify.com/drop>.

### Prueba local en el ordenador
```bash
cd matvector
python3 -m http.server 8080
# abre http://localhost:8080
```
Desde `localhost` funcionan el worker y el service worker. Si abres el archivo directamente con `file://`, el worker no se carga y la app procesa en el hilo principal, que es más lento.

## Uso rápido

| Espacio | Qué hace |
|---|---|
| **Inicio** | Importa desde Galería, Cámara o Archivos (JPG, PNG, HEIC, WebP, SVG, `.matvector`). Muestra los proyectos recientes y 6 imágenes de prueba. |
| **Estudio** | *Preparar*: recorte, rotación, perspectiva, tono, niveles, curvas, nitidez, ruido, fondo y resolución. *Técnica*: 9 motores con parámetros básicos y avanzados. *Zonas*: máscara por pincel para cada capa. *Presets*: 37 composiciones con miniaturas calculadas sobre tu imagen. |
| **Capas** | Permite mostrar u ocultar, bloquear, cambiar color y grosor de punta, duplicar, reordenar, congelar, restaurar, separar grupos (por color o nivel) en capas independientes y eliminar. En *Trazados* se seleccionan, eliminan, simplifican, suavizan y unen trazados. |
| **Plotter** | Papel A6–A3, Carta o personalizado, márgenes y escala. Rellenos convertidos en rayado tonal o sólido, eliminación de duplicados, unión, orden por herramienta y optimización de recorrido. Estadísticas de longitud, tiempo y levantamientos, avisos de densidad, simulación animada y exportación del trabajo MATPLOT. |
| **Biblioteca** | Proyectos, presets propios, paletas de rotuladores físicos y ajustes (tema, resoluciones por defecto). |

Gestos: arrastrar para mover, pellizcar para ampliar y doble toque para ajustar. Mantén pulsado el ojo para ver el original. El botón dividido compara A y B: con «Fijar como A» puedes comparar dos interpretaciones. Deshacer y rehacer están en la cabecera.

**Unidades:** los parámetros de técnica usan «u», que son milésimas del ancho de la imagen. Así el resultado no depende de la resolución. En Plotter y en todas las exportaciones se trabaja en milímetros reales.

## Exportación

- **SVG**: en mm (`width="297mm"` y `viewBox` en mm), con una capa de Inkscape por capa y trazos y rellenos `evenodd`. No incrusta imágenes.
- **PDF 1.4 vectorial**: una página del tamaño del papel, flujo comprimido con Flate si el navegador lo permite.
- **DXF R12 (AC1009)**: polilíneas en mm, una capa DXF por capa y colores ACI.
- **PNG**: a 150, 300 o 600 ppp, solo para visualizar.
- **JSON**: geometría, capas, colores y parámetros.
- **`.matvector`**: proyecto editable, con la imagen original incrustada.
- **Trabajo MATPLOT (`.json`)**: recorridos ordenados por herramienta, en mm, con velocidades y estadísticas. **No se genera G-code**: está desactivado hasta que se valide el control de la máquina (Bambu Lab A1).

Se puede exportar todo junto, solo la capa activa o cada capa por separado (en un ZIP). En iOS se abre la hoja nativa de *Compartir*.

## Estructura

```
matvector/
  index.html            interfaz, estilos e iconos
  manifest.webmanifest  PWA
  sw.js                 caché sin conexión
  icons/                icono 180/192/512 y maskable
  js/engine.js          motor de vectorización (sin dependencias)
  js/worker.js          procesamiento en segundo plano
  js/schema.js          técnicas, parámetros, presets, paletas, papeles
  js/app.js             estado, lienzo, gestos, paneles, proyectos, plotter
  js/export.js          SVG, DXF, PDF, PNG, JSON y ZIP
  js/testimages.js      imágenes de prueba sintéticas
  docs/ARQUITECTURA.md  documentación técnica
  tools/test-engine.js  prueba del motor en Node
```

## Licencia de las imágenes de prueba
Las imágenes de prueba se generan por código dentro de la app (retrato, animal, vegetación, arquitectura, paisaje, ilustración). No hay material de terceros.
