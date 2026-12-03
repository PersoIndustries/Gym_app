import { defineSchedule, every, registerWorkflows } from "@lovable.dev/workflows-sdk";
import { sendNotifications } from "./send-notifications/workflow";

const schedule = defineSchedule({ id: "send-notifications-every-15-min", workflow: sendNotifications,
  cadence: every({ minutes: 15 }), timeZone: "UTC", input: {}, overlapPolicy: "skip", enabled: true });

export default registerWorkflows({ workflows: [sendNotifications], triggers: [schedule] });
