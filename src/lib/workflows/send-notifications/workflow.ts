import { createWorkflow } from "@lovable.dev/workflows-sdk";
import { queueDue, sendPending } from "../../push/push.server";

export const sendNotifications = createWorkflow({
  id: "send-notifications",
  version: "v2",
  description: "Prepara los avisos que tocan por hora para socios y profesores y los envía a sus teléfonos.",
}).handler(async (ctx) => {
  await ctx.step("queue-due-notices", () => queueDue(), { meta: {
    title: "Preparar avisos programados",
    description: `Cancela las clases bajo mínimo que ya están en ventana, revisa clases y eventos, y deja en cola los avisos que tocan ahora. Cada aviso se prepara una sola vez por persona.
- Cancelación automática por mínimo en la misma pasada, para que el aviso de cancelación salga en el paso de envío de esta misma ejecución (no en la siguiente).
- Recordatorio a quien asiste a una clase que empieza en la próxima hora, y a su profesor con el número de personas apuntadas.
- Aviso de riesgo a quien asiste a una clase que no llega al mínimo y a su profesor, dos horas antes de la hora límite de cancelación automática. El profesor lo recibe aunque no haya nadie apuntado.
- Aviso de entreno publicado cuando llega la hora que programó el profesor o el admin.
- Resumen semanal los domingos a partir de las 19:00 (hora de España) si el gimnasio tiene clases la semana siguiente.
- Aviso de evento a quien no se ha apuntado, 5 días antes y 24 horas antes de que empiece: a los socios activos del gimnasio si es un evento privado, o a los socios activos de todos los gimnasios si es de la comunidad.
- No prepara avisos para quien ha apagado ese tipo en su perfil.
- Quien no tiene los avisos activados en ningún dispositivo los recibe solo en la campanita de la app, sin envío al teléfono.
- Borra los avisos con más de 30 días.`,
  } });
  const sent = await ctx.step("send-pending-notices", () => sendPending(), { timeout: 600000, meta: {
    title: "Enviar avisos pendientes",
    description: `Envía al teléfono o navegador de cada persona los avisos que hay en cola, incluidos los de plaza liberada, clase cancelada, baja de última hora, comunicado y evento nuevo.
- Envía como máximo 200 avisos por ejecución; el resto sale en la siguiente.
- No envía avisos preparados hace más de 6 horas; el push se guarda hasta 8 horas si el teléfono está apagado.
- Cada aviso usa su propia etiqueta y la hora en que se encoló, para que el teléfono no mezcle cancelaciones ni muestre la hora de llegada como si fuera la de la cancelación.
- Si un dispositivo ya no acepta avisos, lo da de baja.
- Respeta las preferencias actuales aunque el aviso ya estuviera en cola.
- Conserva los fallos temporales para intentarlo de nuevo; un dispositivo que ya recibió el aviso puede recibirlo otra vez si otro dispositivo falla.
- Cierra cada aviso solo cuando todos sus dispositivos lo aceptan o ya no están disponibles.`,
  } });
  return { sent };
});
