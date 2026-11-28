# Política de Privacidad / Privacy Policy

*Español primero, English below.*

Última actualización / Last updated: 28 de noviembre de 2026 / November 28, 2026

---

## Español

### Resumen
Open Queue funciona en tu PC. **No tiene servidores propios, no tiene cuentas, no tiene telemetría, analíticas ni publicidad, y no nos manda ningún dato.** Todo lo que procesa queda en tu PC y en tu celular, salvo lo que se detalla abajo (imágenes de Riot y, si lo activás, Discord Rich Presence).

Open Queue no está afiliada ni avalada por Riot Games ni por Discord.

### 1. Datos del cliente de League of Legends
Para funcionar, Open Queue se conecta **solo al cliente de League of Legends que está abierto en tu PC** (dirección 127.0.0.1), usando la interfaz local del propio cliente.
- **Credenciales locales:** lee el puerto y la clave temporal que el cliente genera en cada sesión (desde su archivo `lockfile` o la línea de comandos del proceso). Se usan solo para hablar con el cliente y no se guardan. **Open Queue nunca pide ni ve tu usuario y contraseña de Riot.**
- **Lo que lee del cliente:** tu nombre de invocador o Riot ID (nombre de juego), identificadores de tu cuenta dentro del cliente, el estado de la sala y la cola, la sesión del champ select (campeones, líneas y apodos o nombres tal como los muestra el cliente), tus campeones, aspectos, páginas de runas, hechizos, tu lista de amigos (para invitarlos), invitaciones recibidas, el chat de la sala y del champ select, y tu historial de partidas y maestrías (para ordenar y recomendar campeones).
- **El tiempo de partida:** durante la partida consulta solo el reloj del juego en la interfaz local del juego (127.0.0.1, puerto 2999) para el contador de Discord. No interviene en la partida.
- **Lo que escribe en el cliente:** solo las acciones que vos pedís o configurás (crear sala, buscar, aceptar, pick, ban, runas, hechizos, aspectos, invitaciones, mensajes de chat, cerrar el cliente con "Dodgear").

Estos datos se procesan en memoria mientras la app está abierta y no salen de tu PC, salvo hacia tu celular emparejado y lo que se explica en las secciones 4 y 5.

### 2. Lo que se guarda en tu PC
En la carpeta de datos de la app (en Windows, normalmente `%APPDATA%\open-queue`) se guarda un archivo `config.json` con:
- Tus ajustes: aceptar automático, pick y ban previos, campeones favoritos y odiados, reglas, runas y hechizos por campeón, roles, nombres de las posiciones y ajustes de Discord (si el Rich Presence está activo, el Application ID propio si pusiste uno, tu link de voz, tu mensaje, idioma y si se muestra tu nick).
- El emparejamiento con el celular: un código de 6 dígitos y los tokens de los dispositivos vinculados.

No guarda historial de partidas, chats ni datos de otros jugadores. Podés borrar todo eliminando esa carpeta.

### 3. Celular y red local
Open Queue abre un pequeño servidor web en tu PC para que lo uses desde el celular **dentro de tu red local**. Para conectarse hace falta escanear el QR o escribir el código de 6 dígitos; el panel de escritorio solo responde desde la propia PC. Podés generar un código nuevo, lo que desvincula todos los celulares. La conexión entre la PC y el celular es local y no pasa por ningún servidor nuestro.

En el navegador del celular se guardan, en el almacenamiento local del navegador, el token de emparejamiento y tus preferencias (idioma, cola, apariencia y opciones de pantalla). Podés borrarlos limpiando los datos del sitio en el navegador.

### 4. Servicios de terceros que usa la app
- **Data Dragon (Riot Games):** la app y el celular descargan de `ddragon.leagueoflegends.com` la versión del juego, los nombres de campeones y runas, y los íconos de campeones, hechizos e íconos de perfil. Como cualquier descarga de internet, Riot puede ver la dirección IP desde la que se piden. No se manda ningún dato tuyo en esas consultas.
- **Discord (solo si activás Rich Presence):** ver la sección 5.
- **Chat de League of Legends:** si usás "mandar link del voice", el mensaje se envía por el chat del propio cliente, como si lo escribieras vos, y lo ven los jugadores de esa sala o champ select.

