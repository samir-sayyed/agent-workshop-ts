import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Tool } from "./agent.ts";

const BOOKINGS = process.env.BOOKINGS ?? "bookings.json"; // the tests use a file of their own

const SERVICES = {
  urgent_care: "Common non-emergency illness: cold, flu, sore throat, pink eye, rash. All ages.",
  primary_care: "Wellness screenings and ongoing conditions such as asthma or high blood pressure.",
  dermatology: "Skin, hair and nail conditions, reviewed from photos.",
  mental_health: "Talk therapy and psychiatry, scheduled in advance.",
};
const SLOTS: Record<string, string[]> = { // invented
  urgent_care: ["today 7:00 PM", "today 7:30 PM"],
  primary_care: ["tomorrow 9:00 AM", "tomorrow 2:00 PM"],
  dermatology: ["today 8:00 PM"],
  mental_health: ["Thursday 5:00 PM"],
};

function listServices() {
  return SERVICES;
}

function getSlots({ service }: { service: string }) {
  return SLOTS[service];
}

type Visit = { service: string; slot: string; reason: string };

function bookVisit({ service, slot, reason }: Visit) {
  const open = SLOTS[service];
  if (!open.includes(slot)) return `No such slot. Open slots: ${JSON.stringify(open)}`;
  const bookings = existsSync(BOOKINGS) ? JSON.parse(readFileSync(BOOKINGS, "utf8")) : [];
  bookings.push({ service, slot, reason });
  writeFileSync(BOOKINGS, JSON.stringify(bookings, null, 2));
  return "Booked.";
}

const SERVICE = { type: "string", enum: Object.keys(SERVICES) };

export const TOOLS: Record<string, Tool> = {
  list_services: {
    run: listServices,
    schema: {
      description: "List the kinds of visit we offer and what each one is for.",
      parameters: { type: "object", properties: {} },
    },
  },
  get_slots: {
    run: getSlots,
    schema: {
      description: "Get the open appointment slots for one service.",
      parameters: { type: "object", properties: { service: SERVICE }, required: ["service"] },
    },
  },
  book_visit: {
    run: bookVisit,
    schema: {
      description: "Book a visit. Use a slot exactly as get_slots returned it.",
      parameters: {
        type: "object",
        properties: {
          service: SERVICE,
          slot: { type: "string" },
          reason: { type: "string", description: "Why the patient needs the visit." },
        },
        required: ["service", "slot", "reason"],
      },
    },
  },
};
