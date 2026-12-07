# MAT VECTOR → MAT STUDIO · Documento de transferencia de conocimiento

**Versión de origen:** MAT VECTOR 1.4.0 · diciembre 2026
**Código fuente de referencia:** https://github.com/jonanmat/matvector (rama `main`)
**App publicada:** https://jonanmat.github.io/matvector/

Este documento recoge todo lo que se diseñó, implementó y validó en MAT VECTOR: requisitos, arquitectura, modelo de datos, algoritmos con sus fórmulas y valores por defecto, la preparación para plotter, los formatos de exportación, el catálogo de herramientas físicas, el sistema de diseño, los patrones de uso y los resultados de las pruebas. Sirve para que otra aplicación (MAT STUDIO, de escritorio) incorpore ese conocimiento sin perder decisiones ni matices. **El código es la fuente de verdad.** Cuando este documento y el código no coincidan, prevalece el código del repositorio.

---

## 0. Cómo usar este documento (para el agente que haga el traslado)

1. Lee este documento entero y después el código de `js/engine.js`, `js/schema.js`, `js/catalog.js`, `js/export.js` y `js/app.js`.
2. Estudia MAT STUDIO **antes** de escribir nada: lenguaje, framework, estructura, modelo de datos, sistema de capas, exportadores y convenciones de interfaz.
3. Decide para cada bloque (§21) si **se reutiliza tal cual**, **se envuelve** o **se reescribe** en el lenguaje de MAT STUDIO.
4. Conserva los **valores por defecto, rangos y fórmulas** de este documento: son el resultado de pruebas y ajustes visuales.
5. Comprueba la paridad con los criterios de §22 antes de dar por terminado cada bloque.

---

## 1. Propósito y requisitos originales

Herramienta profesional para **interpretar imágenes y convertirlas en geometría vectorial editable**, con calidad artística, para dibujar a mano o reproducir con el pen plotter **MATPLOT** (adaptación de una Bambu Lab A1). No es una app de filtros: toda salida es **geometría vectorial real** (polilíneas y polígonos), nunca imágenes rasterizadas incrustadas.

Requisitos que se mantienen:
- Procesamiento **local**, privacidad total, sin suscripciones ni servicios de pago.
- Edición **no destructiva**: el original se conserva y todo lo demás son parámetros.
- Nueve motores combinables mediante **capas**: lineal, manchas, grises, blanco y negro, color, rayado, puntillismo, dibujo artístico y tramas.
- Editor con previsualización inmediata, ajustes básicos y avanzados, historial, deshacer y rehacer, comparación antes/después y entre interpretaciones, máscaras por zonas, selección y borrado de elementos, suavizado/simplificación/unión, y presets.
- **Modo plotter**: papel en mm, márgenes, grosor real de la punta, separación mínima, optimización de recorridos, menos levantamientos, eliminación de duplicados, unión, orden por color o herramienta, longitud, tiempo, simulación animada, avisos de densidad y conversión de rellenos en rayado ejecutable.
- **No generar G-code** hasta que se valide el control de la máquina. Se exporta un *trabajo MATPLOT* neutro (§13).
- Exportación a SVG, DXF, PDF vectorial, PNG, JSON y proyecto editable, con todas las capas juntas o por separado.
- Estética **suiza / Stadt Zürich**: Helvetica Neue, blanco, negro y Züriblau, alto contraste y botones claros (§16).

---

## 2. Inventario de funciones (estado v1.4.0)

**Entrada y preparación**
- Importa JPG, PNG, HEIC (según la plataforma), WebP y SVG (rasterizado a 2000 px) desde galería, cámara o archivos. También abre proyectos `.matvector`. Incluye 6 imágenes de prueba sintéticas (retrato, animal, vegetación, arquitectura, paisaje e ilustración) generadas por código.
- Guarda una maestra de hasta 2400 px y el original intacto.
- Preparación: recorte con proporciones (libre, 1:1, 4:3, 3:4, A vertical y A horizontal), rotación de 90°, ángulo fino de ±45°, volteo, perspectiva de 4 puntos (homografía), exposición, brillo, contraste, gamma, niveles (negro, medios y blanco), curvas (sombras, medios tonos y luces), nitidez, reducción de ruido, eliminación de fondo (color del borde, fondo claro o fondo oscuro) y resolución de proceso (vista previa y exportación).

**Interpretación**
- 9 técnicas con 49 combinaciones de modo, más capas manuales (§8 y Anexo A).
- Postproceso común: simplificar, suavizar, unir, eliminar cortos, ortogonalizar y unir todo en una línea.
- Máscara por capa pintada con pincel (añadir o quitar, invertir, rellenar, vaciar): técnicas distintas en zonas distintas.
- 37 presets o composiciones con miniaturas calculadas sobre la imagen del usuario (Anexo B), y presets propios.

**Edición**
- Capas: visibilidad, bloqueo, herramienta (color, grosor y tipo), duplicar, reordenar, congelar a geometría editable, restaurar parámetros, **separar grupos** en capas independientes (se mantienen paramétricas mediante `params._solo`), renombrar y eliminar.
- Selección de trazos y superficies por toque, borrado, dibujo a mano alzada en una capa manual.
- Historial con nombre y hora de cada paso, salto a cualquier paso, deshacer y rehacer (Cmd/Ctrl+Z).
- Comparación: mantener pulsado para ver el original, vista dividida A/B y «Fijar como A» para comparar interpretaciones.

**Plotter**
- Papel A6–A3, Carta o personalizado, orientación automática, vertical u horizontal, márgenes y escala.
- Rellenos convertidos en rayado tonal, sólido, solo contorno u omitidos; contorno opcional; solape; separación mínima; ángulo; zigzag continuo; **oclusión entre capas**.
- Optimización de recorrido, eliminación de duplicados, unión de extremos, eliminación de trazos mínimos, orden por color o por capa.
- Velocidades de dibujo y desplazamiento, tiempo de subida y bajada de pluma, estadísticas, avisos (trazos diminutos, densidad >150 %, fuera del área útil), mapa de densidad, marcadores de trazos diminutos y simulación animada con pluma y control de velocidad.

**Herramientas físicas**
- Catálogo de 27 modelos de 13 marcas con grosores y colores con nombre (Anexo D).
- 10 tipos de trazo simulados (Anexo C).

**Exportación**
- SVG (polilíneas o Bézier), PDF 1.4, DXF R12, PNG a 150/300/600 ppp, JSON de geometría, proyecto `.matvector` y trabajo MATPLOT JSON. Todo junto, capa activa o cada capa por separado (ZIP). Opción de resolución máxima.

**Plataforma**
- PWA instalable, sin conexión gracias a un service worker (red primero y caché de respaldo, aviso de versión nueva), IndexedDB y autoguardado.
- Interfaz en español, modo claro y oscuro, móvil (panel inferior) y iPad o escritorio ancho (panel lateral de 400 px).

---

## 3. Arquitectura

```
index.html            interfaz, CSS (tokens + componentes), sprite de iconos SVG
js/engine.js          MOTOR (puro, sin DOM): visión por computador, vectorización, plotter
js/worker.js          envoltorio Web Worker del motor (mensajes image/run/plot)
js/schema.js          definición declarativa de técnicas, parámetros, postproceso, presets, papeles
js/catalog.js         catálogo de herramientas físicas y tipos de trazo
js/export.js          SVG, DXF, PDF, PNG, JSON, ZIP, texturas de tinta
js/testimages.js      escenas de prueba procedurales
js/app.js             estado, proyectos, preparación de imagen, lienzo, gestos, paneles, plotter, export
sw.js / manifest      PWA
```

**Principios:**
- El motor **no tiene dependencias** y funciona en un worker, en el hilo principal o en Node.
- La interfaz se **genera desde `schema.js`**: añadir una técnica = una función `T.nombre` en el motor + su entrada en `TECH`.
- Se descartaron OpenCV.js (≈8 MB de WASM) y Potrace a cambio de un arranque instantáneo y control total. En escritorio se pueden usar OpenCV o Potrace si mejoran calidad o velocidad, siempre que se respeten los parámetros (§21).

**API pública del motor (`MVEngine`):**
- `new Img(w, h, rgba, docW=1000)`: contexto de imagen con cachés (`lum`, `blurLum(σ)`, `blurDark(σ)`, `lab(σ)`, `flow(s1, s2, ánguloDefecto)`, `alpha`).
- `run(img, job) → { groups, meta }`. `job = { tech, params, post, mask, groups(si manual) }`.
- `plotPrepare(job) → { paper, map, tools, totals, warnings, tinyPts, heat }`.
- Utilidades: `hatchPolygon`, `orderPaths`, `joinPaths`, `rdp`, `chaikin`, `smoothChain`, `pathLen`, `marching`, `canny`, `thin`, `traceChains`, `kmeans`, `gaussBlur`, `lab2hex`, `hex2lab`, `rgb2lab`, `rng`.

