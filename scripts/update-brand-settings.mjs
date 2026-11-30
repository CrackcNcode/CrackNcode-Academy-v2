import pg from "pg";

const client = new pg.Client({ connectionString: "postgres://lms:lms@127.0.0.1:5492/lms" });
await client.connect();

const row = await client.query("SELECT value FROM settings WHERE key = 'academy'");
const val = row.rows[0].value;

val.academyName = "CrackNCode Academy";
val.tagline = "Learn Skills. Build Your Future.";
val.supportEmail = "support@crackncode.example";
val.seller = {
  legalName: "CrackNCode Academy Ltd",
  address: "Dhaka, Bangladesh",
  email: "billing@crackncode.example",
  taxId: "BD-BIN-987654321"
};
val.currencies = {
  default: "BDT",
  enabled: ["BDT", "USD", "INR"]
};
val.certificates = {
  footer: "CrackNCode Academy certifies the completion of every lesson, quiz and project in this course.",
  signatoryName: "CrackNCode Academic Board",
  signatoryTitle: "Head of Engineering & Education"
};

await client.query("UPDATE settings SET value = $1 WHERE key = 'academy'", [val]);
console.log("Academy settings updated successfully to CrackNCode Academy!");

await client.end();
