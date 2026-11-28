import pg from "pg";
const client = new pg.Client("postgres://lms:lms@127.0.0.1:5492/lms");
await client.connect();
const sessions = await client.query("SELECT s.*, u.email, u.role, u.display_name FROM sessions s JOIN users u ON u.id = s.user_id ORDER BY s.created_at DESC LIMIT 10");
console.log("Sessions:", JSON.stringify(sessions.rows, null, 2));
await client.end();
