const jwt = require("jsonwebtoken");

// Since admin user is currently hardcoded in frontend, we will hardcode it here securely in backend
// In a real production system, this should query a database model
// Admin login comes from .env (ADMIN_USERNAME / ADMIN_PASSWORD); never hardcode it.
const ADMIN_CREDENTIALS = {
  username: process.env.ADMIN_USERNAME,
  password: process.env.ADMIN_PASSWORD,
};

exports.getauth = (req, res) => {
  res.send("auth data");
};

exports.login = async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res
      .status(400)
      .json({ success: false, message: "Username and password required" });
  }

  if (!ADMIN_CREDENTIALS.username || !ADMIN_CREDENTIALS.password) {
    console.error("FATAL: ADMIN_USERNAME / ADMIN_PASSWORD not set in .env");
    return res
      .status(500)
      .json({ success: false, message: "Server configuration error" });
  }

  // Check against the admin credential from .env
  if (
    username === ADMIN_CREDENTIALS.username &&
    password === ADMIN_CREDENTIALS.password
  ) {
    if (!process.env.ADMIN_JWT_SECRET) {
      console.error("FATAL: JWT_SECRET not set in environment");
      return res
        .status(500)
        .json({ success: false, message: "Server configuration error" });
    }

    const token = jwt.sign(
      { username: ADMIN_CREDENTIALS.username, role: "admin" },
      process.env.ADMIN_JWT_SECRET,
      { expiresIn: "1d" }
    );

    return res.json({
      success: true,
      token,
      user: { username: ADMIN_CREDENTIALS.username, role: "admin" },
    });
  }

  return res
    .status(401)
    .json({ success: false, message: "Invalid username or password" });
};
