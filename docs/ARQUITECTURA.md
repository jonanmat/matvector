# MAT VECTOR · Arquitectura técnica

## 1. Principios
- **Local y privada.** Ninguna imagen sale del dispositivo. El almacenamiento es IndexedDB y el proceso se hace en un Web Worker.
- **Sin dependencias ni compilación.** OpenCV.js (~8 MB de WASM) y Potrace se descartaron. Los algoritmos necesarios están implementados en JavaScript puro, optimizado con `TypedArray`. El arranque es inmediato en Safari iOS y el código es auditable y ampliable.
- **No destructiva.** El original y una copia maestra (≤2400 px) se guardan aparte. La preparación, las técnicas, las máscaras y las ediciones son parámetros del proyecto (JSON). El historial deshace y rehace cualquier cambio.
- **Vista previa rápida, exportación a máxima calidad.** La vista previa se procesa a 900 px por defecto y la exportación se recalcula a 1800 px (ambos configurables). Las coordenadas se expresan en unidades de documento (ancho = 1000 u), así que las dos resoluciones dan geometría equivalente.

## 2. Módulos

| Módulo | Responsabilidad |
|---|---|
| `engine.js` | Algoritmos puros (`MVEngine.run`, `MVEngine.plotPrepare`). Sin DOM. Funciona en worker, hilo principal o Node. |
| `worker.js` | Recibe la imagen preparada una sola vez por clave (`image`), ejecuta trabajos por capa (`run`) y prepara el plotter (`plot`). Devuelve geometría en `Float32Array` transferibles. |
| `app.js` | Estado (`S`), proyecto, preparación de imagen, planificador de procesos, lienzo con `Path2D`, gestos, paneles, historial, IndexedDB, plotter, simulación y exportación. |
| `schema.js` | Definición declarativa de técnicas y parámetros. La interfaz se genera desde aquí. También contiene presets, paletas y papeles. |
| `export.js` | Escritores SVG, DXF R12, PDF 1.4, PNG, JSON y ZIP (store), todos sin librerías. |

Para añadir una técnica: se define `T.nueva = (img, p, ctx) => ({ groups })` en `engine.js` y su entrada en `TECH` de `schema.js`. La interfaz, las capas, el plotter y la exportación la incorporan sin más cambios.

## 3. Flujo de datos
```
archivo → decode (createImageBitmap / <img>; SVG rasterizado) → maestra ≤2400 px
  → geometría: rotación 90°/fina + volteo → perspectiva (homografía 4 puntos, bilineal) → recorte
  → escala a resolución de proceso → tono (LUT: exposición, brillo, contraste, niveles, curvas, gamma)
  → ruido (gauss) → nitidez (máscara de enfoque) → fondo (relleno por inundación desde el borde)
  → RGBA → Worker (cacheado por clave)
  → por capa: técnica → px→u → máscara → postproceso (RDP, ortogonal, unión, Chaikin, mínimos, línea única)
  → grupos {strokes, fills, color, fillColor, tone, level} → Path2D → lienzo
```
Cada capa lleva un **hash** (clave de imagen + técnica + parámetros + postproceso + versión de máscara + versión de edición). Solo se recalculan las capas cuyo hash cambia. Una caché LRU de 40 resultados hace que deshacer sea instantáneo. Si el worker no se puede crear, `Pool` vuelve automáticamente al hilo principal.

