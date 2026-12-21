# Feedback 1

From @nickkmm after the job escalated.

Está en needs-human después de 3 rondas. Autorizo una ronda más con este feedback:

Corrige los 6 hallazgos de la ronda 3. El detalle, con cómo reproducirlos, está en factory/jobs/085-build-the-customer-portal/round-3/ (review-code.md, review-ux.md y review-ui.md). Léelos completos antes de tocar código.

1. Un error del servidor sigue en pantalla después de guardar bien la línea, junto a "Guardado". Límpialo cuando el guardado sale bien y cuando los datos vuelven a ser iguales a los guardados. (context/portal-pedido-context.tsx, hooks/use-line-autosave.ts)
2. Si el cliente corrige un dato mientras el servidor todavía está rechazando el anterior, la corrección nunca se envía. Si hay un cambio más nuevo esperando, envíalo y muestra solo el resultado del último. (hooks/use-line-autosave.ts)
3. Escape con la lista "Tipo de placa" abierta cierra toda la edición y borra lo escrito. Debe cerrar solo la lista.
4. Enter con un dato inválido no muestra el error hasta salir del campo. Debe mostrarlo de inmediato.
5. "Continuar" sin forma de pago muestra el error, pero no mueve el foco ni lo anuncia a lectores de pantalla.
6. Editar y Eliminar usan el title del navegador en vez del Tooltip del proyecto.

Condiciones:
- Primero une origin/main a la rama: ya tiene la #290, que actualizó Next.js, Radix y jsdom. Vuelve a instalar las dependencias del front end.
- Agrega una prueba por cada corrección de comportamiento (1 a 5).
- No cambies lo que ya aprobé: la cantidad de un rango se calcula sola; en carros se elige 1 o 2 placas por carro (2 por defecto); las motos cuentan 99 por serie; el servidor rechaza cantidades que no coinciden con el rango.
- Corre también las pruebas de navegador del portal (e2e/portal-pedido.spec.ts y e2e/portal-access.spec.ts), porque el CI no las corre.
- Al terminar, repite la revisión, deja la versión nueva corriendo en http://localhost:8090 y dime qué probar.
- No mergees la #287: la pruebo yo primero.
