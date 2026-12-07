import { queryOptions } from "@tanstack/react-query";
import { getOrganizerEvents, getOwnershipClaims, getOwnershipQueue } from "./organizer.functions";

export const organizerEventsQuery = () => queryOptions({ queryKey: ["organizer-events"], queryFn: () => getOrganizerEvents() });
export const ownershipClaimsQuery = () => queryOptions({ queryKey: ["ownership-claims"], queryFn: () => getOwnershipClaims() });
export const ownershipQueueQuery = () => queryOptions({ queryKey: ["ownership-queue"], queryFn: () => getOwnershipQueue() });