### 5. Discord Rich Presence
Está **desactivado por defecto**. Si lo activás, Open Queue se comunica con la **app de Discord abierta en tu PC** por su canal local (IPC), sin bots ni conexiones a internet propias. Le pasa a Discord una actividad que incluye:
- El estado (en sala, buscando, partida encontrada, eligiendo campeón, jugando, fin de partida) y el nombre de la cola.
- El campeón elegido, con su imagen (un enlace a `cdn.communitydragon.org`, que Discord carga para mostrarla).
- Tu nick de juego (podés ocultarlo con la opción "mostrar nick").
- El tamaño de tu grupo y un identificador de la sala, y el tiempo transcurrido.
- Botones con tu link de voz (si pusiste uno) y con el repositorio de Open Queue.

Discord publica esa actividad en tu perfil y la pueden ver las personas que ven tu estado en Discord, según tu configuración de privacidad de Discord. Desde ese momento ese dato lo trata Discord según su propia política de privacidad. Open Queue no accede a tu cuenta de Discord, tus mensajes, servidores ni amigos de Discord. Por defecto usa la aplicación de Discord de Open Queue; su Application ID no es secreto y no le da a nadie acceso a tus datos.

### 6. Diagnósticos
La app tiene una opción de **diagnóstico** que **solo se activa a mano** desde el panel de la PC. Mientras está activa graba en un archivo `diagnostico-<fecha>.json`, dentro de la carpeta de datos de la app, los eventos del cliente y las respuestas a las acciones de Open Queue, para encontrar errores. Puede incluir datos de la sala y del champ select (por ejemplo campeones, líneas e identificadores o nombres de jugadores tal como los da el cliente), una muestra de hasta 3 amigos, una muestra de hasta 3 mensajes del chat y sus participantes, tus páginas de runas y resúmenes de tu historial. Las claves y tokens se ocultan antes de guardar.

**El archivo nunca se envía solo.** Queda en tu PC y solo lo ve alguien si vos decidís compartirlo (por ejemplo, adjuntándolo a un issue). Revisalo antes de compartirlo y borralo cuando ya no lo necesites.

### 7. Lo que Open Queue NO hace
- No tiene servidores, cuentas ni registro.
- No manda telemetría, estadísticas de uso, errores ni ningún dato a quienes desarrollan la app.
- No muestra publicidad ni vende o comparte datos con nadie.
- No usa cookies de seguimiento.
- No pide ni ve tu usuario y contraseña de Riot ni de Discord.

### 8. Menores
Open Queue no está dirigida a menores de la edad mínima que exigen Riot Games y Discord, y no recopila datos de nadie para nosotros.

### 9. Código abierto
Todo lo descripto se puede verificar en el código: https://github.com/Santiago64/Open-Queue (archivos clave: `src/lcu.js`, `src/server.js`, `src/store.js`, `src/discord.js`).

### 10. Cambios
Si la app cambia en algo que afecte esta política, se actualiza este archivo con una nueva fecha.

### 11. Contacto
Para preguntas o pedidos sobre privacidad, abrí un issue en: https://github.com/Santiago64/Open-Queue/issues

---

## English

### Summary
Open Queue runs on your PC. **It has no servers of its own, no accounts, no telemetry, analytics or ads, and it sends no data to us.** Everything it processes stays on your PC and your phone, except what is described below (Riot images and, if you turn it on, Discord Rich Presence).

Open Queue is not affiliated with or endorsed by Riot Games or Discord.

### 1. League of Legends client data
To work, Open Queue connects **only to the League of Legends client running on your PC** (address 127.0.0.1), using the client's own local interface.
- **Local credentials:** it reads the port and temporary key the client creates each session (from its `lockfile` or the process command line). They are used only to talk to the client and are not stored. **Open Queue never asks for or sees your Riot username and password.**
- **What it reads from the client:** your summoner name or Riot ID (game name), your account identifiers inside the client, lobby and queue status, the champion select session (champions, positions and aliases or names as the client shows them), your champions, skins, rune pages, summoner spells, your friends list (to invite them), received invites, lobby and champion select chat, and your match history and mastery (to sort and recommend champions).
- **Game time:** during a match it only reads the game clock from the game's local interface (127.0.0.1, port 2999) for the Discord timer. It does not interact with the match.
- **What it writes to the client:** only the actions you request or configure (create lobby, queue, accept, pick, ban, runes, spells, skins, invites, chat messages, closing the client with "Dodge").

