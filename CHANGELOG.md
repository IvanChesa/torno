# Cambios

Lo que trae cada versión de Torno. Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/); versiones según [SemVer](https://semver.org/lang/es/). El detalle de cada fase, con sus cifras, está en [`docs/informes/`](docs/informes/).

## [1.3.2] - 2026-12-27

### Arreglado
- Un chasquido en cada vuelta al grabar encima de una capa más corta que la toma, cuando la toma no era un número entero de sus vueltas (con «Ajustar tempo» en NO). La capa se repite ahora con un fundido donde se corta.
- Con un archivo sin tempo, parar y volver a reproducir antes de que llegara la primera toma hacía saltar la canción al principio. Ahora sigue por donde va.
- Al contestar un aviso o cerrar la chuleta de «Atajos» en la página, el foco del teclado se perdía. Ahora pasa a «Reproducir», como a pantalla completa. Con el ratón o con el dedo, la página no se desplaza.
- En ventanas de 860 a 1023 px y con un equipo lento, la portada daba un salto al cargar.

## [1.3.1] - 2026-12-27

### Arreglado
- A pantalla completa no se veían los avisos ni la chuleta de «Atajos»: ni un error del micrófono, ni recuperar la sesión, ni el panel que pide el archivo de tu canción. Ahora salen al lado del aparato o debajo, sin moverlo, y se usan con el ratón, el dedo y el teclado.

## [1.3.0] - 2026-12-26

Canciones: se pone un disco, suena entero y se tocan los bucles encima. Y una guía para la primera visita, el aparato más nítido, y Torno instalable y sin conexión.

### Añadido
- «Poner una canción», junto a la barra de vistas y como primera entrada del menú (CANCIÓN). Seis incluidas, sintetizadas en el navegador: Candil, Ronda y Ribera, de Torno; el Preludio en do mayor de Bach, «Para Elisa» de Beethoven y la «Gymnopédie n.º 1» de Satie, con arreglo propio. Empiezan a sonar sin esperar a que estén enteras.
- Un archivo tuyo: MP3, WAV, M4A u OGG, de hasta 6 minutos. Se lee en el navegador y no sale del equipo.
- Con una canción puesta, el disco la congela y la arrastra y el brazo la filtra. Las teclas 1 a 4 y los diales vuelven a cada capa, y la tecla 0, a la canción.
- La canción sigue al dial del tempo. Las incluidas traen el suyo; a un archivo se le marca con pulsaciones, y «Marcar el 1» lo cuadra con el compás. Los bucles y la canción no se separan.
- El menú CANCIÓN: volumen, repetir, marcar el tempo, marcar el 1 y quitarla. La pantalla enseña el título y el tiempo, y la etiqueta del disco cambia de color.
- El `.torno` guarda la canción puesta. Si es un archivo tuyo, no va dentro: al abrir la sesión, se vuelve a elegir. El autoguardado sí conserva una copia en este navegador, si cabe.
- Exportar la mezcla con la canción entera (CANCIÓN: ENTERA).
- Aviso de usar auriculares al grabar con una canción puesta: si no, el micrófono la recoge.
- En la portada, una entrada más en la guía y una pregunta nueva, «¿Puedo poner mi música?». En «Sobre el proyecto», el crédito de las canciones.
- «Tu primer bucle»: una guía de cinco pasos para la primera visita. Señala qué tocar, avanza sola, se salta y se cierra; se relanza en «Atajos».
- Torno se instala y se toca sin conexión, también las canciones. Si sale una versión nueva con la página abierta, avisa y autoguarda antes de recargar.
- Los temas de contraste de Windows: los botones, las fichas y el plato HTML se ven enteros.

### Cambiado
- La barra de vistas va en dos filas en el escritorio: arriba, la canción, la pantalla completa y los atajos; debajo, las vistas.
- El motor y los *workers* que pesan más por las canciones siguen fuera de la carga inicial, y las canciones van aparte: se descargan al poner una o, después de tocar, con la copia para usar Torno sin conexión.
- Los errores largos se quedan más tiempo a la vista, según lo que midan (antes, 3 segundos todos). En la pantalla del aparato siguen siendo 3, para que no tapen la cuenta de una toma. «EXPORTANDO» dura lo que la exportación.
- Los cantos del aparato, lisos también en pantallas a 1,5× y 2×, en la página y a pantalla completa.
- A pantalla completa en un monitor 4K al 100 o al 125 %, el aparato gasta menos de la mitad de memoria de vídeo.
- El vinilo, igual de negro en el móvil que en el escritorio.
- En «Controles», el estado se lee en la pantalla del aparato. En el escritorio, con el aparato entero, visto desde arriba. En el móvil, de cerca: quedan fuera los diales de las capas 1 y 2 y el reposo, que siguen en «Completo».
- Las etiquetas de los botones de icono se cierran con Escape y no se van al pasar el puntero por encima.
- Las imágenes de detalle, renderizadas de cerca con el propio motor.

### Arreglado
- La pantalla decía «GUARDADO» aunque el archivo no se hubiera podido guardar.
- En una ventana de media pantalla, la portada se movía unos píxeles al llegar el 3D.
- «Recuperar» a media toma perdía la sesión guardada. Ahora avisa y la deja donde estaba.
- Grabar en la misma capa cuyo bucle se acababa de apagar, antes de que llegara el compás, daba una toma vacía y dejaba el aparato mudo.
- En el instrumento sin WebGL, con el dedo, los diales de las capas se soltaban solos al arrastrarlos.

## [1.2.1] - 2026-12-23

Dos arreglos de «Grabar», sin cambios en cómo se toca.

### Arreglado
- «Grabar» nada más salir del reposo se perdía: ni grababa ni avisaba. Ahora la toma espera a que vuelva el audio.
- Si se pulsaba «Grabar» con el audio aún cargando y se cambiaba de pestaña, el micrófono se abría con la pestaña oculta. Ahora no se abre: al volver, se pulsa otra vez.

## [1.2.0] - 2026-12-22

Un rediseño entero, «Marfil»: la web y el aparato, con los mismos controles y atajos.

### Cambiado
- Dirección visual «Marfil» en toda la web: fondo marfil, tinta casi negra, un solo azul cobalto para la acción y bandas de color (azul hondo, noche y cobalto). Contraste AA medido en 72 combinaciones (docs/DISENO.md §2.1).
- Tipografías nuevas, autoalojadas: Barlow Condensed para los titulares, DM Sans para el texto e IBM Plex Mono para los rótulos (74 kB en total; antes, 144).
- Aparato 3D nuevo, rectangular: aluminio lacado en marfil sobre un zócalo grafito con patas, el disco de vinilo a la izquierda, el brazo arriba a la derecha (acaba en un fieltro que descansa sobre el disco y sigue siendo el filtro), el dial del tempo, la pantalla ámbar (en reposo, «torno» en grande), tres teclas cobalto y cuatro diales delante, con los pilotos en su raya. El volumen asoma por el canto derecho y el reposo, por detrás. Los controles y sus atajos no cambian. Las tres teclas van juntas, también en el móvil: su zona de toque mide 44 px de alto y, de ancho, lo que hay de una a otra, 24 px como poco; los demás controles siguen en 44 × 44.
- En reposo, «Reproducir» despierta el aparato. El botón de reposo va en la trasera: con el ratón o el dedo se pulsa desde detrás («Inspeccionar»), y con el teclado, siempre.
- La lectura de la pantalla, en una franja fina debajo del aparato, en el 3D y en el plato HTML (antes, un recuadro oscuro encima). No tapa nada, y al abrir el menú no se mueve nada.
- «Pausar movimiento», también en la cabecera de todas las páginas (antes, solo junto al instrumento).
- El instrumento sin WebGL, con la misma forma rectangular y los mismos colores.
- La portada, como un catálogo del aparato: guía de los nueve controles con pestañas, los detalles, la noche, la anatomía de un bucle, la ficha técnica, las preguntas y el cierre. «Sobre el proyecto» y la 404, con el sistema nuevo.
- El foco del teclado sobre el aparato, en dos bandas (cobalto y crema), visible sobre el marfil, el vinilo y las teclas.
- Pósteres, imágenes del aparato e imagen para compartir, renderizados con el propio motor; favicon nuevo.
- La ficha técnica: los FPS y el peso de la primera visita, medidos otra vez (536 kB · 1,36 MB).
- Los créditos dicen también qué viene de TAPE en el diseño: la familia de colores y letras y el tipo de aparato.

### Arreglado
- «Pantalla completa» en un móvil pequeño tumbado encogía el aparato (55 × 44 px a 667 × 375). Ahora mide ahí lo mismo que en la página o más.
- El aparato no se queda en nada en una ventana muy baja ni con el zum al 400 %.
- En una ventana baja y apaisada de 1024 a 1366 px de ancho, la portada se salía por la derecha.

## [1.1.1] - 2026-12-04

Un texto al día, sin cambios en el instrumento.

### Cambiado
- El autor se presenta como «desarrollador full stack», el mismo rol que en ivanchesa.com: en el pie de todas las páginas y en «Sobre el proyecto» → «Autor».

## [1.1.0] - 2026-12-03

Un tono claro y un modelo 3D nuevo, sin cambios en cómo se toca.

### Cambiado
- Tono claro «Yeso» en toda la web: fondo de piedra clara, tinta de barro y la acción en el oliva del esmalte del disco. El aparato es lo único cálido de la página. Contraste AA medido en 39 combinaciones (docs/DISENO.md §2.1).
- Modelo 3D nuevo, «Torno»: más bajo y recogido sobre un zócalo, con el canto en chaflán, un filete de latón, el disco fino en su bisel, diales de latón torneado y moleteado, teclas de gres en su cama y un hueco oscuro por dentro que se ve al despiezar. Los controles, sus zonas y sus atajos no cambian.
- Luz de día en la escena: un foco ancho y suave, el esmalte y las teclas con el grano de la cerámica y una sombra de contacto más ligera.
- La pantalla del aparato, el espejo y el diagrama de las capas siguen oscuros, con sus propios colores.
- Pósteres, imagen para compartir (y su texto alternativo) y favicon, nuevos; los pósteres, con su fondo pintado (más ligeros que con transparencia).
- La ficha técnica: el peso de la primera visita, medido otra vez (579 kB · 1,39 MB).

### Arreglado
- La barra de desplazamiento: el pulgar, con 3:1 frente al carril.
- Encuadrar cuesta lo mismo que antes con el modelo nuevo (la silueta se queda en unos 8000 puntos).

## [1.0.1] - 2026-12-01

Un enlace nuevo, sin cambios en el instrumento.

### Añadido
- «Sobre el proyecto» → «Autor» enlaza la ficha de Torno en ivanchesa.com (https://ivanchesa.com/proyectos/torno/), para que quien llega aquí vea cómo está hecho (revisión de SEO de ivanchesa.com, 01-12).

## [1.0.0] - 2026-11-09

La primera versión: todas las funciones del instrumento que lo inspira (TAPE) y mejoras propias.

### El audio (fases 1 a 3)
- Núcleo DSP propio (`LoopCore`, TS puro) en un AudioWorklet: transporte por muestras con un solo reloj, cuatro capas en bucle con *varispeed* e interpolación cúbica, filtro de variables de estado por capa, panorama de igual potencia y limitador a −0,3 dBFS.
- Grabación con el micrófono: toma libre (hasta 60 s) o de 1, 2 o 4 compases, cuenta previa, metrónomo, sobregrabación y bloqueos durante la toma.
- Compensación de latencia automática y calibración por clics.
- Deshacer y rehacer (3 estados por capa), cambios de sonido en cola hasta el compás siguiente (exactos a la muestra) y disco para congelar y arrastrar una capa.
- Doce bucles propios sintetizados en un *worker* (batería, bajo, acordes y textura; Re menor, 90 BPM), con nombres en español.
- Tempo de 40 a 240 BPM, tempo por pulsaciones y tempo a partir de la primera toma libre.
- Arranque del audio dentro del gesto, con reintento, errores visibles y `navigator.audioSession`.

### Archivos y el instrumento HTML (fase 2)
- Proyecto `.torno` (versionado y validado entero antes de tocar nada), WAV estéreo de 24 bits de la mezcla (con repeticiones y fundido) y un WAV por pista.
- Autoguardado local en IndexedDB con dos huecos y panel de recuperar.
- El instrumento HTML: todos los controles con teclado y lector de pantalla, sin WebGL.
- Menú del dial principal: sonido, bucle, entrada, sesión y ayuda.

### Despliegue (fase 4)
- Cloudflare Pages: el build que prueba el CI se publica en la vista previa `staging.torno.pages.dev` y en una por rama de fase, y se comprueba como con `curl`.
- Cabeceras de seguridad con la CSP completa (hashes de los scripts en línea), caché inmutable de lo que lleva hash y Dependabot.

### El instrumento 3D (fases 5 y 6)
- Aparato redondo procedural en Three.js (geometría y texturas por código), con materiales físicos, entorno PMREM, sombra de contacto horneada y tres niveles de calidad.
- Render bajo demanda (0 fps en reposo), recuperación del contexto perdido y `dispose()` completo.
- Controles HTML proyectados sobre cada pieza (puntero, dedo, teclado y lector de pantalla con el mismo elemento), zonas táctiles de 44 px y atajos dentro del instrumento.
- Encuadres «Completo», «Capas» y «Controles», modo «Inspeccionar» y «Pausar movimiento».

### La web de producto (fase 7)
- Portada con el instrumento, guía de los 9 controles con «Ver en el instrumento» (viaje de cámara), vista despiezada, anatomía de un bucle, ficha técnica con cifras medidas y preguntas frecuentes.
- `/sobre-el-proyecto` como caso de estudio, página 404 y póster del aparato renderizado con el propio motor.

### Pulido y calidad (fase 8)
- El 3D llega con el primer gesto o con la página quieta, sin bloquear la carga.
- Lighthouse en el CI (móvil, mediana de tres pasadas): `/` 99 · 100 · 100.
- axe sin violaciones (también a 320 px, con el zum al 200 % y con espaciado de texto), foco al navegar y regresión visual con 14 referencias.
- Móvil en horizontal y en pantalla completa, y el plato HTML automático si se pierde el contexto.

### Lanzamiento (fase 9)
- Licencia MIT para el código (la marca, los textos y las imágenes, fuera).
- Flujo de producción: una etiqueta `v*` publica en producción el build del CI de `main`, con prueba en seco.
- README de portfolio, este registro de cambios y la ficha técnica con el primer toque por red.

[1.3.2]: https://github.com/IvanChesa/torno/releases/tag/v1.3.2
[1.3.1]: https://github.com/IvanChesa/torno/releases/tag/v1.3.1
[1.3.0]: https://github.com/IvanChesa/torno/releases/tag/v1.3.0
[1.2.1]: https://github.com/IvanChesa/torno/releases/tag/v1.2.1
[1.2.0]: https://github.com/IvanChesa/torno/releases/tag/v1.2.0
[1.1.1]: https://github.com/IvanChesa/torno/releases/tag/v1.1.1
[1.1.0]: https://github.com/IvanChesa/torno/releases/tag/v1.1.0
[1.0.1]: https://github.com/IvanChesa/torno/releases/tag/v1.0.1
[1.0.0]: https://github.com/IvanChesa/torno/releases/tag/v1.0.0
