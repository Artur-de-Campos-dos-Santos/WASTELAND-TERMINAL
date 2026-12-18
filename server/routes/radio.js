const express = require("express");
const fs = require("fs");
const path = require("path");

const router = express.Router();

const RADIO_DIR = path.join(__dirname, "..", "..", "public", "radio");
const AUDIO_EXT = new Set([".m4a", ".mp3", ".ogg", ".wav", ".flac"]);

// Station whitelist: never accept a user-supplied folder name.
const STATIONS = {
  medieval: "music-medieval",
};

// GET /api/radio/:station - tracks of a station folder
router.get("/:station", (req, res) => {
  const folder = STATIONS[req.params.station];
  if (!folder) {
    return res.status(404).json({ error: "Unknown station" });
  }

  let files = [];
  try {
    files = fs.readdirSync(path.join(RADIO_DIR, folder));
  } catch {
    files = [];
  }

  const tracks = files
    .filter((f) => !f.startsWith(".") && AUDIO_EXT.has(path.extname(f).toLowerCase()))
    .sort()
    .map((f) => ({
      title: f.replace(/\.[^.]+$/, ""),
      filePath: `/radio/${folder}/${encodeURIComponent(f)}`,
    }));

  res.json({ tracks });
});

module.exports = router;
