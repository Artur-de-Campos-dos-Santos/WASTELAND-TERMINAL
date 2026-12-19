const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");
const { PORT } = require("../config/config");
const { RadioStateMachine } = require("./radio");

const publicDir = path.join(__dirname, "..", "public");
const radioDir = path.join(publicDir, "radio");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(radioDir));
app.use("/radio", express.static(radioDir));
app.use("/fonts", express.static(path.join(publicDir, "fonts")));
app.get("/favicon.svg", (req, res) => res.sendFile(path.join(publicDir, "favicon.svg")));

const radio = new RadioStateMachine(io);
let hadClient = false;
io.on("connection", (socket) => {
  hadClient = true;
  socket.emit("radio:sync", radio.getState());
  socket.on("radio:trackEnded", () => radio.onTrackEnded());
  socket.on("radio:clientReady", () => radio.clientReady());
  socket.on("disconnect", () => {
    // Closing the app window quits the packaged exe; small delay tolerates a reload.
    if (process.pkg && hadClient) {
      setTimeout(() => {
        if (io.engine.clientsCount === 0) process.exit(0);
      }, 2000);
    }
  });
});

server.listen(PORT, "0.0.0.0", () => {
  const url = `http://localhost:${PORT}/radio`;
  console.log(`Radio Delta Roots: ${url}`);
  if (process.pkg && process.platform === "win32") openAppWindow(url);
});

// Chromium --app gives a standalone window with no tabs or address bar.
function openAppWindow(url) {
  const { existsSync } = require("fs");
  const { spawn } = require("child_process");
  const pf = process.env.ProgramFiles;
  const pf86 = process.env["ProgramFiles(x86)"];
  const local = process.env.LOCALAPPDATA;
  const browsers = [
    `${pf86}\\Microsoft\\Edge\\Application\\msedge.exe`,
    `${pf}\\Microsoft\\Edge\\Application\\msedge.exe`,
    `${pf}\\Google\\Chrome\\Application\\chrome.exe`,
    `${pf86}\\Google\\Chrome\\Application\\chrome.exe`,
    `${local}\\Google\\Chrome\\Application\\chrome.exe`,
  ];
  const browser = browsers.find((p) => existsSync(p));
  if (!browser) return;
  spawn(browser, [`--app=${url}`, "--window-size=1200,900"], {
    detached: true,
    stdio: "ignore",
  }).unref();
}
