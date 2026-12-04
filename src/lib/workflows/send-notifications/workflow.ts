import { createWorkflow } from "@lovable.dev/workflows-sdk";
import { queueDue, sendPending } from "../../push/push.server";

export const sendNotifications = createWorkflow({
  id: "send-notifications",
  version: "v1",
  description: "Prepara los avisos que tocan por hora y los envía a los teléfonos de los socios.",
}).handler(async (ctx) => {
  await ctx.step("queue-due-notices", () => queueDue(), { meta: {
    title: "Preparar avisos programados",
    description: `Revisa las clases y eventos y deja en cola los avisos que tocan ahora. Cada aviso se prepara una sola vez por persona.
- Recordatorio a quien asiste a una clase que empieza en la próxima hora.
- Aviso de riesgo a quien asiste a una clase que no llega al mínimo, dos horas antes de la hora límite de cancelación automática.
- Aviso de entreno publicado cuando llega la hora que programó el profesor o el admin.
- Resumen semanal los domingos a partir de las 19:00 (hora de España) si el gimnasio tiene clases la semana siguiente.
- Aviso de evento a quien no se ha apuntado, 5 días antes y 24 horas antes de que empiece.
- No prepara avisos para quien ha apagado ese tipo en su perfil ni para quien no tiene los avisos activados en ningún dispositivo.
- Borra los avisos con más de 30 días.`,
  } });
  const sent = await ctx.step("send-pending-notices", () => sendPending(), { timeout: 600000, meta: {
    title: "Enviar avisos pendientes",
    description: `Envía al teléfono o navegador de cada persona los avisos que hay en cola, incluidos los de plaza liberada, clase cancelada y evento nuevo.
- Envía como máximo 200 avisos por ejecución; el resto sale en la siguiente.
- No envía avisos preparados hace más de 6 horas.
- Si un dispositivo ya no acepta avisos, lo da de baja.
- Respeta las preferencias actuales aunque el aviso ya estuviera en cola.
- Conserva los fallos temporales para intentarlo de nuevo; un dispositivo que ya recibió el aviso puede recibirlo otra vez si otro dispositivo falla.
- Cierra cada aviso solo cuando todos sus dispositivos lo aceptan o ya no están disponibles.`,
  } });
  return { sent };
});
