# Elementum 0.20 — port experimental Three.js

Esta rama conserva la simulación 0.19 y cambia **todo el render del juego** a Three.js r186.1 / WebGL 2. La cámara ortográfica usa las coordenadas top-down existentes. No hay un Canvas 2D pintado encima de una textura: rectángulos, polígonos, sprites y HUD son triángulos coloreados en un BufferGeometry dinámico; el texto usa un atlas SVG rasterizado en una textura. Se conserva la interfaz HTML/CSS (inventario, cuenta, NPC), necesaria en la aplicación web. Los efectos de luz elemental son un shader de pantalla aplicado solo al mundo; F8 conmuta iluminación, F9 muestra FPS y draw calls.

## Probar
En Windows, actualizá esta rama y ejecutá `JUGAR.bat` desde la carpeta del repositorio. Requiere Node.js disponible en PATH; abrirá el navegador una vez iniciado el servidor. Si el puerto 8000 está ocupado, cerrá el servidor anterior. Si abrís index.html con doble clic, se mostrará una explicación.

Con Node.js instalado, desde la raíz del repo en esta rama: `npm run dev`, abrir http://127.0.0.1:8000. El JS de ejecución ya está incluido en dist; no hace falta npm install para este servidor. Three.js y Supabase se cargan desde CDN, por lo que se requiere conexión. Alternativamente usar `python -m http.server 8000`. No abrir index.html con file://. WebGL 2 y aceleración gráfica son necesarios.

## Desarrollo
`npm install` y `npm run build` para regenerar dist desde src. TypeScript está en modo de migración (noCheck); todavía no se ha completado el tipado estricto de la lógica. `npm test` comprueba la geometría y los invariantes básicos del renderer sin abrir una GPU. Los skills están en .agents/skills. Las reglas de juego, la red y los guardados siguen siendo los de 0.19, sin migración de base de datos. Esta rama inicia el laboratorio directamente; no guarda partidas normales.

## Límites
Esta es una migración del render, no una reconstrucción de los mapas o personajes como modelos 3D. No se ha medido el rendimiento en un navegador real ni validado la red multijugador. No publicar como sustituto de main hasta probarlo. Los cambios de gráficos futuros pueden sustituir el lote de geometría por sprites/meshes 3D nativos, manteniendo las coordenadas del mundo.

## 0.21 Neon Arcana — prueba artística
Cámara y lógica intactas. Nuevo héroe pixel art, bufanda animada, armas y criaturas recoloreadas, mazmorra violeta, runas, cristales, antorchas y luces de hechizos intensificadas. F8 alterna luces, F9 estadísticas. La aldea y el diseño de UI quedan para siguientes fases.

## 0.22 Moonlit Realms
Rediseño de aldea, pre-dungeon y salas: cobalto/índigo, luces ámbar y cian, tejados, vegetación, mosaicos, piedra, puertas y cofres. Decoración sin nuevas colisiones; rutas e interacciones originales. Vegetación y mosaicos con recorte por cámara. F8 luces, F9 estadísticas. Protagonista y combate sin cambios.

## 0.23 Forgotten Ruins
Suelo mate oscuro con textura dispersa, entradas del pre-dungeon en ruinas con antorchas y nuevo sprite de aventurero con tres vistas y lateral invertido. Armas independientes. Sin cambios de colisiones, cámara o reglas.

## 0.24 Cavern Ascension
Sprite alineado, rig de agarre por arma, manos dobles, casa del elementalista frontal y camino continuo; pre-dungeon 450 px de altura con cinco cuevas escalonadas. Sesión persistente con restauración y botón de reintento; mantener http://127.0.0.1:8000 y el mismo perfil del navegador. Solo zona 1 abierta.

Efectos: halos procedurales GLSL pixelados y píxeles emisivos, destellos de lanzamiento/impacto para los 14 hechizos, proyectiles elementales y gestos de arco/mago. F8 alterna luz dinámica y halos. El dibujo de las guías de alcance se mantiene separado del daño.

## 0.25 Elemental Embers
Protagonista más ancho con bandas de 33/34/29 px centradas, hombros ajustados al rig, sprites originales de herrero, mercader y elementalista con densidad equivalente. Partículas pixeladas deterministas por elemento, humo residual visual, reflejos de aire, gotas y salpicaduras, piedras marrones, semillas y placas fracturadas elevadas en Terremoto. No modifica daño, alcance, colisiones, estadísticas ni sesión.

## 0.26 Arcane Impact
Pool fijo de 1536 partículas con arrays tipados y emisión directa a BufferGeometry, dirección de impacto, fricción exponencial, altura/gravedad, rebotes de chispas, escala decreciente y gradientes personalizables. Luces de impacto con 12 registros reutilizados (hasta tres activos prioritarios en shader 2D); hit-flash shader de 100 ms. EffectComposer / RenderPass / UnrealBloomPass / OutputPass, umbral HDR 1.08 y conversión sRGB-lineal, sin tone mapping que altere la paleta. F7 bloom, F8 luces/bloom, F9 partículas y estadísticas. Si no hay render target float, usa render directo. No se toca el backend ni las reglas de daño. Los demás FX gráficos siguen en el lote existente.

## 0.27 Arcane Interface
Cofre y comercio de tres columnas con selección/arrastre y validación de ranuras, comerciante sin arrastre a stock. Elementalista: Descifrar/Fusionar juntos y Comerciar, 4 pergaminos comunes únicos por personaje (sin curación). Alias y XP, ajustes persistentes, Esc vuelve atrás, modo pantalla completa de ventana y opción nativa; el navegador controla Esc nativo. Arte de camino mate, etiquetas por hover y brazo del herrero corregido. Alias no es búsqueda pública; invitación privada sin cambios.

El alias se muestra también a miembros del grupo privado, sin búsqueda pública. La barra celeste del inventario representa la experiencia (XP). El arma equipada debe sustituirse por otra antes de almacenarla. El modo de pantalla completa de ventana conserva coordenadas del puntero; Esc nativo está reservado al navegador.
