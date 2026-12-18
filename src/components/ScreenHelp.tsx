import { useLocation } from "@tanstack/react-router";
import { InfoHelp } from "@/components/InfoHelp";

const topics: { prefix: string; label: string; text: string }[] = [
  { prefix: "/admin/settings", label: "Ajustes del box", text: "Aquí están la marca, actividades, roles del equipo y cuotas. Las cuotas separan el acceso a instalaciones, el permiso de reservarlas y las clases incluidas." },
  { prefix: "/admin/spaces", label: "Espacios", text: "Crea salas y pistas, marca si son reservables y asigna el espacio habitual por actividad. Las clases en un espacio bloquean esas franjas para reservas de socios." },
  { prefix: "/admin/agenda", label: "Agenda", text: "Vista diaria de clases por espacio. Sirve para detectar solapes de espacio o de profesor." },
  { prefix: "/admin/metrics", label: "Métricas del box", text: "Resumen por mes natural. Asistencia cuenta a quien el profesor marcó como presente; «sin pasar lista» son reservas de clases ya dadas sin marcar. «Activos en la app» se registra desde diciembre de 2026. Quien oculta su identidad aparece como Anónimo." },
  { prefix: "/admin/gamification", label: "Gamificación", text: "Espacio reservado para retos, puntos y recompensas del box. El contenido llegará en próximas actualizaciones." },
  { prefix: "/admin/members", label: "Socios y permisos", text: "El admin asigna cuotas y roles. Los profesores gestionan clases y asistencia, pero no los ajustes del gimnasio. Un alumno sin cuota activa espera hasta que el gimnasio le dé acceso." },
  { prefix: "/admin/classes", label: "Horario y clases", text: "El horario fijo sirve para generar clases de cada semana. En Ejercicios ves el catálogo Meowscle (puedes ocultarlo) y añades los del box con explicación e imagen; vincula actividades para Mi nivel. Solo Voy cuenta para el mínimo." },
  { prefix: "/platform/users", label: "Usuarios de plataforma", text: "Listado global de cuentas: a qué boxes pertenecen, quitarles un gimnasio o borrar la cuenta. No puedes borrarte a ti mismo ni al único admin activo de un box sin antes reasignar o borrar el gimnasio." },
  { prefix: "/platform/activities", label: "Actividades de plataforma", text: "Catálogo por defecto al crear un gimnasio: nombre, modalidad (WOD, cardio, sesión, libre) y si está activa. Renombrar no cambia las actividades ya creadas en cada box." },
  { prefix: "/platform/changelog", label: "Novedades de plataforma", text: "Registro de cambios por versión y día. Es distinto del Roadmap interno: aquí documentas lo publicado para ti (y más adelante para usuarios)." },
  { prefix: "/platform/exercises", label: "Ejercicios de plataforma", text: "Catálogo por defecto de Meowscle: nombre, unidad, explicación e imagen. Los boxes lo ven automáticamente y pueden ocultar entradas o crear ejercicios propios." },
  { prefix: "/admin/gym-calendar", label: "Calendario del box", text: "Cierres y vacaciones, más el ajuste de inicio de semana. Un cierre bloquea clases y reservas que coincidan con su horario. Las cuotas «pueden entrar» son solo un aviso." },
  { prefix: "/admin", label: "Gestión del gimnasio", text: "El admin configura horarios, espacios, calendario y ajustes (marca, roles, cuotas). Los profesores gestionan clases y proponen eventos. Desactivar reservas oculta Espacios para socios." },
  { prefix: "/class/", label: "Clase y WOD", text: "Tu cuota determina si puedes participar. Asistiré cuenta para tus límites; No asistiré libera la plaza. Los entrenos vacíos no se muestran. Los pesos pueden calcularse con tu RM o estar indicados por nivel." },
  { prefix: "/calendar", label: "Calendarios", text: "El día seleccionado muestra sus clases y eventos debajo. Un día marcado como cerrado puede incluir un cierre parcial: consulta sus horas. Tus límites y días de clases son independientes de las franjas de instalaciones." },
  { prefix: "/my-classes", label: "Mi actividad", text: "Próximas e historial de clases y eventos. En Mi nivel eliges tu nivel, marcas y filtros; pulsa la imagen de un ejercicio para ver su explicación. No asistiré no aparece en Próximas y libera tu plaza." },
  { prefix: "/spaces", label: "Espacios y reservas", text: "Para reservar necesitas una cuota activa, permiso de reserva y una franja de acceso que incluya toda la duración. La reserva puede requerir aprobación del gimnasio. El acceso por sí solo no garantiza una plaza ni controla puertas físicas." },
  { prefix: "/events", label: "Eventos y carreras", text: "Los eventos pueden ser internos del gimnasio o de la comunidad. Tu participación depende de la cuota y las actividades incluidas. Las propuestas de profesores deben ser aprobadas por el admin antes de publicarse." },
  { prefix: "/profile", label: "Perfil", text: "Tu ficha, salud, notificaciones y privacidad. Privacidad y cuenta se divide en Privacidad (asistencia, alias y copia de tus datos), Contraseña y Cuenta (ayuda y cierre de sesión). Si eres profesor, Mis datos muestra tus clases por mes y día, y permite exportarlas. Niveles y marcas están en Mi actividad → Mi nivel. Ocultar asistencia mantiene tu plaza visible como Anónimo." },
  { prefix: "/dashboard", label: "Tu gimnasio", text: "Tu cuota activa determina los días, actividades y límites de participación. Consulta sus condiciones en Perfil. Si necesitas cambiar el acceso, contacta con el admin de tu gimnasio." },
  { prefix: "/codes", label: "Promociones de Meowscle", text: "Estos códigos descuentan el plan de un nuevo gimnasio, no asignan cuotas a socios. Los usos y la caducidad limitan la promoción. Las comisiones de afiliados son informativas; no se realizan pagos automáticos." },
  { prefix: "/dev", label: "Tareas de desarrollo", text: "La prioridad indica el orden de trabajo y el estado distingue pendientes, en curso y hechas. Puedes copiar tareas para compartirlas. Las tareas y operaciones de plataforma aún incluyen datos de desarrollo." },
  { prefix: "/metrics", label: "Métricas de plataforma", text: "Negocio resume las suscripciones. Actividad cuenta a quien abre la app (desde que se activó el registro), los inicios de sesión, las altas y las clases. Uso y límites compara el consumo con los topes de los planes y de los servicios externos." },
  { prefix: "/platform/events", label: "Eventos de la plataforma", text: "Revisa eventos de gym, propuestas externas y autorías. Al aceptar una propuesta puedes editar el evento y publicarlo con o sin aviso a la comunidad. Ocultar lo retira del calendario; eliminar borra también actividades y respuestas." },
  { prefix: "/platform", label: "Inicio de consola", text: "Atajos a operación y catálogo, más el listado de gimnasios. Los datos de facturación de esta consola aún pueden incluir ejemplos de desarrollo." },
];

export function ScreenHelp() {
  const { pathname } = useLocation();
  const topic = topics.find(t => pathname.startsWith(t.prefix));
  return topic ? <InfoHelp label={topic.label}>{topic.text}</InfoHelp> : null;
}