import pg from "pg";
const client = new pg.Client("postgres://lms:lms@127.0.0.1:5492/lms");
await client.connect();
const res = await client.query("SELECT id, email, username, display_name, role, status, created_at FROM users ORDER BY created_at DESC LIMIT 15");
console.log(JSON.stringify(res.rows, null, 2));
const courses = await client.query("SELECT id, title, slug, owner_id FROM courses ORDER BY created_at DESC LIMIT 5");
console.log("Recent courses:", JSON.stringify(courses.rows, null, 2));
await client.end();