## 4. Algoritmos
- **Contornos**: gauss → Sobel → supresión de no máximos → histéresis (umbrales relativos al percentil 98,5 % del gradiente, más estable que el máximo) → Zhang-Suen → seguimiento de cadenas 8-conexas que reconecta los cruces.
- **Ejes centrales**: umbral → limpieza de islas → esqueletización Zhang-Suen → cadenas.
- **Superficies (manchas, grises, B/N, color)**: máscara binaria → cierre morfológico (dilatación/erosión con caja O(n)) → eliminación de islas y agujeros por componentes conexas → desenfoque de la máscara → **marching squares** con tabla orientada y resolución de puntos de silla → RDP en anillo cerrado → Chaikin. Los anillos se rellenan con regla par-impar, así que los agujeros salen correctos en SVG y PDF.
- **Grises**: umbrales por cuantiles, uniformes o manuales. Los niveles anidados se apilan del más claro al más oscuro.
- **Color**: k-means++ en **CIELAB** (muestreo de hasta 40 000 píxeles, 14 iteraciones), asignación por ΔE, paleta editable (sustituir, desactivar, agrupar) o paleta de rotuladores físicos. Se puede ignorar el color del papel.
- **Rayado**: barrido de líneas paralelas a cualquier ángulo, con activación por nivel tonal: paralelo intercalado, cruzado (0/90/45/−45…) o multidireccional. Admite ondulación por ruido 1D, longitud máxima y segmento mínimo. *Siguiendo contornos* usa isolíneas del tono. *Curvo orgánico* usa líneas de flujo.
- **Líneas de flujo**: campo de orientación por **tensor de estructura** (tangente a los bordes, mezclado con un ángulo por defecto según la coherencia) e integración RK2. La separación varía con el tono (Jobard–Lefer simplificado) y se controla con una rejilla espacial.
- **Puntillismo**: muestreo por rechazo según la densidad tonal, más **relajación de Lloyd ponderada** (Voronoi de Secord) en una rejilla reducida y acelerada. Las alternativas son aleatorio o regular con dither Bayer 8×8. Formas: punto, círculo o trazo corto orientado.
- **Línea continua**: puntos relajados → vecino más próximo → 2-opt con ventana y límite de tiempo (estilo TSP art).
- **Tramas**: ondas AM+FM, zigzag adaptativo, espiral y círculos modulados, retícula tonal de cuadrados concéntricos, curvas de nivel, líneas orgánicas y patrón geométrico.
- **Dibujo artístico**: combinaciones de las primitivas anteriores en grupos con nombre. Por ejemplo, grabado = talla curva con engrosamiento por subrayas; aguafuerte = cruzado ondulado + línea; carboncillo = trazos cortos orientados por flujo; arquitectura = aristas ortogonalizadas + sombra a 45°; topográfico = curvas con índice cada 5.

## 5. Preparación para plotter (`plotPrepare`)
1. Mapea de u a mm dentro del área útil (márgenes y escala).
2. Agrupa en **herramientas** por color y grosor de punta.
3. Convierte cada relleno en **rayado poligonal** exacto (barrido con lista de aristas activas y par-impar), en modo boustrofédico. Si una fila tiene un único tramo, se une con la siguiente en zigzag continuo para levantar menos la pluma. En el modo tonal, los niveles anidados aportan densidad incremental y giran 60° por nivel, lo que produce un cruzado tonal natural sin saturar las sombras.
4. Elimina duplicados (hash de la secuencia cuantizada a 0,05 mm en ambos sentidos), filtra mínimos y une extremos cercanos.
5. Ordena por vecino más próximo, con inversión de trazos y rotación de trazos cerrados, usando una rejilla espacial con búsqueda en anillos.
6. **Oclusión** (activada por defecto): recorre las capas de arriba abajo, rasteriza sus superficies en un mapa de bits de 0,2 mm y recorta lo que las capas inferiores dibujarían debajo. Después simplifica los recortes y descarta los fragmentos más cortos que la punta.
7. Calcula estadísticas (dibujo, vacío, levantamientos, tiempo = dibujo/v + vacío/v′ + levantamientos·t) y un **mapa de cobertura** de celdas de 2 mm (longitud × punta / área). Avisa cuando la cobertura supera el 150 % y cuando hay trazos más cortos que la punta.

La simulación reproduce la secuencia con esos tiempos sobre un lienzo incremental fuera de pantalla.

## 6. Persistencia y formatos
- IndexedDB `matvector`: `projects` (JSON + miniatura), `blobs` (maestra + original), `presets`, `palettes`.
- `.matvector`: `{format:'matvector.project', version, project, image(dataURL)}`.
- Trabajo MATPLOT: `{format:'matplot.job', units:'mm', origin:'top-left', machine:{gcode:false,…}, tools, sequence:[{tool, paths}], stats}`. Será la interfaz estable para el futuro módulo de control: el traductor a G-code o a firmware se escribirá contra este formato cuando se valide la máquina.

## 7. Integración futura (MAT STUDIO / MATPLOT)
- `MVEngine` no tiene DOM, así que se puede reutilizar en otras apps o en Node.
- El formato de trabajo y el JSON de geometría están versionados.
- Las técnicas son declarativas: un *preset* es portable entre aplicaciones.

## 8. Rendimiento medido
Medido en Chrome de escritorio, con vista previa de 900 px y las 37 composiciones sobre 3 imágenes de prueba: entre 20 y 830 ms por capa (media aproximada de 200 ms). Lo más costoso es el color (k-means) y las curvas de nivel. En un iPhone reciente cabe esperar entre 1,5 y 3 veces más. La interfaz no se bloquea porque todo corre en el worker. Hay un límite de seguridad de 2,5 millones de puntos por capa.

## 9. Limitaciones conocidas
- La eliminación de fondo es por color conectado al borde, no por segmentación semántica. Funciona bien con fondos lisos.
- HEIC: Safari en iOS lo convierte a JPEG al elegirlo desde Galería. Desde Archivos depende del navegador.
- El SVG importado se rasteriza para procesarlo. No se reutilizan sus vectores originales.
