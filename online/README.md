# Elementum · Alpha online
La rama main sigue siendo Elementum 0.13 individual. Esta rama no se publica todavía.
## Configuración
1. Preparar un proyecto de Supabase con acceso autorizado.
2. Ejecutar online/schema.sql y después online/private-parties.sql en SQL Editor.
3. Editar online/config.js con Project URL y publishable key (nunca service_role ni secretos).
4. Configurar Authentication: correo/contraseña, confirmación de correo, URL de sitio y redirect URLs de la futura página de pruebas. Para registros externos, configurar SMTP según los límites del proveedor. Configurar mínimo de contraseña de 12 caracteres también en el proveedor.
5. Servir esta rama por HTTPS y abrir online/index.html. El archivo requiere acceso a la CDN de Supabase.
## Alcance actual
Registro e inicio de sesión, confirmación por correo, creación de grupo privado, código de invitación de 15 minutos de un solo uso (uno activo por grupo), máximo cuatro, salida del grupo y actualización de cantidad de miembros. Solo anfitrión invita; si se va, se disuelve el grupo. No hay directorio, chat, emparejamiento ni presencia pública.
No se ha probado aún con una instancia real de Supabase. La base de datos de guardado individual está preparada, no conectada al juego. No hay combate cooperativo, sincronización del mapa ni persistencia real de progreso conectados todavía. El progreso individual de prueba no será importado automáticamente al futuro servidor autoritativo.
## Próxima fase
Guardar personajes, autenticar conexiones al servidor de juego, validar pertenencia al grupo en servidor, mantener instancias privadas y sincronizar mapa/combate. Botín compartido con asignación atómica al primero que recoge, XP igual para todos los participantes elegibles. PvP y comercio entre jugadores pospuestos.