**Protocolo del worker:**
- `{type:'image', key, w, h, docW, rgba}`: la imagen preparada se envía una sola vez por clave.
- `{type:'run', id, key, jobs[]}`: responde con un `result` por capa (`{layerId, hash, groups, meta}`, con `Float32Array` transferibles) y un `done` al final.
- `{type:'plot', id, job}` responde `plot`.
- Si el worker no tiene la imagen, responde `need-image` y la aplicación la reenvía.

**Planificador:**
- Cada capa tiene un **hash**: clave de imagen + técnica + parámetros + postproceso + versión de máscara + versión de edición. Solo se recalculan las capas cuyo hash cambió.
- Caché LRU de resultados con presupuesto de unos 6 millones de puntos.
- Solo un cálculo en curso a la vez; si llega otro, se encola el último.

---

## 4. Unidades y coordenadas

- **Unidades de documento (u):** el ancho de la imagen preparada mide siempre **1000 u**; el alto, `1000 · h / w`. Todos los parámetros espaciales de las técnicas van en u, así que el resultado no depende de la resolución de proceso.
- Conversión dentro del motor: `px = u / s`, con `s = 1000 / anchoPx`. Las salidas del motor se escalan de px a u.
- **Mapeo a papel (mm):** `aw = W − 2m`, `ah = H − 2m`, `k = min(aw/1000, ah/docH) · escala`, `ox = m + (aw − 1000k)/2`, `oy = m + (ah − docH·k)/2`. Entonces `mm = (ox + u_x·k, oy + u_y·k)`. Origen arriba a la izquierda, Y hacia abajo.
- **Grosor en pantalla:** `pen_u = pen_mm / k`, con un mínimo visual de 0,75 px.
- Orientación automática: horizontal si `docH < 1000`.
- Papeles: A6 105×148 mm, A5 148×210 mm, A4 210×297 mm, A3 297×420 mm, Carta 216×279 mm.

---

## 5. Modelo de datos

### Proyecto
```jsonc
{
  "id": "…", "name": "…", "created": 0, "updated": 0, "version": 1,
  "prep": { "rot": 0, "angle": 0, "flip": false, "persp": null /* [[u,v]×4] TL,TR,BR,BL normalizados */,
            "crop": [0,0,1,1], "exposure": 0, "brightness": 0, "contrast": 0, "gamma": 1,
            "black": 0, "white": 1, "mid": 1, "shadows": 0, "mids": 0, "highs": 0,
            "denoise": 0, "sharpen": 0, "bg": "none|borde|claro|oscuro", "bgTol": 0.12,
            "res": 900, "resFinal": 1800 },
  "layers": [ /* de abajo (índice 0) hacia arriba */ ],
  "view": { "showImg": 0 },
  "paper": { "fmt": "A4|A6|A5|A3|Carta|custom", "orient": "auto|v|h", "w": 210, "h": 297, "margin": 12, "scale": 1,
             "fillMode": "tonal|solido|contorno|omitir", "outline": true, "overlap": 0.85, "minSep": 0.2,
             "hatchAngle": 45, "zigzag": true, "occlude": true, "dedupe": true, "join": 0.15, "optimize": true,
             "order": "color|capa", "minPath": 0, "vDraw": 40, "vTravel": 120, "penTime": 0.25,
             "showTravel": false, "showHeat": false }
}
```

### Capa
```jsonc
{ "id": "…", "name": "Contornos", "tech": "lineal|manchas|grises|bn|color|rayado|puntillismo|artistico|tramas|manual",
  "params": { /* según Anexo A; params._solo = nombre de grupo para capas separadas */ },
  "post": { "simplificar": 0.25, "suavizar": 0, "unir": 0, "minimo": 0, "ortogonal": false, "continua": false },
  "color": "#111111", "pen": 0.3,                 // mm
  "tool": { "id": "pilot-g2", "n": "Azul" } | null, // herramienta del catálogo
  "ttype": "fineliner" | null,                    // tipo de trazo si es personalizada
  "visible": true, "locked": false,
  "mask": { "w": 384, "h": 288, "b64": "…Uint8 0/255…", "invert": false, "v": 3 } | null,
  "frozen": [ /* grupos en u, si la capa está congelada o es manual */ ] | null,
  "src": { "tech", "params", "post" } | null,     // parámetros originales para «Restaurar»
  "fv": 0 }                                       // versión de edición (entra en el hash)
```
Las capas lineales nuevas llevan `post = {suavizar: 1, unir: 1.5, minimo: 4}`.

### Salida de una técnica: grupos
```jsonc
{ "name": "Nivel 2", "color": "#hex|undefined", "fillColor": "#hex", "tone": 0.6 /* oscuridad 0–1 */, "level": 1,
  "strokes": [ Float32Array[x0,y0,x1,y1,…] ],      // polilíneas abiertas; cerradas = primer punto repetido
  "fills":   [ [ Float32Array(anillo), … ] ] }      // cada relleno = lista de anillos, regla par-impar
```
`meta = { paths, fills, points, ms, truncated, palette?, levels?, count? }`. Hay un límite de seguridad de 2,5 millones de puntos por capa.

Un **punto de puntillismo** se representa como `[x, y, x+0.02, y]` (longitud casi nula), para que lo dibujen todos los renderizadores y el plotter haga una bajada de pluma.

---

## 6. Preparación de imagen (orden exacto)

1. **Geometría:** rotación `rot·90° + angle` con lienzo ampliado y fondo blanco, más volteo → perspectiva (homografía de 4 puntos resuelta con eliminación gaussiana 8×8 y muestreo bilineal; salida de ancho y alto iguales a la media de los lados) → recorte normalizado.
2. **Escala:** el lado largo del recorte se lleva a `res` (vista previa) o `resFinal` (exportación). La geometría intermedia se calcula ya a la escala necesaria.
3. **Tabla de tono por canal (LUT de 256 valores).** Para cada valor `v` entre 0 y 1:
   - `v *= 2^exposure`
   - `v += brightness · 0.3`
   - `cf = tan((clamp(contrast, −0.99, 0.99) + 1) · π/4)`, `v = (v − 0.5) · cf + 0.5`
   - `v = clamp((v − black) / max(0.01, white − black))`, `v = v^(1/mid)`
   - `v = curva(v)`: Catmull-Rom uniforme por los puntos `[0, .25+shadows·.2, .5+mids·.2, .75+highs·.2, 1]`
   - `v = v^(1/gamma)`
4. **Ruido:** gaussiana σ = `denoise` px por canal. **Nitidez:** `v + sharpen · (v − gauss(v, 1.6))`.
5. **Fondo:** relleno por inundación 4-conexo desde todo el borde.
   - `borde`: distancia RGB/441 al color medio del borde menor que `bgTol`.
   - `claro`: luminancia mayor que `1 − 2·bgTol`.
   - `oscuro`: luminancia menor que `2·bgTol`.
   - Los píxeles quitados pasan a alfa 0 y blanco. El motor trata alfa < 128 como papel: luminancia 1 y excluido del color.

La luminancia del motor es `(0.2126 R + 0.7152 G + 0.0722 B) / 255` sobre valores con gamma. La oscuridad es `1 − luminancia`.

---

## 7. Primitivas del motor

- **Desenfoque gaussiano:** tres cajas sucesivas (aproximación de Kovesi), O(n) e independiente de σ.
- **Sobel; Canny:** referencia = percentil 98,5 % de la magnitud no nula; `alto = ref · (0.04 + 0.6 · (1 − sens/100)^1.6)`, `bajo = 0.42 · alto`. Supresión de no máximos en 4 direcciones e histéresis 8-conexa.
- **Zhang-Suen** (esqueletización) sobre la lista de píxeles activos, máximo 80 iteraciones.
- **Seguimiento de cadenas:**
  - Primero se recorren los extremos (grado 1) y después el resto (bucles).
  - Se camina hacia delante y hacia atrás.
  - Al terminar, cada cadena se une al píxel de cruce ya visitado, para no dejar huecos.
- **Suavizado de cadenas** (`smoothChain`): 3 pasadas de media `[1,2,1]/4`, con extremos fijos salvo en cadenas cerradas. Después, RDP de 0,45–0,5 px.
- **Marching squares:**
  - Tabla orientada (interior siempre a un lado) que resuelve los puntos de silla con la media central.
  - Enlace por aristas, sin búsquedas.
  - La imagen se rodea de un borde de valor «fuera», así que todos los anillos son cerrados.
  - Las isolíneas se cortan en el borde de la imagen (`splitAtBorder`).
- **Binaria a anillos** (`binToRings`):
  - Cierre o apertura morfológica con caja O(n) (dilatación = media > 1e−3; erosión = media > 1 − 1e−3).
  - Elimina islas (componentes 1) y agujeros interiores (componentes 0 que no tocan el borde) por debajo del área mínima; `fillHoles` opcional.
  - Gaussiana σ ≥ 0,7 sobre la máscara, marching squares a 0,5, RDP cerrado, área mínima y Chaikin.
