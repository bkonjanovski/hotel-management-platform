export type CalendarEvent = {
  uid: string;
  start: string;
  end: string;
  cancelled: boolean;
  hash: string;
};
export interface ChannelAdapter {
  name: string;
  parse(content: string, timezone: string): CalendarEvent[];
}
