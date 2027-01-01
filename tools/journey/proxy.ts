/**
 * The only route out of the driven browser. It serves the synthetic page at
 * http://fixture.test/, refuses everything else and records every request.
 */
import { createServer, type Server } from "node:net";

export interface ProxiedRequest {
  at: string;
  method: string;
  target: string;
  served: boolean;
}
export const FIXTURE_ORIGIN = "http://fixture.test";
/** A second site serving the same files: going there from the fixture changes origin. */
export const OTHER_ORIGIN = "http://autre.test";
const ORIGINS = [FIXTURE_ORIGIN, OTHER_ORIGIN];

export interface ProxiedFile {
  type: string;
  body: string;
  /** The answer is sent once this settles: a page that is slow to load, or never done. */
  held?: Promise<void>;
}

export async function startProxy(files: Record<string, ProxiedFile>) {
  const requests: ProxiedRequest[] = [];
  const server: Server = createServer((socket) => {
    let head = "";
    socket.on("error", () => socket.destroy());
    socket.on("data", (chunk) => {
      head += chunk.toString("latin1");
      if (!head.includes("\r\n\r\n")) return;
      const [method = "", target = ""] = head.slice(0, head.indexOf("\r\n")).split(" ");
      head = "";
      const file =
        ORIGINS.map((origin) =>
          target.startsWith(`${origin}/`) ? files[target.slice(origin.length)] : undefined,
        ).find((found) => found !== undefined) ?? undefined;
      requests.push({ at: new Date().toISOString(), method, target, served: !!file });
      const body = Buffer.from(file?.body ?? "");
      void (file?.held ?? Promise.resolve()).then(() =>
        socket.end(
          Buffer.concat([
            Buffer.from(
              `HTTP/1.1 ${file ? "200 OK" : "403 Forbidden"}\r\nContent-Type: ${file?.type ?? "text/plain"}\r\nContent-Length: ${body.length}\r\nConnection: close\r\n\r\n`,
            ),
            body,
          ]),
        ),
      );
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Proxy did not listen");
  return { port: address.port, requests, stop: () => server.close() };
}