- **RDP** iterativo y RDP cerrado (se divide en el punto más lejano); **Chaikin** abierto o cerrado; **ortogonalizar** con tolerancia de 8–9°.
- **Rejilla de extremos** (`EndGrid`): búsqueda en anillos de Chebyshev limitada a la extensión de la rejilla. **`joinPaths`** une extremos más cercanos que d, por ambos lados. **`orderPaths`**: vecino más próximo con inversión de trazos y rotación de los cerrados hacia el punto de entrada.
- **Color:** sRGB → CIELAB (D65). **k-means++** sobre hasta 40 000 muestras, 14 iteraciones, centros ordenados de oscuro a claro. `lab2hex` para mostrar los colores.
- **Campo de flujo (tensor de estructura):**
  - Sobel sobre la luminancia suavizada (σ s1); `J11 = gx²`, `J22 = gy²`, `J12 = gx·gy`, suavizados con σ s2.
  - `θ = ½·atan2(2·J12, J11 − J22) + π/2` da la tangente al borde.
  - `peso = coherencia · min(1, traza/(0.05 · P90))`.
  - El vector final mezcla esa tangente con el ángulo por defecto según el peso.
- **Líneas de flujo** (Jobard–Lefer simplificado):
  - Separación local `dsep = dmin + (dmax − dmin) · (1 − oscuridad)^γ`; se rechaza un tramo si otra línea está a menos de `dsep · 0.55`.
  - Integración RK2 con paso de 1 px y orientación alineada con el paso anterior.
  - Semillas en rejilla de 0,9·dmin con jitter, en orden aleatorio.
  - Se descartan las líneas cortas; ondulación opcional por ruido.
- **Puntillismo:**
  - Muestreo por rechazo con `p = oscuridad^γ`.
  - En modo orgánico, **Lloyd ponderado** (Voronoi de Secord) sobre una rejilla de ≤520 px, con búsqueda en anillos y solo sobre píxeles con peso.
  - En modo regular, dither **Bayer 8×8** o tamaño variable.
- **Línea continua (TSP):** puntos relajados → vecino más próximo → 2-opt con ventana de 60 y 1200 ms como máximo.
- **Barrido de líneas:** paralelas a cualquier ángulo con desplazamiento; se activan donde `cond(x,y)` es cierto. Admiten ondulación (ruido 1D), longitud máxima con hueco, segmento mínimo, zigzag y curvatura (`bend`).
- **Niveles tonales:** `levelThr(i, n, lo, γ) = lo + (1 − lo)·(i/n)^γ`. En el rayado, el nivel i está activo si `oscuridad > levelThr(i+1, n+1, lo, γ)`.
- **Desplazamientos del paralelo** por nivel: `[0, .5, .25, .75, .125, .625, .375, .875]·sep`. **Ángulos del cruzado:** `base + [0, 90, 45, −45, 22.5, −67.5, 67.5, −22.5]`. **Multidireccional:** `base + i·Δ`.

---

## 8. Técnicas (qué hace cada una)

Los parámetros completos, con rangos, valores por defecto y condiciones de visibilidad, están en el **Anexo A**.

- **01 Lineal**
  - *Contornos*: Canny → Zhang-Suen → cadenas → suavizado → RDP.
  - *Ejes centrales*: umbral de oscuridad → limpieza → esqueleto.
  - *Contornos tonales*: isolíneas de la oscuridad suavizada en N niveles.
  - *Línea continua*: une todos los contornos en orden, o TSP sobre puntillismo si `fuente = puntos`.
- **02 Manchas**
  - Por luminosidad: N niveles anidados a partir de cuantiles (o uniformes) ×(2·umbral), con simplificación fuerte, cierre (unión) e islas. El nivel más oscuro es negro.
  - Por color: k-means con k = N+1, ignorando el papel.
- **03 Escala de grises:** N umbrales automáticos (cuantiles), uniformes o manuales. Rellenos anidados del más claro al más oscuro, cada uno con el gris medio de su franja y `tone`. Devuelve la paleta tonal en `meta.levels`.
- **04 Blanco y negro**
  - Contraste alrededor de 0,5.
  - Umbral global, o adaptativo (media local de ventana −C, junto con L < 0,97 o L < umbral·0,35).
  - Invertir, silueta (rellena agujeros y cierra 2 px) y salida como superficie o solo contorno.
- **05 Color**
  - Paleta automática (k-means Lab), editada (`paleta` de entradas `{c: color del centro, o: color de salida, on}`) o de rotuladores (colores del catálogo).
  - La asignación se hace por ΔE sobre los centros activos.
  - Se agrupa por color de salida, así que sustituir o fusionar colores es solo cambiar `o`.
  - Opción de ignorar el papel (L > 92) y área por color en `meta.palette[].share`.
- **06 Rayado:** paralelo, cruzado, multidireccional, siguiendo contornos (isolíneas, niveles×4) o curvo orgánico (líneas de flujo).
- **07 Puntillismo:** orgánico (Voronoi), aleatorio o regular; forma punto, círculo (radio variable con el tono) o trazo corto orientado por el flujo.
- **08 Dibujo artístico:** composiciones de primitivas en grupos con nombre.
  - *Grabado*: talla curva (`bend`) con 2–6 subrayas que engrosan en lo oscuro, más perfil.
  - *Aguafuerte*: cruzado ondulado más línea.
  - *Carboncillo*: trazos cortos curvos orientados por flujo, con cruce en zonas muy oscuras.
  - *Lápiz*: multidireccional con discontinuidades y temblor, más línea.
  - *Tinta*: blanco y negro más línea.
  - *Plumilla*: líneas de flujo más línea.
  - *Botánica*: línea fina suavizada más punteado Voronoi.
  - *Arquitectura*: aristas ortogonalizadas más sombra a 45°.
  - *Gestual*: flujo largo con temblor más acentos.
  - *Topográfico*: curvas de nivel con curva índice cada 5.
- **09 Tramas**
  - *Ondas* (AM+FM): `fase += 2π·F·(0.15 + d)/sep` y `amplitud = A·sep·0.5·d` por píxel.
  - *Trama adaptativa*: lo mismo con onda triangular.
  - *Retícula*: cuadrados concéntricos, `n = round(d·maxN)`.
  - *Curvas de nivel*: máximo 40.
  - *Orgánicas*: líneas de flujo.
  - *Espiral*: de Arquímedes `r = sep·θ/2π` con modulación radial.
  - *Círculos* concéntricos modulados y *Geométrico* (cruces más cruzado).
- **Manual:** geometría en u. Se obtiene al congelar una capa (por ejemplo, al borrar elementos) o al dibujar a mano (RDP 0,35 + Chaikin 1). El postproceso sigue aplicándose.

**Máscara por capa:**
- Mapa de bits Uint8 de lado largo 384, guardado en base64.
- Las técnicas de superficie hacen AND con la máscara antes de contornear.
- Las de línea la consultan en su condición o recortan las polilíneas muestreando cada 1–1,5 px.

**Postproceso**, en este orden: recorte por máscara (solo manual) → simplificar (RDP; cerrado si el primer punto coincide con el último) → ortogonal → unir → suavizar (Chaikin) → eliminar trazos de menos de `minimo` (los puntos se conservan) → unir todo en una línea. A los rellenos también se les aplica simplificar y suavizar.

---

## 9. Preparación para plotter (`plotPrepare`)

1. Mapeo de u a mm (§4). **Herramienta = color + grosor**.
2. **Rellenos:**
   - Se guardan como superficies que tapan lo de debajo y se convierten según `fillMode`.
   - El contorno es opcional.
   - En modo **tonal con niveles anidados** (grises y manchas), cada nivel aporta una **densidad incremental** `D = tono − tono_anterior` y su ángulo **gira 60°** por nivel: el resultado es un cruzado tonal natural.
   - Espaciado `sep = max(minSep, min(12, pen·solape/D))`.
   - En tonal no anidado con 0,6 < D < 0,97 se usan dos direcciones con `sep2 = pen·solape/(D·0.55)`.
   - El color del rayado es el de la capa (si el grupo tiene tono) o el color del grupo (en capas de color).
3. **Rayado de polígonos** exacto: barrido con lista de aristas activas, regla par-impar, ida y vuelta. **Zigzag:** si la fila solo tiene un tramo y el salto es menor que 2,2·sep, se encadena con la anterior.
4. **Oclusión** (activada por defecto):
   - Se recorren las capas de arriba abajo.
   - Primero se recorta todo lo de la capa contra un mapa de bits de **0,2 mm**, muestreando cada 0,14 mm.
   - Después se rasterizan sus superficies en ese mapa.
   - Los fragmentos de menos de 1,25×punta se descartan (salvo que el original ya fuera más corto) y se simplifican con RDP de 0,01 mm.
