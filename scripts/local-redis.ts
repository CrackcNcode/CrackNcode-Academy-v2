import net from "node:net";

const PORT = Number(process.env.REDIS_PORT || 6429);
const store = new Map<string, { value: string; expiresAt?: number }>();

function parseResp(buf: Buffer): string[][] {
  const commands: string[][] = [];
  let offset = 0;

  while (offset < buf.length) {
    if (buf[offset] !== 42) { // '*'
      // Inline command like "PING\r\n"
      const crlf = buf.indexOf("\r\n", offset);
      if (crlf === -1) break;
      const line = buf.toString("utf8", offset, crlf).trim();
      offset = crlf + 2;
      if (line.length > 0) commands.push(line.split(/\s+/));
      continue;
    }

    const crlf = buf.indexOf("\r\n", offset);
    if (crlf === -1) break;
    const count = parseInt(buf.toString("utf8", offset + 1, crlf), 10);
    offset = crlf + 2;

    const args: string[] = [];
    for (let i = 0; i < count; i++) {
      if (offset >= buf.length || buf[offset] !== 36) break; // '$'
      const argCrlf = buf.indexOf("\r\n", offset);
      if (argCrlf === -1) break;
      const len = parseInt(buf.toString("utf8", offset + 1, argCrlf), 10);
      offset = argCrlf + 2;
      const arg = buf.toString("utf8", offset, offset + len);
      offset += len + 2;
      args.push(arg);
    }
    if (args.length === count) commands.push(args);
  }
  return commands;
}

const server = net.createServer((socket) => {
  socket.on("data", (data) => {
    try {
      const commands = parseResp(data);
      for (const cmd of commands) {
        if (!cmd.length) continue;
        const name = cmd[0].toUpperCase();

        if (name === "PING") {
          const msg = cmd[1] || "PONG";
          socket.write(`+${msg}\r\n`);
        } else if (name === "SET") {
          const key = cmd[1];
          const val = cmd[2];
          // Check for EX / NX
          let exSeconds: number | undefined;
          let nx = false;
          for (let i = 3; i < cmd.length; i++) {
            if (cmd[i].toUpperCase() === "EX") exSeconds = parseInt(cmd[++i], 10);
            if (cmd[i].toUpperCase() === "NX") nx = true;
          }
          if (nx && store.has(key)) {
            const existing = store.get(key)!;
            if (!existing.expiresAt || existing.expiresAt > Date.now()) {
              socket.write("$-1\r\n");
              continue;
            }
          }
          store.set(key, {
            value: val,
            expiresAt: exSeconds ? Date.now() + exSeconds * 1000 : undefined,
          });
          socket.write("+OK\r\n");
        } else if (name === "GET") {
          const item = store.get(cmd[1]);
          if (!item || (item.expiresAt && item.expiresAt <= Date.now())) {
            if (item) store.delete(cmd[1]);
            socket.write("$-1\r\n");
          } else {
            const buf = Buffer.from(item.value, "utf8");
            socket.write(`$${buf.length}\r\n${item.value}\r\n`);
          }
        } else if (name === "DEL") {
          let count = 0;
          for (let i = 1; i < cmd.length; i++) {
            if (store.delete(cmd[i])) count++;
          }
          socket.write(`:${count}\r\n`);
        } else if (name === "INFO") {
          const info = "# Server\r\nredis_version:7.2.0\r\n";
          socket.write(`$${info.length}\r\n${info}\r\n`);
        } else if (name === "CLIENT" || name === "SELECT") {
          socket.write("+OK\r\n");
        } else if (name === "QUIT") {
          socket.write("+OK\r\n");
          socket.end();
        } else {
          socket.write("+OK\r\n");
        }
      }
    } catch (err) {
      console.error("Redis handler error:", err);
    }
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[LocalRedis] Listening on 127.0.0.1:${PORT}`);
});

process.on("SIGINT", () => server.close());
process.on("SIGTERM", () => server.close());
