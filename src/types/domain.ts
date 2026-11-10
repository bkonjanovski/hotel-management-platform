export type Property = {
  id: string;
  name: string;
  address: string;
  timezone: string;
  currency: string;
};
export type Unit = {
  id: string;
  property_id: string;
  name: string;
  description: string;
  capacity: number;
  active: boolean;
};
export type Reservation = {
  id: string;
  property_id: string;
  unit_id: string;
  guest_name: string | null;
  guest_email: string | null;
  guest_phone: string | null;
  check_in: string;
  check_out: string;
  status: "pending" | "confirmed" | "cancelled" | "external_block";
  source: "direct" | "airbnb" | "booking_com";
  total_price: number | null;
  currency: string;
  notes: string;
};
export type Block = {
  id: string;
  property_id: string;
  unit_id: string;
  start_date: string;
  end_date: string;
  reason: string;
};
export type Connection = {
  id: string;
  property_id: string;
  unit_id: string;
  channel: string;
  external_listing_id: string;
  sync_enabled: boolean;
  sync_status: string;
  last_synced_at: string | null;
  last_error: string | null;
};
export type SyncRun = {
  id: string;
  channel_connection_id: string;
  started_at: string;
  status: string;
  imported_count: number;
  updated_count: number;
  removed_count: number;
  conflict_count: number;
  error_message: string | null;
};
export type Conflict = {
  property_id: string;
  unit_id: string;
  reservation_id: string;
  other_id: string;
  kind: string;
};
export type Workspace = {
  loadedAt?: number;
  properties: Property[];
  units: Unit[];
  reservations: Reservation[];
  blocks: Block[];
  connections: Connection[];
  runs: SyncRun[];
  conflicts: Conflict[];
  displayName: string;
};
