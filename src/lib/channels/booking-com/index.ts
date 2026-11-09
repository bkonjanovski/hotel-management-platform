import type { ChannelAdapter } from "../types";
import { parseCalendar } from "../ical/parser";
export const bookingCom: ChannelAdapter = {
  name: "Booking.com",
  parse: parseCalendar,
};
