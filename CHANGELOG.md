# Cambios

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
