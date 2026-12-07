# Cambios

## 1.4.0 · herramientas reales
- **Catálogo de 27 herramientas de 13 marcas**: BIC (Cristal, 4 Colours, Intensity), Pilot (G-2, V5, FriXion, Hi-Tec-C), Uni (Signo, PIN, Posca), Staedtler (pigment liner, triplus, Mars micro, Noris colour), Stabilo (point 88, Pen 68), Sakura (Pigma Micron), Faber-Castell (Pitt Artist Pen, Polychromos), Pentel (GraphGear, Sign Pen), rOtring (Isograph, Tikky), Copic Multiliner, Lamy safari y Muji Gel. Cada una con sus grosores de trazo y sus colores con nombre. Son unos 280 colores, aproximados (no son valores oficiales de los fabricantes).
- **Diez tipos de trazo simulados**: bolígrafo, gel, roller, calibrado, estilógrafo, pluma, rotulador, rotulador opaco, portaminas (grafitos 2H a 2B) y lápiz de color. Cada tipo tiene su transparencia, su mezcla multiplicativa (las tintas se oscurecen al superponerse) y su grano de papel o mina. Se ve en pantalla, en el plotter, en la simulación y en el PNG.
- **Capas → toca el color de una capa** para elegir la herramienta: filtro por tipo, modelo, grosor, color y muestra del trazo en directo. También hay una opción «Personalizado».
- **Color → Paleta: Rotuladores** usa cualquier modelo del catálogo (por ejemplo, los 20 colores de Stabilo point 88) y aplica su textura.
- El plotter y el trabajo MATPLOT nombran cada herramienta con marca, modelo y color. El SVG guarda la herramienta en cada capa (`data-herramienta`) y la opacidad de los rotuladores.
- Biblioteca → **Herramientas** muestra el catálogo completo por marca. En Ajustes se puede desactivar la simulación de textura.

## 1.3.0 · experiencia de uso
- **Instalación como app**: en Safari, Inicio muestra cómo instalarla (Compartir → Añadir a pantalla de inicio → «Abrir como app web»). Dentro de otro visor indica la dirección para abrirla en Safari. El aviso desaparece al instalarla o al cerrarlo.
- **Barra de herramientas acoplada** al panel inferior: ya no tapa el dibujo y queda al alcance del pulgar.
- **Botón «Exportar» con texto** en la cabecera. En pantallas estrechas, el nombre del proyecto sustituye a la marca para tener más espacio.
- **Progreso** como barra fina animada sobre el lienzo, en lugar del texto «Procesando».
- **Continuar**: Inicio muestra el último proyecto con su miniatura y un botón para abrirlo.
- **Guía de gestos** la primera vez que se entra en Estudio.
- **iPad y pantallas anchas**: el panel pasa a una columna lateral de 400 px y el dibujo ocupa el resto.

## 1.2.0 · diseño Stadt Zürich
- Paleta de la identidad de Stadt Zürich: negro, blanco y **Züriblau (#0F05A0)** como único acento, sustituyendo al rojo. En modo oscuro el acento se aclara (#AAA5FF) para mantener el contraste en textos e indicadores.
- Tipografía Helvetica Neue (con Arial como respaldo, igual que en la oficina de la ciudad): títulos en negrita pesada con interletraje cerrado, textos en Roman/Medium.
- Contraste más alto: texto secundario más oscuro, separadores negros en cabecera, pestañas y paneles, y subtítulos en negro.
- **Botones claros**: 48 px de alto y texto en negrita. Principal: Züriblau con texto blanco. Secundario: contorno azul. Terciario: gris neutro. Acción irreversible: negro.
- Barra de herramientas con **icono y texto** (Mover, Zonas, Elegir, Dibujar, Original, Comparar, Ajustar).
- Inicio con franja Züriblau a sangre e importación en tres botones grandes: Galería destacada, Cámara y Archivos.
- Deslizadores con mando grande en azul, interruptores azules, opciones seleccionadas en azul con texto blanco.
- Icono nuevo: dibujo rayado en blanco sobre Züriblau.
- Superposiciones del lienzo en azul: máscara, selección, recorte, perspectiva, simulación y mapa de densidad.

## 1.1.0 · auditoría
**Compatibilidad con iPhone**
- Los colores del tema ya no usan `light-dark()`, que solo funciona desde Safari 17.5. Ahora se definen con `prefers-color-scheme`, así que los colores se ven bien también en versiones anteriores de iOS.
- El nombre del proyecto y los selectores de capa usan letra de 16 px, para que Safari no amplíe la página al tocarlos.
- Los botones ya no seleccionan texto ni abren el menú contextual al mantenerlos pulsados.
- Las sombras suaves de las imágenes de prueba ahora funcionan en Safari anteriores a la versión 18, que no admite `ctx.filter`.
- El service worker comprueba primero la red y usa la caché solo sin conexión: las actualizaciones llegan solas y la app avisa cuando hay una versión nueva.

**Errores corregidos**
- Si se pellizcaba con dos dedos mientras se pintaba una máscara, el trazo quedaba aplicado a medias y sin guardar. Ahora se guarda completo.
- Los puntos de puntillismo ya no se cuentan como «trazos diminutos» en los avisos del plotter.
- La caché de geometría tiene un límite de memoria (unos 6 millones de puntos). Esto evita cierres de la app en el iPhone con capas muy densas.
- *Curvas de nivel* calcula como máximo 40 curvas, lo que reduce su tiempo de cálculo en un 40 %.

**Calidad gráfica**
- Los contornos y ejes centrales se suavizan antes de simplificarlos, así que desaparece el escalonado de píxel. Las capas lineales nuevas vienen con suavizado y unión de trazados activados.
- SVG con **curvas Bézier** como opción en Exportar.

**Plotter**
- **Oclusión**: ya no se dibuja lo que queda debajo de las superficies de capas superiores, igual que se ve en pantalla. En la imagen de prueba del gato: −23 % de tinta y los avisos de densidad bajan de 1066 a 2.
- **Rayado continuo en zigzag**: une las filas consecutivas de un relleno para levantar menos la pluma.
- Los trazos más cortos que la punta se marcan en rojo en el mapa de densidad.

**Edición**
- **Historial visible**: botón *Historial* en Técnica, o mantener pulsado Deshacer. Muestra los pasos con nombre y hora y permite volver a cualquiera de ellos.

## 1.0.0
Versión inicial.
