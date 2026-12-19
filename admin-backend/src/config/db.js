//src/config/db.js
const mongoose = require("mongoose");

// All connection strings come from .env (never commit real credentials).
const studentDbUri = process.env.STUDENT_MONGO_URI;
const alumniDbUri = process.env.ALUMNI_MONGO_URI;
const facultyDbUri = process.env.FACULTY_DATABASE_URL;

const connections = {};

const connectAllDBs = async () => {
  const missing = ["STUDENT_MONGO_URI", "ALUMNI_MONGO_URI", "FACULTY_DATABASE_URL"].filter((k) => !process.env[k]);
  if (missing.length) {
    console.error("MongoDB Connection Error: missing in .env: " + missing.join(", "));
    process.exit(1);
  }
  try {
    if (process.env.ADMIN_MONGO_URI) {
      await mongoose.connect(process.env.ADMIN_MONGO_URI);
      console.log("Connected to Admin DB (default)");
    } else {
      console.warn("MONGO_URI not found in environment, default connection skipped");
    }

    connections.student = await mongoose.createConnection(studentDbUri).asPromise();
    console.log("Connected to Student DB");

    connections.alumni = await mongoose.createConnection(alumniDbUri).asPromise();
    console.log("Connected to Alumni DB");

    connections.faculty = await mongoose.createConnection(facultyDbUri).asPromise();
    console.log("Connected to Faculty DB");
  } catch (err) {
    console.error("MongoDB Connection Error:", err.message);
    process.exit(1);
  }
};

module.exports = {
  connectAllDBs,
  connections,
};