5. Por herramienta:
   - Se eliminan **duplicados** (hash de coordenadas cuantizadas a 0,05 mm, en los dos sentidos, más el número de puntos).
   - Se filtran los mínimos y se **unen** los extremos (por defecto a 0,15 mm).
   - Se **ordena** por vecino más próximo desde la posición actual, invirtiendo trazos y rotando los cerrados.
   - Herramientas ordenadas por luminosidad (de claro a oscuro) y por grosor si `order = color`.
6. **Estadísticas:**
   - Longitud de dibujo, desplazamiento en vacío y levantamientos.
   - `tiempo = dibujo/vDraw + vacío/vTravel + levantamientos·penTime`.
   - **Cobertura** en celdas de 2 mm: `Σ(longitud·punta)/área`.
7. **Avisos:** trazos de menos de 1,2×punta (los puntos de puntillismo no cuentan), celdas con cobertura > 150 % y dibujo fuera del área útil.

Medido en la prueba del gato: la oclusión baja la tinta un 23 % y las celdas con exceso de densidad pasan de 1066 a 2.

**Simulación:**
- Cronología por trazo: `t0` = fin del anterior + vacío/vTravel + penTime; `t1` = t0 + longitud/vDraw.
- Lienzo incremental fuera de pantalla y cabezal en forma de cruz.
- Velocidades ×1, ×5, ×20, ×100 y ×500, con barra de posición.

---

## 10. Exportación

- **SVG:**
  - `width`/`height` en mm y `viewBox` en mm.
  - Un `<g inkscape:groupmode="layer">` por capa, con `data-herramienta` y `opacity` si la herramienta es translúcida.
  - Un `<path>` por grupo: trazos con `stroke-linecap/linejoin="round"`, rellenos con `fill-rule="evenodd"`.
  - Coordenadas con 3 decimales. Bézier opcional (Catmull-Rom → cúbicas). `<metadata>` en JSON.
- **PDF 1.4:** una página del tamaño del papel (pt = mm·72/25,4, Y invertida), trazos `m/l/S` en lotes de 400, rellenos `f*`, FlateDecode con `CompressionStream` si está disponible y xref correcta.
- **DXF R12 (AC1009):** `$INSUNITS = 4` (mm), una capa DXF por capa con nombre ASCII de hasta 31 caracteres y color ACI más cercano, `POLYLINE`/`VERTEX`/`SEQEND` con Y invertida y rellenos como polilíneas cerradas.
- **PNG:** 150, 300 o 600 ppp, con un límite de 16 Mpx. Simula la textura de la herramienta (§14).
- **JSON de geometría:** `{format:'matvector.geometry', version:1, units:'mm', paper, layers[{name, color, pen, tool, groups[{strokes, fills}]}], params}`.
- **Proyecto:** `{format:'matvector.project', version:1, app, saved, project, image: dataURL de la maestra}`.
- **Geometría** «Superficies» (rellenos vectoriales) o «Plotter» (salida de `plotPrepare`, una capa por herramienta).
- **Resolución máxima:** recalcula las capas con `resFinal`.
- **Alcance:** todo, capa activa o cada capa en un ZIP (ZIP *store* propio con CRC32).

---

## 11. Formato de trabajo MATPLOT (interfaz estable hacia la máquina)

```jsonc
{ "format": "matplot.job", "version": 1, "generator": "MAT VECTOR 1.4.0", "created": "ISO",
  "units": "mm", "origin": "top-left", "y_axis": "down",
  "machine": { "target": "MATPLOT · Bambu Lab A1 (adaptación pen plotter)", "gcode": false,
               "note": "G-code deshabilitado hasta validar el sistema de control de la máquina.",
               "speeds": { "draw_mm_s": 40, "travel_mm_s": 120, "pen_up_down_s": 0.25 } },
  "paper": { "w": 210, "h": 297, "margin": 12 },
  "tools": [ { "id": 1, "color": "#1c3f95", "pen_mm": 0.39, "name": "Pilot G-2 · Azul", "type": "gel" } ],
  "sequence": [ { "tool": 1, "paths": [ [x0,y0,x1,y1,…], … ] } ],   // orden de ejecución ya optimizado
  "stats": { "draw_mm": 0, "travel_mm": 0, "pen_lifts": 0, "est_seconds": 0 },
  "warnings": [ "…" ], "project": "…" }
```
MAT STUDIO debería leer y escribir este formato. Si algún día genera G-code, debe hacerlo como **módulo separado y desactivado** hasta validar la máquina.

---

## 12. Persistencia

- IndexedDB `matvector` v1, con claves externas:
  - `projects` (id → `{id, name, created, updated, thumb(dataURL), layers, json}`)
  - `blobs` (id → `{master: Blob, orig: Blob|null}`)
  - `presets` y `palettes`.
- `localStorage` con prefijo `mv.` para ajustes, opciones de exportación, aviso de instalación y guía de gestos.
- Autoguardado 1,2 s después de cada cambio y tras cada cálculo, con miniatura JPEG de 180 px.
- Historial: instantáneas JSON del proyecto con etiqueta y hora. Máximo 60, o 8 si la instantánea supera 1,5 MB.

---

## 13. Presets incluidos

Están en el **Anexo B** (37 composiciones). Al abrir una imagen de prueba se aplica uno por defecto: retrato → p36, animal → p35, vegetación → p27, arquitectura → p28, paisaje → p37, ilustración → p12. Al importar una foto se aplica p01.

---

## 14. Herramientas físicas y simulación del trazo

- **Tipos de trazo** (Anexo C): transparencia (`globalAlpha`), modo de mezcla (`multiply` hace que las tintas se oscurezcan al superponerse) y **grano**.
- **Mosaico de grano:** 128×128 px en el color de la herramienta.
  - Para lápiz y portaminas, alfa = `1 − grano · clamp((ruido de valor de 8 px · .55 + ruido de 3 px · .3 + aleatorio · .35 + vetas de 2 px · .25 − .25) · 1.25)`.
  - Para el bolígrafo, saltos de tinta aleatorios: con probabilidad `grano · 0.22` el alfa baja a 0,35.
  - El patrón se escala a **0,12 mm por píxel de mosaico** (`setTransform`). Así el grano es físico: invisible a distancia y visible al ampliar.
- Se aplica en el lienzo, el plotter, la simulación, las miniaturas y el PNG. En SVG, PDF y DXF solo se guardan color, grosor, opacidad y nombre.
- **Catálogo** (Anexo D): 27 modelos de 13 marcas, con grosores nominales de trazo y unos 280 colores con nombre. **Los colores son aproximaciones de la tinta sobre papel blanco, no valores oficiales.** El plan previsto es calibrarlos con escaneos de muestras reales del usuario.
- La herramienta de una capa fija su color, su grosor (mm) y su tipo.
- En técnica Color, «Paleta: Rotuladores» toma los colores de un modelo y su textura.
- El plotter y el trabajo MATPLOT nombran cada herramienta por su color: «Marca Modelo · Color».

---

## 15. Rendimiento medido (Chrome de escritorio, vista previa de 900 px)

- Las 49 combinaciones de técnica y modo y los 37 presets sobre 3 imágenes tardan **entre 20 y 830 ms** por capa; la media ronda los 200 ms.
- Las más costosas son color (k-means, unos 450 ms), puntillismo de trazos (unos 570 ms), curvas de nivel (limitadas a 40) y carboncillo.
- En un iPhone se estima entre 1,5 y 3 veces más; no se ha medido en un dispositivo real.
- En escritorio se puede subir la vista previa a 1400–2000 px y la exportación a 3200 px o más.

---

## 16. Sistema de diseño (identidad Stadt Zürich)

**Paleta** (único acento):

| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `--bg` | #FFFFFF | #0B0B10 | fondo |
| `--ink` | #000000 | #FFFFFF | texto, separadores fuertes |
| `--mute` | #4F4F4F | #B0B0B8 | texto secundario (contraste ≥ 7:1) |
| `--line` | #C9C9C9 | #3A3A44 | separadores suaves |
| `--panel` | #EFEFF2 | #1B1B23 | campos, botones terciarios |
| `--stage` | #E4E4E8 | #16161C | alrededor del papel |
| `--acc` | **#0F05A0 Züriblau** | #0F05A0 | rellenos de botones y selecciones |
| `--accTx` | #0F05A0 | #AAA5FF | acento en texto, indicadores y deslizadores (en oscuro, aclarado) |
| `--accSoft` | #E8E7F7 | #1D1947 | fondo de avisos y fila activa |

**Tipografía**
- Helvetica Neue, con Arial de respaldo.
- Títulos con peso 800 y espaciado de −0,02 a −0,04 em; textos 400/500; etiquetas 500–700.
- Base de 16 px (evita el zoom de iOS); tamaños 40–64 / 22–26 / 15–16 / 10–13.
- Mayúscula solo inicial, texto alineado a la izquierda.

