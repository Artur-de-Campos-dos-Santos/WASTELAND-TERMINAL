const express = require("express");
const fs = require("fs");
const path = require("path");

const router = express.Router();

const RADIO_DIR = path.join(__dirname, "..", "..", "public", "radio");
const AUDIO_EXT = new Set([".m4a", ".mp3", ".ogg", ".wav", ".flac"]);

// Station whitelist: never accept a user-supplied folder name.
const STATIONS = {
  medieval: "music-medieval",
  velikaya: "velikaya",
};

function audioFiles(folder) {
  let files = [];
  try {
    files = fs.readdirSync(path.join(RADIO_DIR, folder));
  } catch {
    files = [];
  }
  return files
    .filter((f) => !f.startsWith(".") && AUDIO_EXT.has(path.extname(f).toLowerCase()))
    .sort();
}

// Song files are "Title - Artist", intros are "- Title (Translation)".
function trackKey(file) {
  return path
    .basename(file, path.extname(file))
    .replace(/^-\s*/, "")
    .split(" (")[0]
    .split(" - ")[0]
    .trim();
}

function velikayaPlaylist() {
  const intros = new Map(audioFiles("velikaya/music-flavor").map((f) => [trackKey(f), f]));
  const tracks = audioFiles("velikaya/music").map((f) => {
    const intro = intros.get(trackKey(f));
    return {
      title: f.replace(/\.[^.]+$/, ""),
      filePath: `/radio/velikaya/music/${encodeURIComponent(f)}`,
      flavorPath: intro ? `/radio/velikaya/music-flavor/${encodeURIComponent(intro)}` : null,
    };
  });
  const flavors = audioFiles("velikaya/flavor").map(
    (f) => `/radio/velikaya/flavor/${encodeURIComponent(f)}`
  );
  return { tracks, flavors };
}

// GET /api/radio/:station - tracks of a station folder
router.get("/:station", (req, res) => {
  const folder = STATIONS[req.params.station];
  if (!folder) {
    return res.status(404).json({ error: "Unknown station" });
  }

  if (req.params.station === "velikaya") {
    return res.json(velikayaPlaylist());
  }

  const tracks = audioFiles(folder).map((f) => ({
    title: f.replace(/\.[^.]+$/, ""),
    filePath: `/radio/${folder}/${encodeURIComponent(f)}`,
  }));

  res.json({ tracks });
});

module.exports = router;
