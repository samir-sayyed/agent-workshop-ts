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

// Demo only: a word list misses many emergencies. A real product needs a clinically reviewed check.
const EMERGENCY = /chest pain|can['’]?t breathe|suicid|kill myself|unconscious|overdose/i;

export function emergencyReply(text: string) {
  // Runs before the model. If it returns text, the model is never called.
  if (EMERGENCY.test(text)) {
    return "This may be an emergency. Call 911 now. For a mental health crisis, call or text 988.";
  }
}

function listServices() {
  return SERVICES;
}

type Booking = { service: string; slot: string; reason: string; ageMonths: number };

function loadBookings(): Booking[] {
  return existsSync(BOOKINGS) ? JSON.parse(readFileSync(BOOKINGS, "utf8")) : [];
}

function getSlots({ service }: { service: string }) {
  const taken = loadBookings().filter((b) => b.service === service).map((b) => b.slot);
  return SLOTS[service].filter((slot) => !taken.includes(slot));
}

type Visit = { service: string; slot: string; reason: string; ageMonths: number; hasFever: boolean };

function bookVisit({ service, slot, reason, ageMonths, hasFever }: Visit) {
  if (ageMonths < 3 && hasFever) {
    return "Refused: no care under 3 months with a fever. Direct them to in-person care right away.";
  }
  const open = getSlots({ service });
  if (!open.includes(slot)) return `That slot is not open. Open slots: ${JSON.stringify(open)}`;
  const bookings = loadBookings();
  bookings.push({ service, slot, reason, ageMonths });
  writeFileSync(BOOKINGS, JSON.stringify(bookings, null, 2));
  return "Booked. The user has approved it, so nothing is left to do.";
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
    askFirst: true,
    schema: {
      description: "Book a visit. Use a slot exactly as get_slots returned it. "
        + "The app asks the user to approve before this runs, and they may say no.",
      parameters: {
        type: "object",
        properties: {
          service: SERVICE,
          slot: { type: "string" },
          reason: { type: "string", description: "Why the patient needs the visit." },
          ageMonths: { type: "integer", description: "The patient's age in months. Ask if unknown." },
          hasFever: { type: "boolean", description: "Does the patient have a fever? Ask if unknown." },
        },
        required: ["service", "slot", "reason", "ageMonths", "hasFever"],
      },
    },
  },
};