**Componentes**
- Ninguno lleva esquinas redondeadas.
- **Botones** de 48 px: principal Züriblau con texto blanco; secundario con contorno azul de 2 px; terciario gris de panel; irreversible negro.
- Barra de herramientas con icono y texto de 10 px; el activo, en azul con texto blanco.
- Pestañas con subrayado de 3 px en el acento; barra de navegación inferior con indicador superior de 3 px.
- Deslizadores: pista de 2 px en negro y mando de 26 px en azul.
- Interruptores cuadrados, azules cuando están activos.
- Opciones en rejilla con borde negro; seleccionadas en azul.
- Avisos con borde izquierdo de 4 px y fondo `accSoft`.
- Iconos lineales con trazo de 1,5–2.

**Lienzo**
- Papel siempre blanco con sombra mínima.
- Superposiciones en azul: máscara rgba(15,5,160,.47), selección, recorte, perspectiva, pluma de la simulación y mapa de densidad.

**Inicio**
- Franja Züriblau a todo el ancho con «MAT VECTOR» en negrita pesada.
- Tarjeta «Continuar» con el último proyecto.
- Tres botones grandes de importación (Galería destacada).
- Recientes y rejilla de imágenes de prueba.

**Icono:** dibujo rayado en blanco sobre Züriblau.

**Disposición**
- Retícula de 8 px y separadores de 1 px.
- En el móvil, panel inferior con tres alturas (≈130 px, 44 % y 78 %) que se arrastra o se toca para cambiar.
- A partir de 900 px, panel lateral derecho de 400 px.

---

## 17. Patrones de uso

- Cinco espacios: **Inicio, Estudio** (Preparar · Técnica · Zonas · Presets), **Capas** (Capas · Trazados), **Plotter** (Papel · Recorrido · Simulación) y **Biblioteca** (Proyectos · Técnicas · Herramientas · Ajustes).
- Cabecera: nombre editable, deshacer y rehacer (mantener pulsado deshacer abre el historial) y botón **Exportar** con texto.
- Gestos: un dedo según la herramienta; dos dedos siempre pellizco y desplazamiento; doble toque para ajustar; rueda del ratón para zoom. **Original** se mantiene pulsado; **Comparar** abre la división arrastrable.
- Herramientas del lienzo: Mover, Zonas (pincel), Elegir (seleccionar y borrar) y Dibujar. Supr/Retroceso borra la selección.
- Los controles se generan desde el esquema: deslizador con valor editable al tocar, selector o interruptor. Los ajustes avanzados se pliegan.
- Cada gesto continuo con un deslizador crea **un solo** paso de historial con el nombre del parámetro.
- Barra de progreso indeterminada de 3 px; guía de gestos la primera vez; aviso de instalación mientras no esté instalada.
- Los diálogos son propios, porque no se usa `alert` ni `prompt`.

---

## 18. Limitaciones conocidas y pendientes

- La eliminación de fondo trabaja por color conectado al borde, no por segmentación semántica.
- El SVG importado se rasteriza; sus vectores no se reutilizan.
- Los colores del catálogo son aproximados y falta calibrarlos.
- No se ha probado en Safari ni en un iPhone real (solo en Chrome con emulación móvil).
- Ideas pendientes:
  - Ancho de trazo variable o modulado.
  - Grosor según presión en el dibujo manual.
  - Calibración de la herramienta escaneando una tarjeta de muestras.
  - Rayado de relleno con varias herramientas por densidad.
  - Exportar y leer HPGL.
  - Unir la aplicación con MAT STUDIO.

---

## 19. Historial de versiones

- **1.0** Base completa.
- **1.1** Auditoría: compatibilidad con iOS, máscara, suavizado de cadenas, Bézier, historial visible, oclusión, zigzag y presupuesto de memoria.
- **1.2** Diseño Stadt Zürich.
- **1.3** UX: barra de herramientas acoplada, Exportar con texto, continuar, instalación e iPad.
- **1.4** Catálogo de herramientas reales y simulación de textura.

El detalle está en `CHANGELOG.md`.

---

## 20. Pruebas usadas (para repetirlas en MAT STUDIO)

- Todas las técnicas y modos sobre la imagen de prueba «retrato»: ninguna salida vacía ni con error; se registran tiempo, trazados y superficies.
- Los 37 presets sobre retrato, animal y arquitectura, con hoja de contactos visual.
- Exportaciones validadas:
  - SVG con parser XML y sin `<image>`.
  - PDF con `qpdf --check` y renderizado con `pdftoppm`.
  - DXF con `ezdxf`.
  - ZIP con `testzip`.
- Plotter: comparación de totales con y sin oclusión o zigzag.
- Sin errores de consola en claro, oscuro, móvil 390×844 e iPad 1180×820.
- Harness del motor en Node: `tools/test-engine.js`.

---

## 21. Guía de portado a MAT STUDIO

| Bloque | Recomendación |
|---|---|
| `engine.js` (puro) | Si MAT STUDIO es **Electron, Tauri o cualquier frontend web**, se reutiliza **tal cual** en un Web Worker. En **Node** se carga con `require`. En otro lenguaje se porta función a función manteniendo las firmas `run(img, job)` y `plotPrepare(job)`. |
| Python (si MAT STUDIO lo es) | Equivalencias: gauss → `cv2.GaussianBlur`; Canny → `cv2.Canny` con los umbrales calculados como en §7; Zhang-Suen → `cv2.ximgproc.thinning` o `skimage.morphology.skeletonize`; marching squares → `skimage.measure.find_contours` (vigila la orientación y los bordes); k-means → `cv2.kmeans` en Lab; RDP → `cv2.approxPolyDP` o propio; rayado de polígonos → `shapely` (intersección con líneas) o el barrido propio; oclusión → `shapely` difference o el mapa de bits de 0,2 mm. Los **valores por defecto y las fórmulas** deben coincidir con este documento. |
| `schema.js` / `catalog.js` | Son datos. Conviértelos a JSON o al formato de MAT STUDIO y genera la interfaz a partir de ellos. |
| `export.js` | Si MAT STUDIO ya exporta, compara y añade lo que falte: mm reales, capas de Inkscape, `data-herramienta`, DXF R12 y PDF vectorial. |
| Modelo de proyecto | Haz que MAT STUDIO lea `.matvector` y JSON de geometría, y lea y escriba `matplot.job`. |
| Diseño | Aplica los tokens de §16 si MAT STUDIO adopta la misma identidad. En escritorio: panel lateral, atajos de teclado y zoom con rueda. |
| Preparación de imagen | Se porta la misma LUT y el mismo orden (§6). En escritorio se puede trabajar a mayor resolución. |

## 22. Criterios de aceptación del traslado

1. Para cada técnica, modo y preset, el número de trazados y superficies a la misma resolución queda dentro de **±10 %** de MAT VECTOR, y el aspecto visual coincide.
2. Un SVG exportado tiene las **mismas dimensiones en mm**, capas y colores, y no contiene imágenes.
3. `plotPrepare` da la longitud de dibujo, los levantamientos y el tiempo de MAT VECTOR con una diferencia de **±5 %**, con la oclusión y el zigzag activados.
4. Un `.matvector` creado en MAT VECTOR se abre en MAT STUDIO y se ve igual. Un `matplot.job` de MAT STUDIO valida contra el esquema de §11.
5. No se genera G-code ejecutable.

---

## Anexo A · Parámetros de las técnicas (generado desde `schema.js`)

### 01 · Lineal (`lineal`)

| Clave | Etiqueta | Rango / opciones | Por defecto | Nivel | Visible si |
|---|---|---|---|---|---|
| `modo` | Modo | selector: `bordes` (Contornos), `centro` (Ejes centrales), `contorno` (Contornos tonales), `continua` (Línea continua) | `"bordes"` | básico | siempre |
| `fuente` | Línea continua a partir de | selector: `bordes` (Contornos), `puntos` (Tono (TSP)) | `"bordes"` | básico | `p.modo === 'continua'` |
| `sensibilidad` | Sensibilidad | 0 – 100 (paso 1) | `55` | básico | `p.modo === 'bordes' \|\| (p.modo === 'continua' && p.fuente !== 'puntos')` |
| `suavizado` | Suavizado | 0.5 – 6 (paso 0.1) | `1.6` | básico | siempre |
| `umbral` | Umbral de trazo | 0.05 – 0.95 (paso 0.01) | `0.45` | básico | `p.modo === 'centro'` |
| `niveles` | Niveles | 1 – 14 (paso 1) | `4` | básico | `p.modo === 'contorno'` |
| `puntos` | Puntos de la línea | 500 – 12000 (paso 100) | `3500` | básico | `p.modo === 'continua' && p.fuente === 'puntos'` |
| `gamma` | Contraste tonal | 0.5 – 3 (paso 0.05) | `1.4` | avanzado | `p.modo === 'continua' && p.fuente === 'puntos'` |
| `blanco` | Umbral de blanco | 0 – 0.6 (paso 0.01) | `0.06` | avanzado | `p.modo === 'continua' && p.fuente === 'puntos'` |
| `minimo` | Detalle mínimo | 0 – 80 (paso 1) u | `10` | básico | siempre |

