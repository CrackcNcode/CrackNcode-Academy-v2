import pg from "pg";
const client = new pg.Client("postgres://lms:lms@127.0.0.1:5492/lms");
await client.connect();
await client.query("UPDATE users SET role = 'ADMIN' WHERE email IN ('juniper.vale@example.com', 'maya.okafor@example.com', 'rohan.mehta@example.com', 'admin@example.com')");
const res = await client.query("SELECT email, role, display_name FROM users WHERE role = 'ADMIN'");
console.log("All ADMIN users:", JSON.stringify(res.rows, null, 2));
await client.end();