This data is processed in memory while the app is open and does not leave your PC, except to your paired phone and as explained in sections 4 and 5.

### 2. What is stored on your PC
The app's data folder (on Windows, usually `%APPDATA%\open-queue`) holds a `config.json` file with:
- Your settings: auto-accept, pre-pick and pre-ban, favorite and hated champions, rules, runes and spells per champion, roles, position labels and Discord settings (whether Rich Presence is on, your own Application ID if you set one, your voice link, your message, language and whether your nickname is shown).
- Phone pairing: a 6-digit code and the tokens of linked devices.

It does not store match history, chats or other players' data. You can delete everything by removing that folder.

### 3. Phone and local network
Open Queue starts a small web server on your PC so you can use it from your phone **on your local network**. Connecting requires scanning the QR code or entering the 6-digit code; the desktop panel only answers from the PC itself. You can generate a new code, which unlinks all phones. The connection between your PC and your phone is local and does not go through any server of ours.

Your phone's browser keeps, in its local storage, the pairing token and your preferences (language, queue, appearance and display options). You can remove them by clearing the site's data in your browser.

### 4. Third-party services the app uses
- **Data Dragon (Riot Games):** the app and your phone download the game version, champion and rune names, and champion, summoner spell and profile icons from `ddragon.leagueoflegends.com`. Like any internet download, Riot can see the IP address making the request. None of your data is sent in those requests.
- **Discord (only if you turn on Rich Presence):** see section 5.
- **League of Legends chat:** if you use "send voice link", the message is sent through the client's own chat, as if you typed it, and the players in that lobby or champion select can see it.

### 5. Discord Rich Presence
It is **off by default**. If you turn it on, Open Queue talks to the **Discord app running on your PC** through its local channel (IPC), with no bots and no internet connections of its own. It gives Discord an activity that includes:
- Your status (in lobby, in queue, match found, champion select, playing, post game) and the queue name.
- The champion you picked, with its image (a link to `cdn.communitydragon.org`, which Discord loads to display it).
- Your in-game nickname (you can hide it with the "show nickname" option).
- Your party size, a lobby identifier and the elapsed time.
- Buttons with your voice link (if you set one) and with the Open Queue repository.

Discord publishes that activity on your profile, and the people who can see your Discord status can see it, according to your Discord privacy settings. From then on Discord handles that data under its own privacy policy. Open Queue does not access your Discord account, messages, servers or friends. By default it uses the Open Queue Discord application; its Application ID is not secret and gives no one access to your data.

### 6. Diagnostics
The app has a **diagnostics** option that is **only turned on manually** from the PC panel. While it is on, it records to a `diagnostico-<date>.json` file, in the app's data folder, the client's events and the responses to Open Queue's actions, to help find bugs. It may include lobby and champion select data (for example champions, positions and player identifiers or names as the client provides them), a sample of up to 3 friends, a sample of up to 3 chat messages and their participants, your rune pages and summaries of your match history. Keys and tokens are hidden before saving.

**The file is never sent automatically.** It stays on your PC and only someone else sees it if you choose to share it (for example, by attaching it to an issue). Review it before sharing it and delete it when you no longer need it.

### 7. What Open Queue does NOT do
- It has no servers, accounts or sign-up.
- It sends no telemetry, usage statistics, crash reports or any data to the app's developers.
- It shows no ads and does not sell or share data with anyone.
- It uses no tracking cookies.
- It never asks for or sees your Riot or Discord username and password.

### 8. Children
Open Queue is not directed at anyone under the minimum age required by Riot Games and Discord, and it collects no one's data for us.

### 9. Open source
Everything described here can be checked in the code: https://github.com/Santiago64/Open-Queue (key files: `src/lcu.js`, `src/server.js`, `src/store.js`, `src/discord.js`).

### 10. Changes
If the app changes in a way that affects this policy, this file is updated with a new date.

### 11. Contact
For privacy questions or requests, open an issue at: https://github.com/Santiago64/Open-Queue/issues