### 02 · Manchas (`manchas`)

| Clave | Etiqueta | Rango / opciones | Por defecto | Nivel | Visible si |
|---|---|---|---|---|---|
| `fuente` | Segmentación | selector: `lum` (Luminosidad), `color` (Color) | `"lum"` | básico | siempre |
| `niveles` | Manchas / niveles | 1 – 6 (paso 1) | `2` | básico | siempre |
| `umbral` | Umbral | 0.1 – 0.9 (paso 0.01) | `0.5` | básico | siempre |
| `suavizado` | Simplificación | 1 – 12 (paso 0.1) | `3.5` | básico | siempre |
| `union` | Unión de superficies | 0 – 20 (paso 0.5) u | `3` | básico | siempre |
| `islas` | Eliminar islas < | 0 – 400 (paso 5) u² | `60` | básico | siempre |
| `curvas` | Contornos curvos | interruptor | `true` | avanzado | siempre |
| `distribucion` | Umbrales | selector: `auto` (Automáticos), `uniforme` (Uniformes) | `"auto"` | avanzado | `p.fuente === 'lum'` |
| `semilla` | Semilla | 1 – 99 (paso 1) | `1` | avanzado | `p.fuente === 'color'` |

### 03 · Escala de grises (`grises`)

| Clave | Etiqueta | Rango / opciones | Por defecto | Nivel | Visible si |
|---|---|---|---|---|---|
| `niveles` | Niveles tonales | 2 – 10 (paso 1) | `4` | básico | siempre |
| `distribucion` | Umbrales | selector: `auto` (Automáticos), `uniforme` (Uniformes), `manual` (Manuales) | `"auto"` | básico | siempre |
| `umbrales` | Valores | umbrales manuales [0..1] por nivel | — | básico | `p.distribucion === 'manual'` |
| `suavizado` | Suavizado | 0.5 – 8 (paso 0.1) | `1.5` | básico | siempre |
| `islas` | Eliminar islas < | 0 – 300 (paso 5) u² | `25` | avanzado | siempre |

### 04 · Blanco y negro (`bn`)

| Clave | Etiqueta | Rango / opciones | Por defecto | Nivel | Visible si |
|---|---|---|---|---|---|
| `metodo` | Umbral | selector: `global` (Global), `adaptativo` (Adaptativo) | `"global"` | básico | siempre |
| `umbral` | Umbral | 0.02 – 0.98 (paso 0.01) | `0.5` | básico | siempre |
| `contraste` | Contraste | 0.5 – 3 (paso 0.05) | `1.2` | básico | siempre |
| `ventana` | Ventana adaptativa | 5 – 120 (paso 1) u | `35` | básico | `p.metodo === 'adaptativo'` |
| `c` | Corrección local | 0 – 0.2 (paso 0.005) | `0.035` | básico | `p.metodo === 'adaptativo'` |
| `invertir` | Invertir | interruptor | `false` | básico | siempre |
| `silueta` | Silueta (rellenar huecos) | interruptor | `false` | básico | siempre |
| `salida` | Salida | selector: `relleno` (Superficie), `contorno` (Solo contorno) | `"relleno"` | básico | siempre |
| `suavizado` | Suavizado | 0.5 – 6 (paso 0.1) | `1.2` | avanzado | siempre |
| `limpieza` | Limpieza < | 0 – 300 (paso 5) u² | `20` | avanzado | siempre |

### 05 · Color (`color`)

| Clave | Etiqueta | Rango / opciones | Por defecto | Nivel | Visible si |
|---|---|---|---|---|---|
| `modo` | Paleta | selector: `auto` (Automática), `manual` (Editada), `rotuladores` (Rotuladores) | `"auto"` | básico | siempre |
| `colores` | Colores | 2 – 16 (paso 1) | `6` | básico | `p.modo === 'auto'` |
| `paleta` | Colores | paleta editable [{c,o,on}] | — | básico | siempre |
| `papel` | Ignorar color del papel | interruptor | `true` | básico | siempre |
| `suavizado` | Suavizado | 0.5 – 8 (paso 0.1) | `1.5` | básico | siempre |
| `union` | Unión | 0 – 12 (paso 0.5) u | `0` | avanzado | siempre |
| `islas` | Eliminar islas < | 0 – 300 (paso 5) u² | `30` | avanzado | siempre |
| `semilla` | Semilla | 1 – 99 (paso 1) | `1` | avanzado | siempre |

### 06 · Rayado (`rayado`)

| Clave | Etiqueta | Rango / opciones | Por defecto | Nivel | Visible si |
|---|---|---|---|---|---|
| `estilo` | Estilo | selector: `paralelo` (Paralelo), `cruzado` (Cruzado), `multi` (Multidireccional), `contorno` (Siguiendo contornos), `flujo` (Curvo orgánico) | `"cruzado"` | básico | siempre |
| `separacion` | Separación | 2 – 30 (paso 0.5) u | `8` | básico | siempre |
| `niveles` | Niveles tonales | 1 – 8 (paso 1) | `4` | básico | siempre |
| `angulo` | Ángulo | -90 – 90 (paso 1) ° | `45` | básico | siempre |
| `delta` | Giro por nivel | 5 – 90 (paso 1) ° | `37` | básico | `p.estilo === 'multi'` |
| `blanco` | Umbral de blanco | 0 – 0.6 (paso 0.01) | `0.1` | básico | siempre |
| `gamma` | Curva tonal | 0.4 – 3 (paso 0.05) | `1.1` | avanzado | siempre |
| `longitud` | Longitud máxima | 0 – 200 (paso 1) u | `0` | avanzado | siempre |
| `ondulacion` | Ondulación | 0 – 8 (paso 0.1) u | `0` | avanzado | siempre |
| `suavizado` | Suavizado tonal | 0.5 – 6 (paso 0.1) | `1.2` | avanzado | siempre |
| `minimo` | Segmento mínimo | 0 – 20 (paso 0.5) u | `2` | avanzado | siempre |

### 07 · Puntillismo (`puntillismo`)

| Clave | Etiqueta | Rango / opciones | Por defecto | Nivel | Visible si |
|---|---|---|---|---|---|
| `distribucion` | Distribución | selector: `organica` (Orgánica (Voronoi)), `aleatoria` (Aleatoria), `regular` (Regular) | `"organica"` | básico | siempre |
| `puntos` | Puntos | 300 – 40000 (paso 100) | `7000` | básico | `p.distribucion !== 'regular'` |
| `separacion` | Separación | 2 – 30 (paso 0.5) u | `6` | básico | `p.distribucion === 'regular'` |
| `forma` | Forma | selector: `punto` (Punto), `circulo` (Círculo), `trazo` (Trazo corto) | `"punto"` | básico | siempre |
| `tamano` | Tamaño | 0.5 – 12 (paso 0.1) u | `2.5` | básico | `p.forma !== 'punto'` |
| `variable` | Tamaño según tono | interruptor | `true` | básico | `p.forma !== 'punto' \|\| p.distribucion === 'regular'` |
| `gamma` | Contraste tonal | 0.4 – 3 (paso 0.05) | `1.3` | básico | siempre |
| `blanco` | Umbral de blanco | 0 – 0.6 (paso 0.01) | `0.05` | avanzado | siempre |
| `relajacion` | Relajación | 0 – 20 (paso 1) | `8` | avanzado | `p.distribucion === 'organica'` |
| `semilla` | Semilla | 1 – 99 (paso 1) | `1` | avanzado | siempre |

### 08 · Dibujo artístico (`artistico`)

| Clave | Etiqueta | Rango / opciones | Por defecto | Nivel | Visible si |
|---|---|---|---|---|---|
| `estilo` | Técnica | selector: `grabado` (Grabado), `aguafuerte` (Aguafuerte), `carboncillo` (Carboncillo), `lapiz` (Lápiz), `tinta` (Tinta), `plumilla` (Plumilla), `botanica` (Ilustración botánica), `arquitectura` (Dibujo arquitectónico), `gestual` (Dibujo gestual), `topografico` (Dibujo topográfico) | `"grabado"` | básico | siempre |
| `densidad` | Densidad | 0 – 100 (paso 1) | `55` | básico | siempre |
| `detalle` | Detalle | 0 – 100 (paso 1) | `55` | básico | siempre |
| `separacion` | Separación de trazo | 2 – 25 (paso 0.5) u | `6` | básico | siempre |
| `angulo` | Ángulo | -90 – 90 (paso 1) ° | `30` | básico | siempre |
| `aleatoriedad` | Gesto / aleatoriedad | 0 – 100 (paso 1) | `30` | básico | siempre |
| `semilla` | Semilla | 1 – 99 (paso 1) | `1` | avanzado | siempre |

