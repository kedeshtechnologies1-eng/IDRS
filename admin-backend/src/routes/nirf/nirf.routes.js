const express = require("express");
const router = express.Router();
const requireAdmin = require("../../middleware/requireAdmin");
const c = require("../../controllers/nirf/nirf.controller");

// Express 5 forwards rejected promises to the error handler.
router.use(requireAdmin);

router.get("/meta", c.meta);
router.put("/home", c.setHome);
router.get("/records", c.listRecords);
router.post("/records", c.createRecord);
router.post("/records/import", c.importRecords);
router.put("/records/:id", c.updateRecord);
router.delete("/records/:id", c.deleteRecord);

router.get("/actions", c.listActions);
router.post("/actions", c.createAction);
router.put("/actions/:id", c.updateAction);
router.delete("/actions/:id", c.deleteAction);

// AI Advisor (Gemini)
const ai = require("../../controllers/nirf/nirfAi.controller");
router.get("/ai/status", ai.status);
router.get("/ai/suggestions", ai.getSuggestions);
router.post("/ai/suggestions", ai.generateSuggestions);
router.post("/ai/chat", ai.chat);

module.exports = router;
