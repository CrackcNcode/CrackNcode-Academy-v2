import pg from "pg";
const client = new pg.Client("postgres://lms:lms@127.0.0.1:5492/lms");
await client.connect();
const courses = await client.query("SELECT * FROM courses WHERE title LIKE '%TEST%' OR slug LIKE '%test%'");
console.log("TEST courses:", JSON.stringify(courses.rows, null, 2));
if (courses.rows.length) {
  const staff = await client.query("SELECT * FROM course_staff WHERE course_id = $1", [courses.rows[0].id]);
  console.log("Staff for course:", JSON.stringify(staff.rows, null, 2));
  const items = await client.query("SELECT * FROM items WHERE course_id = $1", [courses.rows[0].id]);
  console.log("Items for course:", JSON.stringify(items.rows, null, 2));
}
await client.end();