### 09 · Tramas y patrones (`tramas`)

| Clave | Etiqueta | Rango / opciones | Por defecto | Nivel | Visible si |
|---|---|---|---|---|---|
| `estilo` | Patrón | selector: `ondas` (Ondas), `zigzag` (Trama adaptativa), `reticula` (Retícula), `curvas` (Curvas de nivel), `organicas` (Líneas orgánicas), `espiral` (Espiral), `circulos` (Círculos), `geometrico` (Geométrico) | `"ondas"` | básico | siempre |
| `separacion` | Separación | 3 – 40 (paso 0.5) u | `8` | básico | siempre |
| `amplitud` | Amplitud | 0 – 1.5 (paso 0.01) | `0.85` | básico | siempre |
| `frecuencia` | Frecuencia | 0.2 – 8 (paso 0.05) | `1.6` | básico | `['ondas', 'zigzag', 'espiral', 'circulos'].includes(p.estilo)` |
| `angulo` | Ángulo | -90 – 90 (paso 1) ° | `0` | básico | `!['espiral', 'circulos', 'reticula', 'curvas'].includes(p.estilo)` |
| `cx` | Centro X | 0 – 1 (paso 0.01) | `0.5` | básico | `p.estilo === 'espiral' \|\| p.estilo === 'circulos'` |
| `cy` | Centro Y | 0 – 1 (paso 0.01) | `0.5` | básico | `p.estilo === 'espiral' \|\| p.estilo === 'circulos'` |
| `gamma` | Curva tonal | 0.4 – 3 (paso 0.05) | `1` | avanzado | siempre |
| `omitir` | Omitir zonas blancas | interruptor | `false` | avanzado | siempre |
| `blanco` | Umbral de blanco | 0 – 0.6 (paso 0.01) | `0.05` | avanzado | siempre |

### Postproceso de trazados (común a todas las capas)

| Clave | Etiqueta | Rango | Por defecto |
|---|---|---|---|
| `simplificar` | Simplificar | 0 – 4 (paso 0.05) u | `0.25` |
| `suavizar` | Suavizar trazos | 0 – 3 (paso 1) | `0` |
| `unir` | Unir trazados a < | 0 – 20 (paso 0.5) u | `0` |
| `minimo` | Eliminar trazos < | 0 – 60 (paso 1) u | `0` |
| `ortogonal` | Ortogonalizar | interruptor | `false` |
| `continua` | Unir todo en una línea | interruptor | `false` |


## Anexo B · Presets (generado desde `schema.js`)

| Id | Nombre | Categoría | Capas (técnica · parámetros distintos del valor por defecto · punta) |
|---|---|---|---|
| p01 | Contorno limpio | Lineal | **Contornos** `lineal` (sensibilidad=52, suavizado=2) |
| p02 | Línea fina detallada | Lineal | **Líneas** `lineal` (sensibilidad=72, suavizado=1.1, minimo=5) · 0.2 mm |
| p03 | Ejes centrales | Lineal | **Ejes** `lineal` (modo=centro, suavizado=1.4, umbral=0.42) |
| p04 | Línea continua | Lineal | **Línea continua** `lineal` (modo=continua, fuente=puntos, puntos=4000, gamma=1.5) |
| p05 | Manchas de tinta | Manchas | **Manchas** `manchas` (niveles=1, umbral=0.45, suavizado=4, union=4, islas=80) |
| p06 | Manchas en tres valores | Manchas | **Manchas** `manchas` (niveles=3, suavizado=3) |
| p07 | Grises · 4 niveles | Grises | **Grises** `grises` |
| p08 | Grises · 8 niveles | Grises | **Grises** `grises` (niveles=8, suavizado=1) |
| p09 | Alto contraste | Blanco y negro | **Negro** `bn` (umbral=0.48, contraste=1.6) |
| p10 | Umbral adaptativo | Blanco y negro | **Negro** `bn` (metodo=adaptativo, ventana=30, c=0.03, limpieza=30) |
| p11 | Silueta | Blanco y negro | **Silueta** `bn` (umbral=0.55, contraste=1.5, silueta=true, limpieza=120) |
| p12 | Color · 6 tintas | Color | **Color** `color` |
| p13 | Paleta de rotuladores | Color | **Rotuladores** `color` (modo=rotuladores, suavizado=2.2, islas=60, paleta=[8 colores]) |
| p14 | Rayado paralelo | Rayado | **Rayado** `rayado` (estilo=paralelo, separacion=5, angulo=30) |
| p15 | Rayado cruzado | Rayado | **Rayado** `rayado` (separacion=7) |
| p16 | Rayado de contorno | Rayado | **Contorno tonal** `rayado` (estilo=contorno, niveles=5, suavizado=2) |
| p17 | Líneas de flujo | Rayado | **Flujo** `rayado` (estilo=flujo, separacion=6, blanco=0.08) |
| p18 | Puntillismo orgánico | Puntillismo | **Puntos** `puntillismo` (puntos=9000) · 0.35 mm |
| p19 | Puntillismo de trazos | Puntillismo | **Trazos** `puntillismo` (puntos=6000, forma=trazo, tamano=2.2) |
| p20 | Semitono de círculos | Puntillismo | **Círculos** `puntillismo` (distribucion=regular, separacion=9, forma=circulo, tamano=4.2) |
| p21 | Grabado | Artístico | **Grabado** `artistico` (densidad=60, separacion=5, angulo=8) · 0.25 mm |
| p22 | Aguafuerte | Artístico | **Aguafuerte** `artistico` (estilo=aguafuerte, separacion=5.5) · 0.25 mm |
| p23 | Carboncillo | Artístico | **Carboncillo** `artistico` (estilo=carboncillo, separacion=5, aleatoriedad=40) · 0.35 mm |
| p24 | Lápiz | Artístico | **Lápiz** `artistico` (estilo=lapiz, separacion=5, aleatoriedad=35) · 0.2 mm |
| p25 | Tinta | Artístico | **Tinta** `artistico` (estilo=tinta, densidad=40) |
| p26 | Plumilla | Artístico | **Plumilla** `artistico` (estilo=plumilla, separacion=5) · 0.2 mm |
| p27 | Ilustración botánica | Artístico | **Botánica** `artistico` (estilo=botanica, detalle=70) · 0.2 mm |
| p28 | Dibujo arquitectónico | Artístico | **Arquitectura** `artistico` (estilo=arquitectura, separacion=7) · 0.25 mm |
| p29 | Dibujo gestual | Artístico | **Gesto** `artistico` (estilo=gestual, aleatoriedad=45) · 0.4 mm |
| p30 | Topográfico | Artístico | **Curvas** `artistico` (estilo=topografico, detalle=40) |
| p31 | Ondas moduladas | Tramas | **Ondas** `tramas` (separacion=7) |
| p32 | Espiral | Tramas | **Espiral** `tramas` (estilo=espiral, separacion=5, amplitud=1, frecuencia=2.2) |
| p33 | Retícula tonal | Tramas | **Retícula** `tramas` (estilo=reticula, separacion=7, amplitud=0.9) |
| p34 | Trama adaptativa | Tramas | **Zigzag** `tramas` (estilo=zigzag, separacion=6, frecuencia=2.5) |
| p35 | Contorno + manchas + rayado | Composición | **Sombras rayadas** `rayado` (separacion=6, niveles=3, blanco=0.15) · 0.25 mm<br>**Manchas negras** `manchas` (niveles=1, umbral=0.32, suavizado=3, islas=80)<br>**Contornos** `lineal` (sensibilidad=48, suavizado=2) |
| p36 | Retrato a plumilla | Composición | **Modelado** `rayado` (estilo=flujo, separacion=5, blanco=0.12) · 0.2 mm<br>**Perfil** `lineal` (sensibilidad=45, suavizado=2.2) · 0.3 mm |
| p37 | Paisaje en capas de color | Composición | **Color** `color` (papel=false, suavizado=3, islas=80)<br>**Contornos** `lineal` (modo=contorno, suavizado=2, niveles=3) · 0.2 mm |


## Anexo C · Tipos de trazo (generado desde `catalog.js`)

| Clave | Nombre | Alfa | Mezcla | Grano |
|---|---|---|---|---|
| `boli` | Bolígrafo | 0.9 | multiply | 0.2 |
| `gel` | Gel | 1 | source-over | 0 |
| `roller` | Roller | 0.97 | multiply | 0.04 |
| `fineliner` | Calibrado | 1 | source-over | 0 |
| `tecnico` | Estilógrafo | 1 | source-over | 0 |
| `pluma` | Pluma | 0.9 | multiply | 0.06 |
| `rotulador` | Rotulador | 0.8 | multiply | 0.05 |
| `opaco` | Rotulador opaco | 1 | source-over | 0.03 |
| `portaminas` | Portaminas | 0.78 | multiply | 0.6 |
| `lapiz` | Lápiz de color | 0.82 | multiply | 0.5 |


