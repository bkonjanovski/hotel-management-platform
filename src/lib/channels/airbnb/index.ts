import type { ChannelAdapter } from "../types";
import { parseCalendar } from "../ical/parser";
export const airbnb: ChannelAdapter = { name: "Airbnb", parse: parseCalendar };
