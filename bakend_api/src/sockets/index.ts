// Phase 9: Authenticated Socket.IO server initialization.
// Verifies JWT / HTTP-only session cookie during handshake; joins user:<id>, role:<role>, cohort:<id>, and public rooms.

import type { Server as HttpServer } from "node:http";

export function attachSocketServer(_httpServer: HttpServer): void {
  // Implement in Phase 9 per building_phases/phase9.txt
}