## Anexo D · Catálogo de herramientas (generado desde `catalog.js`, colores aproximados)

| Id | Marca | Modelo | Tipo | Grosores (mm) | Colores |
|---|---|---|---|---|---|
| `bic-cristal` | BIC | Cristal Original | boli | 0.4 | Azul #2a3f9d, Negro #23232b, Rojo #c3242e, Verde #1e7b46 |
| `bic-cristal-fine` | BIC | Cristal Fine | boli | 0.3 | Azul #2a3f9d, Negro #23232b, Rojo #c3242e, Verde #1e7b46 |
| `bic-4c` | BIC | 4 Colours Original | boli | 0.32 | Azul #2a3f9d, Negro #23232b, Rojo #c3242e, Verde #1e7b46 |
| `bic-intensity` | BIC | Intensity Fine | fineliner | 0.4 | Negro #19191d, Azul #2550b0, Rojo #d0283a, Verde #1d8a4a, Violeta #64379a, Rosa #e5579c, Naranja #f07d24, Azul claro #3ea3dc |
| `pilot-g2` | Pilot | G-2 | gel | 0.32 / 0.39 / 0.6 | Negro #1b1b1f, Azul #1c3f95, Rojo #c8102e, Verde #18803c, Azul claro #2f8fd0, Violeta #5b2c86, Rosa #e0458f, Naranja #f07a22, Marrón #6b3e26, Azul marino #1a2550, Burdeos #7a1f35, Turquesa #00a3a6 |
| `pilot-v5` | Pilot | V5 Hi-Tecpoint | roller | 0.3 | Negro #17171b, Azul #1b3fa8, Rojo #d0202f, Verde #149048, Violeta #6a2e8f, Azul claro #3aa0dc, Rosa #e2559b, Naranja #f2801f |
| `pilot-frixion` | Pilot | FriXion Ball 0.7 | gel | 0.35 | Negro #2a2a30, Azul #2a4aa0, Rojo #c9343b, Verde #2a8a4c, Azul claro #3e9ad3, Violeta #6a3a96, Rosa #e26aa3, Naranja #ee8a3c |
| `pilot-hitecc` | Pilot | Hi-Tec-C | gel | 0.18 / 0.25 | Negro #141418, Azul #203f9b, Rojo #cc1f30, Verde #157d40, Azul-negro #1b2440, Marrón #5a3a28, Violeta #62338c, Rosa #e2559b, Naranja #f07d24, Azul claro #3091d1 |
| `uni-signo` | Uni | uni-ball Signo UM-151 | gel | 0.2 / 0.28 | Negro #121216, Azul-negro #1d2742, Azul #1f43a1, Rojo #c71d32, Verde #128041, Violeta #5a2b8a, Marrón #5b3826, Burdeos #7c1e3a |
| `uni-pin` | Uni | PIN fineliner | fineliner | 0.05 / 0.1 / 0.2 / 0.3 / 0.4 / 0.5 / 0.8 | Negro #0e0e10, Gris oscuro #4a4b4e, Sepia #5c3e2b |
| `uni-posca` | Uni | Posca PC-1M | opaco | 0.8 | Negro #121212, Rojo #d7262e, Azul #1f4fb5, Amarillo #ffd21f, Verde #1e9a4a, Naranja #f2791d, Rosa #ef6aa9, Violeta #6c3c99, Marrón #6d4428, Azul claro #4aa9e0, Gris #8a8c8e, Oro #b08d3c, Plata #a7a9ab, Blanco #f6f6f2 |
| `staedtler-pigment` | Staedtler | pigment liner 308 | fineliner | 0.05 / 0.1 / 0.2 / 0.3 / 0.4 / 0.5 / 0.6 / 0.7 / 0.8 / 1 / 1.2 | Negro #101012 |
| `staedtler-triplus` | Staedtler | triplus fineliner 334 | fineliner | 0.3 | Negro #18181c, Azul #1f50b5, Rojo #d22a2f, Verde #1b8f47, Amarillo #f7d21c, Naranja #f37c22, Violeta #6a3a9a, Marrón #6e4629, Gris #7c7f83, Rosa #e9579a, Rosa claro #f29bc3, Azul claro #45a6dc, Verde claro #7fc24a, Azul marino #23356f, Verde oliva #6f7a2e, Lila #8f6bb8, Burdeos #8b2438, Turquesa #00a7b0 |
| `staedtler-mars` | Staedtler | Mars micro 775 | portaminas | 0.3 / 0.5 / 0.7 / 0.9 | 2H #8a8a8f, H #76767b, HB #5d5d62, B #4a4a50, 2B #3a3a40 |
| `staedtler-noris-col` | Staedtler | Noris colour | lapiz | 0.8 | Rojo #c9302c, Azul #2b55b0, Verde #2f8f45, Amarillo #f2cc2a, Naranja #ee7d2a, Marrón #7a4b2d, Negro #2a2a2e, Violeta #6d4a9c, Rosa #e47aa8, Azul claro #5fb0df, Verde claro #8cc054, Gris #8d8f92 |
| `stabilo-88` | Stabilo | point 88 | fineliner | 0.4 | Negro #1a1a1e, Azul #1f4fa8, Rojo #d1283a, Verde #198a44, Amarillo #f9d71c, Naranja #f47d23, Violeta #5e3a96, Marrón #6d4429, Gris #82858a, Rosa #ea5a9b, Azul ultramar #2b3f9c, Azul claro #4aa8dd, Verde claro #78c043, Azul noche #1f2a52, Carmín #b31d3c, Ocre #b58a3a, Lila #8d6ab7, Turquesa #00a2ae, Verde tierra #5d7a2d, Rosa claro #f2a0c4 |
| `stabilo-68` | Stabilo | Pen 68 | rotulador | 1 | Negro #202024, Azul #2a5ab8, Rojo #dc3440, Verde #24994f, Amarillo #fbe03a, Naranja #f58a30, Violeta #6c4aa2, Marrón #7a4e30, Gris #8c8f93, Rosa #ee6aa6, Azul claro #55b2e2, Verde claro #86c852, Turquesa #14aab5, Carmín #c0284a |
| `sakura-micron` | Sakura | Pigma Micron | fineliner | 0.2 / 0.25 / 0.3 / 0.35 / 0.45 / 0.5 | Negro #111113, Sepia #5a3d2b, Azul #1f43a0, Rojo #c8232f, Verde #1c7d44, Violeta #5d3a8f, Marrón #6a4428, Gris frío #6f7479 |
| `fc-pitt` | Faber-Castell | Pitt Artist Pen | rotulador | 0.3 / 0.5 / 0.7 | Negro #151517, Sepia #5b3a29, Gris cálido #6f6a64, Sanguina #9c3b2a, Azul índigo #2c3b6d |
| `fc-polychromos` | Faber-Castell | Polychromos | lapiz | 0.8 | Negro #2b2b2e, Rojo carmín #b8232f, Rojo escarlata #d63a2e, Naranja #ef7b23, Amarillo cadmio #f4c52a, Verde hoja #3d8b3d, Verde oliva #6b7a35, Azul ultramar #2c44a2, Azul celeste #4ea6d8, Violeta #6a4598, Magenta #c63a86, Siena tostada #8a4a2b, Ocre #b88a3e, Gris cálido #8c857c, Gris frío #80878f, Sepia #5b4030 |
| `pentel-graphgear` | Pentel | GraphGear 1000 | portaminas | 0.3 / 0.5 / 0.7 / 0.9 | H #76767b, HB #5d5d62, B #4a4a50, 2B #3a3a40 |
| `pentel-sign` | Pentel | Sign Pen S520 | rotulador | 0.8 | Negro #1c1c22, Azul #234ab0, Rojo #cf2a34, Verde #20914e |
| `rotring-isograph` | rOtring | Isograph | tecnico | 0.1 / 0.13 / 0.18 / 0.25 / 0.35 / 0.5 / 0.7 / 1 | Negro #0d0d0f |
| `rotring-tikky` | rOtring | Tikky Graphic | fineliner | 0.1 / 0.2 / 0.3 / 0.5 / 0.7 | Negro #121214 |
| `copic-multiliner` | Copic | Multiliner | fineliner | 0.03 / 0.05 / 0.1 / 0.3 / 0.5 / 0.7 | Negro #101012, Sepia #5d4130, Marrón #6b4a2e, Gris frío #6d757d, Gris cálido #7b746c, Azul #23479c, Vino #7b2132, Oliva #5d6630 |
| `lamy-safari` | Lamy | safari (pluma F) | pluma | 0.45 | Azul real #2650b5, Negro #1b1b1d, Turmalina #1f8f8a, Violeta #5a3a96 |
| `muji-gel` | Muji | Gel 0.38 | gel | 0.2 | Negro #141417, Azul #21459e, Rojo #c92635, Verde #178043, Azul-negro #1d2640, Marrón #5e3b27, Violeta #5d3290, Rosa #e2579d |
