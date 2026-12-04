# Ficha de recepción y entrega de vehículos

Aplicación web para un lubricentro: completa la ficha de recepción del vehículo, registra su estado (esquema de daños, revisión visual y fotos), deja constancia de la decisión sobre las pruebas de circulación e imprime dos ejemplares idénticos, uno para el cliente y otro para el establecimiento. También incluye la constancia de entrega, que se puede imprimir en blanco para completarla a mano.

## Privacidad

- Es una página estática: no tiene servidor, base de datos, analítica ni formularios externos.
- Los datos y las fotos quedan solamente en la memoria de la pestaña del navegador. No se usa localStorage, sessionStorage, IndexedDB ni cookies.
- La página tiene una política de seguridad (Content-Security-Policy) que le impide conectarse a cualquier servidor.
- **Al cerrar o recargar la página, la información se pierde y no se puede recuperar.** Hay que imprimir o guardar el PDF antes.
- El repositorio no contiene datos de clientes. No los agregues.

## Uso

1. Abrí la página y completá los datos del establecimiento.
2. Completá la ficha. Son obligatorios para imprimir: nombre comercial y titular del establecimiento, número de orden, fecha y hora de ingreso, cliente, patente, responsable de recepción y la decisión sobre las pruebas de circulación.
3. Daños: tocá el dibujo en el lugar del daño. Cada marca recibe un número; en la lista de abajo elegí el tipo y escribí la observación. También podés agregar daños solo por texto. Para borrar una marca, usá «Eliminar» en la lista (los números se reordenan).
4. Fotos (opcional): hasta seis. Se procesan en el dispositivo y solo se imprimen si marcás «Incluir anexo fotográfico».
5. En «Impresión», elegí si la constancia de entrega va en blanco o con los datos cargados.
6. Tocá **Imprimir por duplicado**. En el diálogo del navegador, elegí la impresora o **Guardar como PDF**, con papel A4. Revisá la vista previa antes de confirmar.
7. Para empezar otra ficha, usá **Limpiar ficha** (conserva los datos del establecimiento).

### Datos fijos del establecimiento (opcional)

Para que los datos del establecimiento aparezcan cargados al abrir la página, editá `js/establecimiento.js` y completá los valores entre comillas. Ese archivo es público: poné solamente datos del establecimiento.

## Publicación en GitHub Pages

1. En el repositorio, entrá a **Settings → Pages**.
2. En «Build and deployment», elegí **Source: Deploy from a branch**.
3. Elegí la rama **main** y la carpeta **/ (root)**. Guardá.
4. Después de uno o dos minutos, la dirección aparece arriba en esa misma pantalla.

Para usarla sin internet, también se puede descargar el repositorio y abrir `index.html` en el navegador.

## Archivos

- `index.html`: estructura de la ficha.
- `css/estilos.css`: diseño de pantalla e impresión A4.
- `js/app.js`: esquema de daños, fotos, validaciones y armado de páginas impresas.
- `js/establecimiento.js`: datos fijos opcionales del establecimiento.

## Aviso

Los textos jurídicos incluidos son una propuesta sujeta a revisión profesional antes de su uso.
